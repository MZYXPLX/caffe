// Commotion inside Expo Go on the iPhone simulator, on a Mac (.github/workflows/expo-go.yml runs it).
// docs/PREVIEWS.md, "On an iPhone, with Expo Go", says what this is for.
//   node e2e/run-expo-go.mjs             from this checkout, served as `expo start --go` serves it
//   EXPO_GO_LINK=exp://... node e2e/run-expo-go.mjs     a published update; its link is never printed
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(path.dirname(E2E), 'app');
const OUT = path.join(E2E, '.out', 'expo-go');
const FLOWS = path.join(E2E, 'expo-go');
const EXPO_GO = 'host.exp.Exponent';
const LOCAL = 'exp://127.0.0.1:8081';
const DEVICE = process.env.E2E_IPHONE ?? 'iPhone 17';
const MAESTRO = process.env.MAESTRO ?? 'maestro';
const published = (process.env.EXPO_GO_LINK ?? '').trim();

const env = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: '1',
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true',
  MAESTRO_DRIVER_STARTUP_TIMEOUT: '420000',
};
delete env.EXPO_GO_LINK;
/** The published link, and the name of its channel by itself, never reach a log. */
const secrets = published
  ? [published, new URL(published.replace(/^exp/, 'http')).searchParams.get('channel-name')]
  : [];
const hush = (text) => secrets.reduce((all, one) => all.replaceAll(one, '***'), text);

function fail(message) {
  console.error(hush(message));
  process.exit(2);
}
const run = (file, args, options = {}) =>
  execFileSync(file, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024,
    ...options,
  });
const simctl = (...args) => run('xcrun', ['simctl', ...args]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// Expo Go for this SDK, from the list and the file that Expo's own `expo start --ios` takes.
const sdk = JSON.parse(
  fs.readFileSync(path.join(APP, 'node_modules', 'expo', 'package.json'), 'utf8'),
).version.split('.')[0];
const list = await (await fetch('https://api.expo.dev/v2/versions/latest')).json();
const { iosClientUrl, iosClientVersion } = (list.data ?? list).sdkVersions[`${sdk}.0.0`];
console.log(`Expo Go ${iosClientVersion} for SDK ${sdk}`);
const home = path.join(OUT, 'Expo-Go.app');
fs.mkdirSync(home);
run('curl', ['-fsSL', '-o', path.join(OUT, 'go.tar.gz'), iosClientUrl]);
run('tar', ['-xzf', path.join(OUT, 'go.tar.gz'), '-C', home]);
fs.rmSync(path.join(OUT, 'go.tar.gz'));

const { runtimes } = JSON.parse(simctl('list', 'runtimes', '--json'));
const newest = runtimes
  .filter((runtime) => runtime.isAvailable && runtime.platform === 'iOS')
  .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0];
if (!newest) fail('No iPhone simulator runtime is installed.');
const id = simctl('create', 'commotion-expo-go', DEVICE, newest.identifier).trim();
console.log(`${DEVICE}, iOS ${newest.version}`);
simctl('boot', id);
simctl('bootstatus', id, '-b');
// What a person answers once: "Open in Expo Go?", the keyboard's page about sliding, and Expo Go's own
// page about its developer menu, which only a project served from a computer has.
const write = (domain, key, ...value) =>
  simctl('spawn', id, 'defaults', 'write', domain, key, ...value);
write(
  'com.apple.launchservices.schemeapproval',
  'com.apple.CoreSimulator.CoreSimulatorBridge-->exp',
  '-string',
  EXPO_GO,
);
for (const domain of ['com.apple.keyboard.preferences', 'com.apple.Preferences']) {
  write(domain, 'DidShowContinuousPathIntroduction', '-bool', 'true');
}
simctl('install', id, home);
write(EXPO_GO, 'EXDevMenuIsOnboardingFinished', '-bool', 'true');
// Its round blue button lies over the top right corner until somebody drags it away.
write(EXPO_GO, 'EXDevMenuShowFloatingActionButton', '-bool', 'false');

let metro = null;
if (!published) {
  // As the published code runs: no developer mode, and the staging app. The test server's address is
  // public, the key is none: nothing of it can be read.
  metro = spawn(
    process.execPath,
    [
      path.join('node_modules', 'expo', 'bin', 'cli'),
      'start',
      '--go',
      '--no-dev',
      '--minify',
      '--port',
      '8081',
    ],
    {
      cwd: APP,
      env: {
        ...env,
        CI: '1',
        APP_ENV: 'staging',
        EXPO_NO_DOTENV: '1',
        EXPO_NO_TELEMETRY: '1',
        // Nobody is logged in to Expo here, and asking its servers about that kept Expo Go waiting.
        EXPO_OFFLINE: '1',
        EXPO_PUBLIC_SUPABASE_URL: 'https://vfnsrvfjghouoldjxmpr.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'e2e-not-a-key',
        EXPO_PUBLIC_UPDATE_MESSAGE: '',
      },
      stdio: ['ignore', fs.openSync(path.join(OUT, 'metro.log'), 'w'), 'inherit'],
    },
  );
  for (let left = 60; ; left -= 1) {
    const up = await fetch('http://127.0.0.1:8081/status').then(
      (r) => r.ok,
      () => false,
    );
    if (up) break;
    if (!left) fail('The project is not served.');
    await sleep(2000);
  }
  // Expo Go waits a minute for the code, and a busy Mac needs longer to make it the first time.
  const asked = Date.now();
  const manifest = await fetch('http://127.0.0.1:8081/', {
    headers: { accept: 'application/expo+json', 'expo-platform': 'ios' },
  }).then((r) => r.json());
  console.log(`What is served is known after ${Math.round((Date.now() - asked) / 1000)} s`);
  const code = await fetch(manifest.launchAsset.url);
  const size = (await code.arrayBuffer()).byteLength;
  if (!code.ok) fail(`The code could not be made: ${code.status}.`);
  console.log(
    `The code is made: ${Math.round(size / 1e6)} MB, ${Math.round((Date.now() - asked) / 1000)} s`,
  );
}

/** A link to one of the app's screens, for the project that is open. */
function linkTo(screen, params = {}) {
  const [project, query = ''] = (published || LOCAL).split('?');
  const all = new URLSearchParams(params).toString();
  return `${project}/--/${screen}?${[all, query].filter(Boolean).join('&')}`;
}
const LINKS = {
  LINK_PREVIEW: linkTo('preview'),
  LINK_CAMERA: linkTo('preview', { part: 'verification' }),
  LINK_VIDEO: linkTo('verify', { step: 'video' }),
};
/** From here on the screen may hold real cafés (D105): nothing that is on it is written down. */
const quiet = (name) => name === 'real-data';

/** After a quiet flow: which of these are on the screen, yes or no. None of them names a café. */
function sayWhatIsKnown() {
  const known = [
    'sample-data-band',
    'tab-bar',
    'map-card',
    'cafe-page',
    'home-sign-in',
    'Real data reads the caffe-dev test server instead',
    'Show my card read the caffe-dev test server',
    'Recently opened',
    'Try again',
    'There was a problem running the requested project',
  ];
  try {
    const tree = run(MAESTRO, ['--device', id, 'hierarchy', '--compact'], { timeout: 240_000 });
    for (const one of known) console.log(`  ${tree.includes(one) ? 'yes' : 'no '}  ${one}`);
  } catch {
    console.log('The screen could not be read in time.');
  }
}

let stuck = false;
/** One flow with Maestro, its output without the link. */
async function flow(name, again = false) {
  const scratch = path.join(OUT, name);
  const args = ['--device', id, 'test', '--test-output-dir', scratch, '--debug-output', scratch];
  const values = Object.entries(LINKS).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
  const child = spawn(MAESTRO, [...args, ...values, path.join(FLOWS, `${name}.yaml`)], {
    env,
    cwd: OUT,
  });
  let text = '';
  child.stdout.on('data', (chunk) => (text += chunk));
  child.stderr.on('data', (chunk) => (text += chunk));
  const limit = setTimeout(() => child.kill('SIGKILL'), 30 * 60_000);
  const code = await new Promise((resolve) => child.on('close', resolve));
  clearTimeout(limit);
  console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${name}`);
  if (code !== 0) {
    console.log(hush(text.split('\n').slice(-25).join('\n')));
    // Maestro lost its own line to the simulator, before it could look at the app.
    if (!again && text.includes('NSPOSIXErrorDomain')) {
      console.log('Maestro lost the simulator. Once more.');
      return flow(name, true);
    }
    // Whether the Mac or the app was the slow one.
    console.log(run('sh', ['-c', 'uptime; ps -Aceo %cpu,comm -r | head -8']));
    if (quiet(name)) {
      sayWhatIsKnown();
      return false;
    }
    if (!published) simctl('io', id, 'screenshot', path.join(OUT, `go-failed-${name}.png`));
    let words = 'not to be read in time';
    try {
      const tree = run(MAESTRO, ['--device', id, 'hierarchy', '--compact'], { timeout: 240_000 });
      words = [...tree.matchAll(/(?:resource-id|text|accessibilityText)=([^;"]+)/g)]
        .map((match) => match[1])
        .join(' | ');
    } catch {
      // A Mac with too much to do. The next flow may still pass.
    }
    console.log(hush(`On screen: ${words.slice(0, 3000)}`));
    // Expo Go's own page for that. The other flows would only wait for the app.
    stuck = words.includes('There was a problem running the requested project');
  }
  return code === 0;
}

let passed = false;
try {
  // A Mac that has just started a phone is often late with the first link.
  for (let left = 6; ; left -= 1) {
    try {
      simctl('openurl', id, published || LOCAL);
      break;
    } catch (error) {
      if (!left) throw error;
      console.log('The link did not open in time. Once more.');
      await sleep(15_000);
    }
  }
  const all = published ? 'version tour video real-data' : 'tour video';
  const wanted = (process.env.EXPO_GO_FLOWS || all).split(' ');
  const results = [];
  for (const name of wanted) {
    results.push(await flow(name));
    if (stuck) break;
  }
  passed = results.every(Boolean);
} catch (error) {
  console.error(hush(String(error?.message ?? error)));
} finally {
  // The pictures lie beside Maestro's own files or where it was started.
  const pictures = path.join(OUT, 'pictures');
  fs.mkdirSync(pictures, { recursive: true });
  for (const file of fs.readdirSync(OUT, { recursive: true })) {
    const from = path.join(OUT, file);
    if (/(^|\/)go-[^/]*\.png$/.test(file) && path.dirname(from) !== pictures) {
      fs.copyFileSync(from, path.join(pictures, path.basename(file)));
    }
  }
  // Not with a published update: the app may have named real cafés in it.
  if (!published) {
    const log = simctl(
      'spawn',
      id,
      'log',
      'show',
      '--last',
      '40m',
      '--style',
      'compact',
      '--predicate',
      'processImagePath CONTAINS "Expo" AND (subsystem CONTAINS "react" OR messageType == error OR messageType == fault)',
    );
    fs.writeFileSync(path.join(OUT, 'app.log'), hush(log).slice(-300_000));
  }
  metro?.kill();
  simctl('delete', id);
}
process.exit(passed ? 0 : 1);
