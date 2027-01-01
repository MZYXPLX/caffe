// Sends the committed JavaScript of this branch to Expo Go on an iPhone, for testing without an
// iPhone build (docs/PREVIEWS.md, "On an iPhone, with Expo Go").
// From app/:  node scripts/publish-expo-go.mjs "what is new"
//             node scripts/publish-expo-go.mjs --link     prints the link, and sends nothing
//
// Expo Go only takes updates for its own runtime, exposdk:58.0.0, and the app's config names
// another. So the update is sent from a folder of its own, with a copy of the config in which that
// one line differs: app.config.ts, every build and the channels `preview` and `production` stay as
// they are. The test server holds real café names (D105) and this repository is public, so the
// channel ends in random letters. They are kept in the .git folder, which is never committed, and
// on the EAS project; the script finds them there when this computer has none yet.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const linkOnly = args.includes('--link');
const what = args
  .filter((arg) => !arg.startsWith('--'))
  .join(' ')
  .trim();

// Thrown, not ended on the spot, so that the folder it works in is always cleared away.
function fail(message) {
  throw new Error(message);
}
process.on('uncaughtException', (error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: appDir, encoding: 'utf8' }).trim();

// The same as the preview build, and the Supabase values only from the EAS preview environment.
const env = { ...process.env, APP_ENV: 'staging', EXPO_NO_DOTENV: '1' };
delete env.EXPO_PUBLIC_SUPABASE_URL;
delete env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// npm's own files, so that nothing goes through a shell.
const npmDir = join(dirname(process.execPath), 'node_modules', 'npm', 'bin');
const npx = [
  join(npmDir, 'npx-cli.js'),
  join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js'),
].find(existsSync);
if (!npx) fail('npx was not found beside node.');

function run(nodeArgs, { cwd = appDir, capture = false, more = {} } = {}) {
  const result = spawnSync(process.execPath, nodeArgs, {
    cwd,
    env: { ...env, ...more },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.status !== 0) fail(`Stopped: ${nodeArgs.slice(1, 4).join(' ')} failed.`);
  return result.stdout;
}
const eas = (easArgs, options) => run([npx, '-y', 'eas-cli', ...easArgs], options);

// Never a channel that a build listens to.
const NAME = /^expo-go-[a-z0-9]{16}$/;
const kept = join(resolve(appDir, git('rev-parse', '--git-common-dir')), 'expo-go-channel');

function channelName() {
  if (existsSync(kept)) return readFileSync(kept, 'utf8').trim();
  const { currentPage = [] } = JSON.parse(
    eas(['channel:list', '--limit', '25', '--json', '--non-interactive'], { capture: true }),
  );
  const letters = randomBytes(40)
    .toString('base64')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const name =
    currentPage.map((channel) => channel.name).find((one) => NAME.test(one)) ??
    `expo-go-${letters.slice(0, 16)}`;
  writeFileSync(kept, `${name}\n`);
  return name;
}

const config = JSON.parse(
  run([join('node_modules', 'expo', 'bin', 'cli'), 'config', '--type', 'public', '--json'], {
    capture: true,
  }),
);
const runtimeVersion = `exposdk:${config.sdkVersion}`;
const channel = channelName();
if (!NAME.test(channel)) fail(`The name in ${kept} is not one of this script's. Delete the file.`);
const link = `${config.updates.url.replace(/^https/, 'exp')}?channel-name=${channel}&runtime-version=${runtimeVersion}`;

if (linkOnly) {
  console.log(link);
  process.exit(0);
}

if (!what) fail('Say what is new: node scripts/publish-expo-go.mjs "sign in with Google"');
if (git('status', '--porcelain', '--', '.')) {
  fail('Commit the changes in app/ first, so the update matches a commit.');
}
const message = `${git('rev-parse', '--abbrev-ref', 'HEAD')} ${git('rev-parse', '--short', 'HEAD')}: ${what}`;

const stage = mkdtempSync(join(tmpdir(), 'commotion-expo-go-'));
const modules = join(stage, 'node_modules');
try {
  // The JavaScript, as `eas update` itself makes it. env:exec hands over the Supabase values.
  const out = join(appDir, '.expo', 'expo-go-dist');
  rmSync(out, { recursive: true, force: true });
  eas(
    [
      'env:exec',
      'preview',
      'node node_modules/expo/bin/cli export --platform ios --output-dir .expo/expo-go-dist --clear',
      '--non-interactive',
    ],
    { more: { EXPO_PUBLIC_UPDATE_MESSAGE: message } },
  );
  const code = readdirSync(out, { recursive: true }).find((file) => /\.(hbc|js)$/.test(file));
  if (!code) fail('There is no JavaScript in what was made.');
  if (!readFileSync(join(out, code)).includes('.supabase.co')) {
    fail('The test server is not in what was made: see "env:list --environment preview" on EAS.');
  }
  cpSync(out, join(stage, 'dist'), { recursive: true });
  rmSync(out, { recursive: true, force: true });

  // The folder it is sent from. Its config names Expo Go's runtime, so nothing is worked out.
  const write = (name, value) => writeFileSync(join(stage, name), JSON.stringify(value, null, 2));
  // The plugins only change native code, and are not in this folder to be found.
  const { plugins: _plugins, ...plain } = config;
  write('app.json', { expo: { ...plain, runtimeVersion } });
  cpSync(join(appDir, 'package.json'), join(stage, 'package.json'));
  // A link to the packages, where eas-cli looks for expo and expo-updates.
  symlinkSync(join(appDir, 'node_modules'), modules, 'junction');
  write('eas.json', { cli: { version: '>= 16.0.0' } });
  eas(
    [
      'update',
      '--channel',
      channel,
      '--environment',
      'preview',
      '--platform',
      'ios',
      '--input-dir',
      'dist',
      '--skip-bundler',
      '--message',
      message,
      '--non-interactive',
    ],
    { cwd: stage, more: { EAS_NO_VCS: '1' } },
  );
} finally {
  // The link first, so that what it points to stays.
  if (existsSync(modules)) unlinkSync(modules);
  rmSync(stage, { recursive: true, force: true });
}
console.log(`\nSent "${message}" to Expo Go. The link stays the same: --link prints it.`);
