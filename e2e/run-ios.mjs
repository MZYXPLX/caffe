// The tap-through on the iPhone simulator, on a Mac (.github/workflows/ios-simulator.yml runs it).
// The same flows as run.mjs, on the same offline build with invented data. e2e/README.md has more.
//   node e2e/run-ios.mjs bundle <App.app>              puts this checkout's JavaScript into the app
//   node e2e/run-ios.mjs flows <App.app> [flow ...]    runs the flows on a simulator
//        --part 2/4 runs every fourth flow from the second, for four Macs side by side
//   node e2e/run-ios.mjs parts <App.app>               asks every native package whether it is there
//   node e2e/run-ios.mjs pictures <App.app> [board ..] pictures of the preview page's boards, and of
//        what the phone itself draws: keyboards, choosers, permission questions (native/looks.yaml)
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardFile, boardLink, boards } from './boards.mjs';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(path.dirname(E2E), 'app');
const OUT = path.join(E2E, '.out');
const FAIL = path.join(OUT, 'fail-ios');
const BUNDLE_ID = 'app.thecommotion.staging';
const SCHEME = 'caffe';
const DEVICE = process.env.E2E_IPHONE ?? 'iPhone 17';
const MAESTRO = process.env.MAESTRO ?? 'maestro';
// Maestro is slower on an iPhone than on Android: it reads the whole screen again for every step.
const FLOW_MINUTES = 20;

const env = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: '1',
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true',
  // A busy Mac needed more than three minutes for this three times on 24 Dec 2026, and nothing ran.
  MAESTRO_DRIVER_STARTUP_TIMEOUT: '420000',
};

function fail(message) {
  console.error(message);
  process.exit(2);
}

const run = (file, args, options = {}) =>
  execFileSync(file, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
const simctl = (...args) => run('xcrun', ['simctl', ...args]);

/** Opens a link in the app. A Mac that is still busy starting the phone sometimes gives up on it. */
function openLink(id, url) {
  for (let left = 3; ; left -= 1) {
    try {
      simctl('openurl', id, url);
      return;
    } catch (error) {
      if (left === 1) throw error;
      console.log('The link did not open in time. Once more.');
    }
  }
}

/** This checkout's JavaScript, compiled as a release build does, in place of the app's own. */
function bundle(app, entry = path.join('node_modules', 'expo-router', 'entry.js')) {
  const stage = path.join(OUT, 'stage-ios');
  fs.rmSync(stage, { recursive: true, force: true });
  fs.mkdirSync(stage, { recursive: true });
  // Offline on purpose: the Supabase address is one nothing answers, so no run can reach a server.
  const appEnv = {
    ...env,
    APP_ENV: 'staging',
    EXPO_NO_DOTENV: '1',
    EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: 'e2e-offline-not-a-key',
    EXPO_PUBLIC_UPDATE_MESSAGE: '',
  };
  const node = (args) => run(process.execPath, args, { cwd: APP, env: appEnv, timeout: 900_000 });
  const js = path.join(stage, 'main.js');
  node([
    path.join('node_modules', 'expo', 'bin', 'cli'),
    'export:embed',
    '--platform', 'ios',
    '--dev', 'false',
    '--minify', 'false',
    '--entry-file', entry,
    '--bundle-output', js,
    '--assets-dest', app,
  ]);
  run(path.join(APP, 'node_modules', 'hermes-compiler', 'hermesc', 'osx-bin', 'hermesc'), [
    '-emit-binary', '-O', '-w', '-out', path.join(app, 'main.jsbundle'), js,
  ]);
  // expo-updates starts the built-in code from a list of what is in it.
  node([
    path.join('node_modules', 'expo-updates', 'utils', 'build', 'createUpdatesResources.js'),
    'ios', APP, path.join(app, 'EXUpdates.bundle'), 'all', entry, 'production',
  ]);
  run('codesign', ['--force', '--sign', '-', '--preserve-metadata=entitlements,identifier', app]);
}

/** Google hands its answer to an address made from the app's own client id. Is it in the build? */
function returnAddress(app) {
  const plist = JSON.parse(run('plutil', ['-convert', 'json', '-o', '-', path.join(app, 'Info.plist')]));
  const config = JSON.parse(
    fs.readFileSync(path.join(app, 'EXConstants.bundle', 'app.config'), 'utf8'),
  );
  const wanted = config.extra.google.iosClientId.split('.').reverse().join('.');
  const schemes = plist.CFBundleURLTypes.flatMap((type) => type.CFBundleURLSchemes ?? []);
  const there = schemes.includes(wanted);
  console.log(`${there ? 'PASS' : 'FAIL'}  Google's way back into the app: ${wanted}`);
  if (!there) console.log(`      The build answers to: ${schemes.join(', ')}`);
  return there;
}

/** A fresh simulator with the app on it. Returns its id. */
function boot(app) {
  const { runtimes } = JSON.parse(simctl('list', 'runtimes', '--json'));
  const newest = runtimes
    .filter((runtime) => runtime.isAvailable && runtime.platform === 'iOS')
    .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0];
  if (!newest) fail('No iPhone simulator runtime is installed.');
  const id = simctl('create', 'commotion-e2e', DEVICE, newest.identifier).trim();
  console.log(`${DEVICE}, iOS ${newest.version}`);
  simctl('boot', id);
  simctl('bootstatus', id, '-b');
  // Opening one of the app's links from outside asks "Open in Commotion staging?" the first time.
  simctl(
    'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval',
    `com.apple.CoreSimulator.CoreSimulatorBridge-->${SCHEME}`, '-string', BUNDLE_ID,
  );
  // A new iPhone's keyboard opens with a page about sliding over the letters, in place of its keys.
  for (const domain of ['com.apple.keyboard.preferences', 'com.apple.Preferences']) {
    simctl(
      'spawn', id, 'defaults', 'write', domain,
      'DidShowContinuousPathIntroduction', '-bool', 'true',
    );
  }
  simctl('install', id, app);
  return id;
}

/** One flow with Maestro. Returns its time and, when it failed, the step it failed on. */
async function runFlow(id, file) {
  const name = path.basename(file, '.yaml');
  const scratch = path.join(OUT, 'maestro-ios', name);
  fs.rmSync(scratch, { recursive: true, force: true });
  const started = Date.now();
  const { code, output } = await new Promise((resolve) => {
    let text = '';
    const child = spawn(
      MAESTRO,
      ['--device', id, 'test', '--test-output-dir', scratch, '--debug-output', scratch, file],
      { env, cwd: E2E },
    );
    child.stdout.on('data', (chunk) => (text += chunk));
    child.stderr.on('data', (chunk) => (text += chunk));
    const limit = setTimeout(() => {
      text += `\nTimed out after ${FLOW_MINUTES} minutes.`;
      child.kill('SIGKILL');
    }, FLOW_MINUTES * 60_000);
    child.on('error', (error) => (text += `\n${error.message}`));
    child.on('close', (status) => {
      clearTimeout(limit);
      resolve({ code: status, output: text });
    });
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  if (code === 0) return { name, seconds, passed: true };

  // Kept only for a failure: Maestro's steps, the picture, what was on screen, the app's log.
  const dir = path.join(FAIL, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'maestro.txt'), output);
  const keep = (fileName, make) => {
    try {
      make(path.join(dir, fileName));
    } catch {
      // The simulator may be the thing that failed: Maestro's output is still there.
    }
  };
  keep('screen.png', (to) => simctl('io', id, 'screenshot', to));
  keep('screen.txt', (to) => {
    const tree = run(MAESTRO, ['--device', id, 'hierarchy', '--compact'], { timeout: 120_000 });
    fs.writeFileSync(to, tree);
    // In the log too, so a failure can be read without the files.
    const words = [...tree.matchAll(/(?:resource-id|text|accessibilityText)=([^;"]+)/g)];
    console.log(`      On screen: ${words.map((match) => match[1]).join(' | ').slice(0, 3000)}`);
  });
  // Maestro's own log says why when it stops without a word.
  keep('maestro.log', (to) => {
    const log = fs.readdirSync(scratch, { recursive: true }).find((one) => path.basename(one) === 'maestro.log');
    fs.writeFileSync(to, fs.readFileSync(path.join(scratch, log), 'utf8').slice(-200_000));
  });
  keep('app.log', (to) =>
    fs.writeFileSync(
      to,
      simctl(
        'spawn', id, 'log', 'show', '--last', '5m', '--style', 'compact',
        '--predicate',
        `subsystem == "com.facebook.react.log" OR eventMessage CONTAINS "${BUNDLE_ID}" OR eventMessage CONTAINS "digitizer did disappear"`,
      ).slice(-200_000),
    ),
  );
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  console.log(lines.slice(-12).map((line) => `      ${line.slice(0, 300)}`).join('\n'));
  const at = lines.findIndex((line) => /FAILED$|Exception:/.test(line));
  const step = (at >= 0 ? lines.slice(at, at + 2).join(' ') : (lines.at(-1) ?? '')).slice(0, 300);
  return { name, seconds, passed: false, step };
}

/**
 * The simulator's own line when its touch screen goes away for a moment with the finger still down. The
 * app is told that the touch was cancelled, so a tap does nothing. No real phone does this to a finger.
 */
const TOUCH_TAKEN = /^\S+ (\S+) .*TouchEvents\] cancel -- digitizer did disappear/gm;

/** Whether that happened to the last touch of a failed flow: only then is the phone at fault. */
function touchTaken(dir) {
  const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
  try {
    const touches = read('maestro.log').matchAll(/^(\S+) .*: (?:Tap on|Swipe from) .* RUNNING$/gm);
    const last = [...touches].at(-1)?.[1];
    return Boolean(last) && [...read('app.log').matchAll(TOUCH_TAKEN)].some(([, at]) => at >= last);
  } catch {
    return false;
  }
}

async function flows(app, files, before = true) {
  const id = boot(app);
  const results = [];
  for (const file of files) {
    let result = await runFlow(id, file);
    const kept = path.join(FAIL, result.name);
    if (!result.passed && touchTaken(kept)) {
      console.log(`      ${result.name}: the phone took the last touch away from the app, running it once more.`);
      const first = `${kept}-touch-taken`;
      fs.rmSync(first, { recursive: true, force: true });
      fs.renameSync(kept, first);
      const why = `Second try, after the phone took a touch away from the app before: ${result.step}`;
      result = { ...(await runFlow(id, file)), why };
    }
    results.push(result);
    console.log(
      `${result.passed ? 'PASS' : 'FAIL'}  ${result.name}  ${result.seconds} s` +
        (result.passed ? '' : `  at: ${result.step}`) +
        (result.why ? `  UNSTEADY: ${result.why}` : ''),
    );
  }
  simctl('delete', id);
  const passed = results.filter((result) => result.passed).length;
  console.log(`${passed} of ${results.length} passed on the iPhone simulator.`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = results.map(
      ({ name, seconds, passed: ok, step = '', why = '' }) =>
        `| ${ok ? (why ? '**Unsteady**' : 'Pass') : 'Fail'} | ${name} | ${seconds} s | ${`${step} ${why}`.trim().replaceAll('|', '/')} |`,
    );
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### ${passed} of ${results.length} flows passed\n\n| | Flow | Time | Failed at |\n|---|---|---|---|\n${rows.join('\n')}\n`,
    );
  }
  process.exit(before && passed === results.length ? 0 : 1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Pictures to look at: each board once it stands still, then the ones that need a tap. */
async function pictures(app, wanted) {
  const id = boot(app);
  const out = path.join(OUT, 'pictures-ios');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  simctl('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
  const list = boards(wanted, !wanted.length);
  for (const [index, label] of list.entries()) {
    // A board opens over the last one. Now and then the app starts afresh, so they do not pile up.
    const cold = index % 12 === 0;
    if (cold && index) simctl('terminate', id, BUNDLE_ID);
    openLink(id, `${SCHEME}:/${boardLink(label)}`);
    await sleep(cold ? 9000 : 3000);
    const file = path.join(out, `${boardFile(label)}.png`);
    let before = null;
    for (let look = 0; look < 5; look += 1) {
      simctl('io', id, 'screenshot', file);
      const now = fs.readFileSync(file);
      if (before?.equals(now)) break;
      before = now;
      await sleep(1000);
    }
  }
  console.log(`${list.length} boards.`);
  simctl('terminate', id, BUNDLE_ID);
  openLink(id, `${SCHEME}:/${boardLink('5.16 Explore, a friend at a café')}`);
  await sleep(12000);
  const camera = spawn('xcrun', ['simctl', 'io', id, 'recordVideo', '--codec', 'h264', '--force', path.join(out, 'surface.mp4')], { stdio: 'inherit' });
  await sleep(2000);
  const looks = await runFlow(id, path.join(E2E, 'native', 'looks.yaml'));
  camera.kill('SIGINT');
  await new Promise((done) => camera.on('close', done));
  // Maestro puts them beside its own files, or where it was started.
  const taken = path.join(OUT, 'maestro-ios', 'looks');
  for (const [dir, deep] of [[taken, true], [E2E, false]]) {
    for (const file of fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: deep }) : []) {
      if (!/(^|[\\/])tap-[^\\/]*\.png$/.test(file)) continue;
      fs.copyFileSync(path.join(dir, file), path.join(out, path.basename(file)));
    }
  }
  console.log(looks.passed ? 'Every tap for the pictures worked.' : `The taps stopped at: ${looks.step}`);
  simctl('delete', id);
  process.exit(looks.passed ? 0 : 1);
}

const [command, given, ...rest] = process.argv.slice(2);
const partAt = rest.indexOf('--part');
const [part, parts] = partAt < 0 ? [1, 1] : rest[partAt + 1].split('/').map(Number);
const wanted = partAt < 0 ? rest : rest.toSpliced(partAt, 2);
if (!given || !fs.existsSync(given)) fail('Say what to do and give the path of the .app.');
const app = path.resolve(given);
fs.mkdirSync(OUT, { recursive: true });

if (command === 'bundle') {
  bundle(app);
} else if (command === 'flows') {
  const all = fs
    .readdirSync(path.join(E2E, 'flows'))
    .filter((file) => file.endsWith('.yaml'))
    .filter((file) => !wanted.length || wanted.some((name) => file.includes(name)))
    .sort()
    .map((file) => path.join(E2E, 'flows', file));
  if (!all.length) fail(`No flow matches ${wanted.join(', ')}.`);
  const mine = all.filter((_, index) => index % parts === part - 1);
  if (mine.length) await flows(app, mine);
  else console.log(`Nothing for part ${part}: ${all.length} flow(s) in ${parts} parts.`);
} else if (command === 'parts') {
  // A copy, so the real app stays as it was.
  const copy = path.join(OUT, 'parts', path.basename(app));
  fs.rmSync(path.dirname(copy), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  run('cp', ['-R', app, copy]);
  bundle(copy, path.join('testing', 'nativeParts.tsx'));
  await flows(copy, [path.join(E2E, 'native', 'parts.yaml')], returnAddress(app));
} else if (command === 'pictures') {
  await pictures(app, wanted);
} else {
  fail(`Unknown command ${command}.`);
}
