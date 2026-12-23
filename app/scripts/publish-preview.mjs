// Sends the committed JavaScript of this branch to the installed preview builds, Android and iPhone
// (D52).
// From app/:  npm run publish:preview -- "step 2: code countdown"
// Add --check to run the checks without publishing. See docs/PREVIEWS.md.
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const step = args
  .filter((arg) => arg !== '--check')
  .join(' ')
  .trim();

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function git(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: appDir, encoding: 'utf8' }).trim();
}

// The pushed branch name, which in a worktree can differ from the local one. A branch that was
// never pushed may still track main; use its own name then.
function branchName() {
  const local = git('rev-parse', '--abbrev-ref', 'HEAD');
  try {
    const pushed = git('rev-parse', '--abbrev-ref', '@{upstream}').replace(/^[^/]+\//, '');
    return pushed === 'main' ? local : pushed;
  } catch {
    return local;
  }
}

// The same as the preview build: APP_ENV here, and the Supabase values only from the EAS preview
// environment. Local .env files are off.
const env = { ...process.env, APP_ENV: 'staging', EXPO_NO_DOTENV: '1' };
delete env.EXPO_PUBLIC_SUPABASE_URL;
delete env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

function run(command, commandArgs, { capture = false } = {}) {
  const result = spawnSync(process.execPath, [command, ...commandArgs], {
    cwd: appDir,
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.status !== 0) fail(`Stopped: ${commandArgs.join(' ')} failed.`);
  return result.stdout;
}

if (!process.env.npm_execpath) fail('Run this with: npm run publish:preview -- "<step>"');
const npx = join(dirname(process.env.npm_execpath), 'npx-cli.js');
const eas = (easArgs, options) => run(npx, ['-y', 'eas-cli', ...easArgs], options);

if (!checkOnly) {
  if (!step) fail('Say which step this is: npm run publish:preview -- "step 2: code countdown"');
  if (git('status', '--porcelain', '--', '.')) {
    fail('Commit the changes in app/ first, so the update matches a commit.');
  }
  env.EXPO_PUBLIC_UPDATE_MESSAGE = `${branchName()}: ${step}`;
}

// An update only reaches a build with the same runtime version. Publishing a different one looks
// like success and never arrives, so compare with the latest preview build of each platform first.
// The two platforms have different runtime versions.
function localRuntime(platform) {
  return JSON.parse(
    run(
      join(appDir, 'node_modules', 'expo-updates', 'bin', 'cli.js'),
      ['runtimeversion:resolve', '--platform', platform, '--workflow', 'managed'],
      { capture: true },
    ),
  ).runtimeVersion;
}

function latestPreviewBuild(platform) {
  const [build] = JSON.parse(
    eas(
      [
        'build:list',
        '--platform',
        platform,
        '--build-profile',
        'preview',
        '--status',
        'finished',
        '--limit',
        '1',
        '--json',
        '--non-interactive',
      ],
      { capture: true },
    ),
  );
  return build;
}

const NAMES = { android: 'Android', ios: 'iPhone' };
const ready = [];
const stale = [];
for (const platform of ['android', 'ios']) {
  const build = latestPreviewBuild(platform);
  if (!build) {
    console.log(`${NAMES[platform]}: no preview build yet, so nothing is sent to it.`);
    continue;
  }
  const local = localRuntime(platform);
  // eas-cli reports a build's runtime version as `runtime.version`.
  const built = build.runtime?.version;
  console.log(`${NAMES[platform]}: this branch ${local}, latest preview build ${built ?? 'none'}`);
  (built === local ? ready : stale).push(platform);
}
if (stale.length || !ready.length) {
  const which = stale.map((platform) => NAMES[platform]).join(' and ') || 'Android or iPhone';
  fail(
    `The latest preview build for ${which} cannot run this update: the native code or app config differs.\n` +
      'Make a new preview build (docs/PREVIEWS.md, "When a new build is needed").',
  );
}
console.log(`The preview build can run this branch: ${ready.map((p) => NAMES[p]).join(' and ')}.`);

if (!checkOnly) {
  eas([
    'update',
    '--channel',
    'preview',
    '--environment',
    'preview',
    '--platform',
    ready.length === 2 ? 'all' : ready[0],
    '--message',
    env.EXPO_PUBLIC_UPDATE_MESSAGE,
    // The message and Supabase values are written into the bundle: never reuse a cached one.
    '--clear-cache',
    '--non-interactive',
  ]);
  console.log(`\nPublished "${env.EXPO_PUBLIC_UPDATE_MESSAGE}". See docs/PREVIEWS.md to check it.`);
}
