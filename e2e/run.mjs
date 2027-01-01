// The tap-through (D102): `node e2e/run.mjs [flow ...]`. Builds this checkout's JavaScript into the
// preview build's APK, puts it on a headless emulator that has no network, and runs the flows.
// e2e/README.md has the set-up. GitHub runs the same script in parts, with an app it built itself
// (.github/workflows/android-flows.yml): --build <file>, --phone, --apk <file> and --install-only.
// --build <file> --measure makes the app that measure.mjs reads.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { SILENT, silence } from './silence.mjs';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.dirname(E2E);
const APP = path.join(REPO, 'app');
const MODULES = path.join(APP, 'node_modules');
const OUT = path.join(E2E, '.out');

// On Windows everything is in one folder. On GitHub's Linux the SDK and Java are the machine's own.
const WINDOWS = process.platform === 'win32';
const EXE = WINDOWS ? '.exe' : '';
const HOME = process.env.E2E_ANDROID ?? 'C:\\Android';
const SDK = WINDOWS ? path.join(HOME, 'Sdk') : (process.env.ANDROID_HOME ?? '');
const JAVA_HOME = WINDOWS ? path.join(HOME, 'jdk-17') : (process.env.JAVA_HOME ?? '');
const ADB = path.join(SDK, 'platform-tools', `adb${EXE}`);
const EMULATOR = path.join(SDK, 'emulator', `emulator${EXE}`);
const BUILD_TOOLS = path.join(SDK, 'build-tools', '35.0.0');
const MAESTRO = path.join(HOME, 'maestro', 'bin', WINDOWS ? 'maestro.bat' : 'maestro');
const JAR = path.join(JAVA_HOME, 'bin', `jar${EXE}`);
const SCRCPY = path.join(HOME, 'scrcpy', 'scrcpy.exe');
const KEYSTORE = path.join(HOME, 'e2e.keystore');
const PRELUDE = path.join(E2E, 'device', 'prelude.js');
// --measure: what counts the app's work, for measure.mjs. In front of the bundle, never in the app.
const COUNTER = path.join(E2E, 'device', 'measure.js');

// The preview build the flows run inside (docs/STATUS.md). Change both lines after a new build.
const BUILD_ID = '449496d1-adbd-4798-9c9e-f642ca9b806c';
const OWN_BASE = process.env.E2E_BASE_APK;
const BASE_APK = OWN_BASE ?? path.join(HOME, 'apk', 'commotion-preview-449496d1.apk');
const BASE_NAME = OWN_BASE ? 'the native build made on this machine' : `preview build ${BUILD_ID.slice(0, 8)}`;

const AVD = 'commotion';
const SERIAL = 'emulator-5580';
const PORT = '5580';
const SNAPSHOT = 'e2e';
const SNAPSHOT_LIMIT = 90_000;
const COLD_LIMIT = 5 * 60_000;

const env = {
  ...process.env,
  JAVA_HOME,
  ANDROID_HOME: SDK,
  ANDROID_SDK_ROOT: SDK,
  ANDROID_AVD_HOME: path.join(HOME, 'avd'),
  MAESTRO_CLI_NO_ANALYTICS: '1',
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true',
  MSYS_NO_PATHCONV: '1',
};

const SNAPSHOT_DIR = path.join(env.ANDROID_AVD_HOME, `${AVD}.avd`, 'snapshots', SNAPSHOT);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function run(file, args, options = {}) {
  return execFileSync(file, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}

const adb = (...args) => run(ADB, ['-s', SERIAL, ...args], { timeout: 180_000 });
const tryAdb = (...args) => {
  try {
    return adb(...args).trim();
  } catch {
    return '';
  }
};

const git = (...args) => run('git', args, { cwd: REPO }).trim();

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** The app's id, from the APK itself: app/app.config.ts put it there. */
const packageOf = (apk) =>
  run(path.join(BUILD_TOOLS, `aapt2${EXE}`), ['dump', 'packagename', apk]).trim();

/** Maestro is a script: Windows needs a shell to start it. */
const maestro = (args) =>
  WINDOWS ? ['cmd.exe', ['/d', '/c', MAESTRO, ...args]] : [MAESTRO, args];

/** Stops a process this run started, with everything that one started (on Linux: its group). */
function stopTree(child) {
  if (WINDOWS) run('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  else process.kill(-child.pid, 'SIGKILL');
}

/**
 * A linked node_modules is refused. Linked checkouts share cache entries in the bundler, and one of
 * them can then be built with another's screens without a word.
 */
function checkModules() {
  if (!fs.existsSync(MODULES)) fail('Run `npm ci` in app/ first.');
  const real = fs.realpathSync.native(MODULES);
  const plain = path.join(fs.realpathSync.native(APP), 'node_modules');
  if (!fs.lstatSync(MODULES).isSymbolicLink() && path.relative(real, plain) === '') return;
  fail(
    `app/node_modules is a link to ${real}. The tap-through could then test another checkout's screens.\n` +
      'Make a real copy (the first line removes the link only):\n' +
      `  cmd /c rmdir "${MODULES}"\n` +
      `  robocopy "${real}" "${MODULES}" /E /MT:16 /NFL /NDL /NJH /NJS /NP`,
  );
}

/** Stops unless every screen and component in the bundle comes from this checkout's app/src. */
function checkBundle(bundle, sourceMap) {
  const map = JSON.parse(fs.readFileSync(sourceMap, 'utf8'));
  const sources = map.sections ? map.sections.flatMap((section) => section.map.sources) : map.sources;
  const own = path.join(APP, 'src') + path.sep;
  let ours = 0;
  const others = [];
  for (const source of sources) {
    // The map writes paths from app/, with or without a leading slash.
    const file = path.resolve(APP, source.replace(/^\//, ''));
    if (file.startsWith(own)) ours += 1;
    else if (/[\\/]app[\\/]src[\\/]/.test(file) && !/[\\/]node_modules[\\/]/.test(file)) others.push(file);
  }
  if (others.length) {
    fail(
      `The bundle holds ${others.length} modules from another checkout, for example ${others[0]}. ` +
        "Delete the bundler's cache (%TEMP%\\metro-cache) and run again.",
    );
  }
  if (!ours) fail('No module of app/src is in the bundle source map, so what is tested cannot be proven.');
  const hash = createHash('sha1').update(fs.readFileSync(bundle)).digest('hex').slice(0, 10);
  console.log(`Bundle ${hash}: ${sources.length} modules, ${ours} from app/src, all from this checkout.`);
}

/** What goes in front of the app's own JavaScript. */
const prelude = () =>
  [PRELUDE, ...(options.measure ? [COUNTER] : [])].map((file) => fs.readFileSync(file, 'utf8')).join('\n');

/** What the app under test is made of, and a key that changes when any of it does. */
function appVersion() {
  const commit = git('rev-parse', '--short', 'HEAD');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const dirty = git('status', '--porcelain', '--', 'app');
  const hash = createHash('sha1');
  hash.update(git('rev-parse', 'HEAD:app'));
  hash.update(git('diff', 'HEAD', '--', 'app'));
  for (const file of git('ls-files', '--others', '--exclude-standard', '--', 'app').split('\n')) {
    if (file) hash.update(file).update(fs.readFileSync(path.join(REPO, file)));
  }
  hash.update(BUILD_ID).update(BASE_APK).update(prelude());
  // How and from what it is built: this script, and where the packages are and which they are.
  hash.update(fs.readFileSync(fileURLToPath(import.meta.url))).update(fs.realpathSync.native(MODULES));
  const installed = path.join(MODULES, '.package-lock.json');
  if (fs.existsSync(installed)) hash.update(fs.readFileSync(installed));
  return {
    key: hash.digest('hex').slice(0, 12),
    line: `commit ${commit} (${branch})${dirty ? ' plus uncommitted changes in app/' : ''}`,
  };
}

/** The preview build's APK with this checkout's JavaScript in place of its own. */
function buildApk(key) {
  const apk = path.join(OUT, 'apk', `${key}.apk`);
  if (fs.existsSync(apk)) return apk;
  if (!fs.existsSync(BASE_APK)) {
    fail(`Missing ${BASE_APK}. Download the APK of EAS build ${BUILD_ID} there (e2e/README.md).`);
  }

  const stage = path.join(OUT, 'stage');
  fs.rmSync(stage, { recursive: true, force: true });
  fs.mkdirSync(path.join(stage, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(stage, 'res'), { recursive: true });

  // Offline on purpose: the Supabase address is one nothing answers, so no run can reach a server.
  const appEnv = {
    ...env,
    APP_ENV: 'staging',
    EXPO_NO_DOTENV: '1',
    EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: 'e2e-offline-not-a-key',
    EXPO_PUBLIC_UPDATE_MESSAGE: '',
  };
  const node = (args) => run(process.execPath, args, { cwd: APP, env: appEnv, timeout: 600_000 });

  // The bundle only works inside a build with the same native code.
  const cli = path.join('node_modules', 'expo-updates', 'bin', 'cli.js');
  const native = JSON.parse(node([cli, 'fingerprint:generate', '--platform', 'android'])).hash;
  run(JAR, ['xf', BASE_APK, 'assets/fingerprint'], { cwd: stage });
  const built = fs.readFileSync(path.join(stage, 'assets', 'fingerprint'), 'utf8').trim();
  fs.rmSync(path.join(stage, 'assets', 'fingerprint'));
  if (native !== built) {
    fail(
      `This checkout's native code (${native.slice(0, 10)}) differs from ${BASE_NAME} ` +
        `(${built.slice(0, 10)}): a new preview build is needed (docs/PREVIEWS.md, e2e/README.md).`,
    );
  }

  console.log('Building the JavaScript bundle (about a minute).');
  node([
    path.join('node_modules', 'expo', 'bin', 'cli'),
    'export:embed',
    '--platform', 'android',
    '--dev', 'false',
    '--entry-file', path.join('node_modules', 'expo-router', 'entry.js'),
    '--bundle-output', path.join(stage, 'bundle.js'),
    '--assets-dest', path.join(stage, 'res'),
    '--sourcemap-output', path.join(stage, 'bundle.map'),
  ]);
  checkBundle(path.join(stage, 'bundle.js'), path.join(stage, 'bundle.map'));

  // The prelude goes in front, then the whole is compiled as a release build would be.
  const source = path.join(stage, 'test-bundle.js');
  fs.writeFileSync(
    source,
    prelude() + fs.readFileSync(path.join(stage, 'bundle.js'), 'utf8'),
  );
  const hermes = path.join(WINDOWS ? 'win64-bin' : 'linux64-bin', `hermesc${EXE}`);
  run(path.join(MODULES, 'hermes-compiler', 'hermesc', hermes), [
    '-emit-binary', '-O', '-w',
    '-out', path.join(stage, 'assets', 'index.android.bundle'), source,
  ]);

  fs.mkdirSync(path.dirname(apk), { recursive: true });
  // Only the newest one is kept: each is about 60 MB.
  for (const old of fs.readdirSync(path.dirname(apk))) {
    fs.rmSync(path.join(path.dirname(apk), old), { force: true });
  }
  const unaligned = path.join(stage, 'unaligned.apk');
  fs.copyFileSync(BASE_APK, unaligned);
  run(JAR, ['uf0', unaligned, '-C', stage, 'assets/index.android.bundle']);
  const aligned = path.join(stage, 'aligned.apk');
  run(path.join(BUILD_TOOLS, `zipalign${EXE}`), ['-f', '-p', '4', unaligned, aligned]);
  if (!fs.existsSync(KEYSTORE)) {
    run(path.join(JAVA_HOME, 'bin', `keytool${EXE}`), [
      '-genkeypair', '-keystore', KEYSTORE, '-storepass', 'android', '-keypass', 'android',
      '-alias', 'e2e', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-dname', 'CN=e2e',
    ]);
  }
  run(path.join(JAVA_HOME, 'bin', `java${EXE}`), [
    '-jar', path.join(BUILD_TOOLS, 'lib', 'apksigner.jar'),
    'sign', '--ks', KEYSTORE, '--ks-pass', 'pass:android', '--out', apk, aligned,
  ]);
  fs.rmSync(stage, { recursive: true, force: true });
  return apk;
}

const running = () => run(ADB, ['devices']).includes(`${SERIAL}\tdevice`);

/** Starts an emulator of our own, from the saved snapshot or cold. */
function startEmulator(cold) {
  const log = fs.openSync(path.join(OUT, 'emulator.log'), cold ? 'a' : 'w');
  const child = spawn(
    EMULATOR,
    [
      '-avd', AVD, '-port', PORT,
      '-no-window', '-no-audio', '-no-boot-anim',
      // GitHub's machines have no graphics card: the emulator draws with the processor there.
      '-gpu', WINDOWS ? 'host' : 'swiftshader_indirect',
      ...(cold ? ['-no-snapshot-load'] : ['-snapshot', SNAPSHOT]),
      '-no-snapshot-save',
    ],
    { env, detached: true, stdio: ['ignore', log, log] },
  );
  child.unref();
  return child;
}

/** Whether it booted within the limit. */
async function booted(child, limit) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    await sleep(2000);
    if (running() && tryAdb('shell', 'getprop', 'sys.boot_completed') === '1') return true;
    if (child.exitCode !== null) break;
  }
  return false;
}

/**
 * Stops the emulator this run started, with its qemu process: `child.kill()` would leave that one
 * running. Only that process and its own children are ever touched.
 */
function stopEmulator(child) {
  try {
    if (child.exitCode === null) {
      stopTree(child);
      return;
    }
    if (!WINDOWS) return;
    // The launcher is gone already: a qemu it left behind still names it as its parent.
    run('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Get-CimInstance Win32_Process -Filter "ParentProcessId=${child.pid} AND Name LIKE 'qemu-system%'" | ` +
        'ForEach-Object { Stop-Process -Id $_.ProcessId -Force }',
    ]);
  } catch {
    // Already stopped.
  }
}

/** Renames the snapshot's folder with the date and time. It is never deleted. */
async function setSnapshotAside() {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const aside = `${SNAPSHOT_DIR}-aside-${stamp}`;
  // Windows lets go of a stopped emulator's files a moment late.
  for (let attempt = 1; ; attempt += 1) {
    await sleep(3000);
    try {
      fs.renameSync(SNAPSHOT_DIR, aside);
      return aside;
    } catch (error) {
      if (attempt === 5) return `${SNAPSHOT_DIR} (could not be renamed: ${error.code})`;
    }
  }
}

/**
 * Starts the emulator from the saved snapshot if there is one. If that one does not come up, it is
 * stopped, the snapshot is set aside and it starts once more, cold. Returns whether it started cold.
 */
async function boot() {
  fs.mkdirSync(OUT, { recursive: true });
  let cold = !fs.existsSync(SNAPSHOT_DIR);
  let child = startEmulator(false);
  let up = await booted(child, cold ? COLD_LIMIT : SNAPSHOT_LIMIT);
  if (!up && !cold && child.exitCode === null) {
    console.log(`The emulator is still offline ${SNAPSHOT_LIMIT / 1000} s after starting from the snapshot: stopping it.`);
    stopEmulator(child);
    console.log(`Snapshot set aside as ${await setSnapshotAside()}. Starting once more, cold.`);
    cold = true;
    child = startEmulator(true);
    up = await booted(child, COLD_LIMIT);
  }
  if (up) return cold;
  stopEmulator(child);
  fail(`The emulator did not boot. See ${path.join(OUT, 'emulator.log')}.`);
}

/** --watch: a window that mirrors the emulator and cannot control it. Nothing if it cannot. */
function watch() {
  try {
    if (!fs.existsSync(SCRCPY) || !running()) return;
    const open = run('powershell.exe', [
      '-NoProfile',
      '-Command',
      "Get-CimInstance Win32_Process -Filter \"name='scrcpy.exe'\" | ForEach-Object CommandLine",
    ]);
    if (open.includes(SERIAL)) return;
    spawn(SCRCPY, ['-s', SERIAL, '--no-control'], {
      env: { ...env, ADB },
      detached: true,
      stdio: 'ignore',
    }).unref();
  } catch {
    // Watching is a convenience: the run goes on without it.
  }
}

/** Waits until a phone that has just started for the first time has finished its own work. */
async function settle() {
  const end = Date.now() + 3 * 60_000;
  while (Date.now() < end) {
    await sleep(5000);
    if (Number(tryAdb('shell', 'cat', '/proc/loadavg').split(' ')[0] || 99) < 1.5) return;
  }
}

/** Waits until the processor has had little to do for three seconds in a row, a minute at most. */
async function calm() {
  const read = () => tryAdb('shell', 'head', '-1', '/proc/stat').split(/ +/).slice(1, 9).map(Number);
  let before = read();
  for (let second = 0, quiet = 0; second < 60 && quiet < 3; second += 1) {
    await sleep(1000);
    const now = read();
    const spent = now.map((ticks, i) => ticks - before[i]);
    const idle = (spent[3] + spent[4]) / spent.reduce((sum, ticks) => sum + ticks, 0);
    quiet = idle > 0.75 ? quiet + 1 : 0;
    before = now;
  }
}

/**
 * Opens a newly installed app once and closes it. The very first start is the slowest there is, and on a
 * slow machine one in four got Android's opening animation stuck (see STUCK). After this it is rare. What it
 * keeps out of the flows is said out loud instead: how long that start held the app's main thread.
 */
async function openOnce(id) {
  tryAdb('logcat', '-c');
  adb('shell', 'am', 'start', '-W', '-n', `${id}/.MainActivity`);
  await sleep(3000);
  await calm();
  const process = tryAdb('shell', 'pidof', id);
  const said = tryAdb('logcat', '-d', '-v', 'threadtime').split('\n');
  const skipped = said
    .filter((line) => line.includes(` ${process} `))
    .map((line) => Number(line.match(/Skipped (\d+) frames/)?.[1] ?? 0));
  firstStart = {
    // Android counts the frames that were not drawn, 60 to a second.
    busy: Math.round((Math.max(0, ...skipped) * 1000) / 60),
    late: said.some((line) => line.includes('transferring splash screen timeout') && line.includes(id)),
  };
  console.log(
    `Very first start: the app's main thread was busy for ${firstStart.busy} ms at a stretch` +
      (firstStart.late ? ', and Android gave up waiting for it after 2 s.' : '.'),
  );
  adb('shell', 'am', 'force-stop', id);
}

/** What openOnce saw, for the table on the run's page. */
let firstStart;

/**
 * Puts the APK on the emulator unless it is there already (or `fresh`), and saves the snapshot
 * (`keep`: not on a machine that is thrown away afterwards). Without `open` the app is left never opened,
 * for the flow FIRST.
 */
async function install(apk, id, key, fresh, keep, { open = true } = {}) {
  const marker = '/data/local/tmp/e2e-app';
  if (!fresh && tryAdb('shell', 'cat', marker) === key && tryAdb('shell', 'pm', 'path', id)) return;
  console.log('Installing the app on the emulator.');
  // No network: the app can then neither fetch a preview update nor reach a server.
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  adb('shell', 'settings', 'put', 'global', 'window_animation_scale', '0');
  adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '0');
  tryAdb('uninstall', id);
  // The app under its old id (until Dec 2026) would answer the same links.
  tryAdb('uninstall', 'com.caffeapp.staging');
  adb('install', apk);
  // The preview build holds arm64 libraries only. Android translates them, but the app's loader
  // looks for them unpacked, so they are unpacked by hand (needs root, which this image allows).
  if (!run(JAR, ['tf', apk]).includes('lib/x86_64/')) {
    adb('root');
    await sleep(2000);
    adb('wait-for-device');
    adb('push', path.join(E2E, 'device', 'libs.sh'), '/data/local/tmp/e2e-libs.sh');
    adb('shell', 'sh', '/data/local/tmp/e2e-libs.sh', id);
  }
  // small-screens.mjs reads the id from the phone.
  adb('shell', `echo ${id} > ${marker}-id`);
  adb('shell', `echo ${key} > ${marker}`);
  if (open) {
    await openOnce(id);
    await saveInstalled(keep);
  }
}

/** Off the app and, on a machine that is kept, the phone saved as it is with the app on it. */
async function saveInstalled(keep) {
  adb('shell', 'input', 'keyevent', 'HOME');
  await sleep(3000);
  if (keep) adb('emu', 'avd', 'snapshot', 'save', SNAPSHOT);
}

/** The flow that is the app's very first start. It takes openOnce's place on the machine that runs it. */
const FIRST = '00-first-start';

/** What the phone says is wrong with the app, whatever the time taken: a crash, gone, or not on top. */
function appFault(id) {
  if (tryAdb('logcat', '-b', 'crash', '-d').includes(id)) return 'The app crashed (crash.txt has its entry)';
  if (!tryAdb('shell', 'pidof', id)) return 'The app closed: its process is not running';
  const top = tryAdb('shell', 'dumpsys', 'activity', 'activities')
    .split('\n')
    .find((line) => line.includes('topResumedActivity'));
  if (!top?.includes(`${id}/`)) return `The app is not on top: ${top?.trim() ?? 'Android names nothing there'}`;
}

/** Maestro's own log of a run, wherever it put it. */
function maestroLog(scratch) {
  const file = fs.existsSync(scratch)
    ? fs.readdirSync(scratch, { recursive: true }).find((one) => path.basename(one) === 'maestro.log')
    : undefined;
  return file ? path.join(scratch, file) : undefined;
}

/** What one flow may take in all. */
const FLOW_LIMIT = 10 * 60_000;

/**
 * Android's own word for a fault of the phone: it believes that the app is still opening, for as long as the
 * app runs. Maestro's touches wait for that, 5 s for the finger down and 5 s for up, so every tap takes 10 s
 * and nothing that shows for a few seconds can be checked. A finger does not wait. See e2e/README.md, "When
 * the phone is at fault".
 */
const STUCK = /Timed out waiting for animations to complete.*starting_reveal/;
/** How often a flow starts again for that. After it the flow goes on as it is, and says so. */
const STARTS = 2;

/**
 * One flow with Maestro. Returns its time and, when it failed, the step it failed on. A flow that went
 * silent has `silent` as well: who had stopped answering (silence.mjs). `again`: its second run.
 * `cut`: Maestro was stopped in the middle, so it has to be cleaned up after. `stuck`: see STUCK;
 * with `leave` the flow goes on all the same.
 */
async function runFlow(file, quiet, { again = false, leave = false } = {}) {
  const name = path.basename(file, '.yaml');
  const dir = path.join(OUT, 'fail', name);
  const quietDir = path.join(dir, again ? 'silent-again' : 'silent');
  if (!again) fs.rmSync(dir, { recursive: true, force: true });
  const scratch = path.join(OUT, 'maestro', name);
  fs.rmSync(scratch, { recursive: true, force: true });
  tryAdb('logcat', '-c');
  const started = Date.now();
  const { code, output, silent, cut, stuck } = await new Promise((resolve) => {
    let text = '';
    let last = Date.now();
    let asked;
    let cut = false;
    let stuck = false;
    const child = spawn(
      ...maestro(['--device', SERIAL, 'test', '--test-output-dir', scratch, '--debug-output', scratch, file]),
      { env, cwd: E2E, windowsHide: true, detached: !WINDOWS },
    );
    for (const from of [child.stdout, child.stderr]) {
      from.on('data', (chunk) => {
        text += chunk;
        last = Date.now();
      });
    }
    const closed = new Promise((done) => child.on('close', done));
    const stop = async () => {
      try {
        if (child.exitCode === null && child.signalCode === null) {
          stopTree(child);
          cut = true;
        }
      } catch {
        // It stopped by itself just now.
      }
      await closed;
    };
    const ask = (alive) =>
      quiet.ask(quietDir, { alive, stop, opened: /Launch app .*COMPLETED/.test(text) });
    let heard = '';
    // The phone's log is written down while it is made: Maestro alone fills Android's own store in a minute.
    fs.mkdirSync(OUT, { recursive: true });
    const log = fs.createWriteStream(PHONE_LOG).on('error', () => {});
    const phone = spawn(ADB, ['-s', SERIAL, 'logcat', ...ALL_BUT_MAESTRO], { env, windowsHide: true });
    phone.on('error', () => {});
    phone.stdout.on('data', (chunk) => {
      log.write(chunk);
      const said = heard + chunk;
      heard = said.slice(-4000);
      if (stuck || !STUCK.test(said)) return;
      stuck = true;
      // A check that has failed stays failed.
      if (!leave && !asked && !/FAILED|Exception:/.test(text)) void stop();
    });
    const watch = setInterval(() => {
      if (asked || cut) return;
      if (Date.now() - started > FLOW_LIMIT) {
        // Without the times one reads this as a hang at the last step: maestro.log has them.
        text += `\nTimed out after ${FLOW_LIMIT / 60_000} minutes, ${Math.round((Date.now() - last) / 1000)} s into this step.`;
        void stop();
      } else if (Date.now() - last > SILENT) {
        text += `\nNothing more for ${SILENT / 1000} s.`;
        asked = ask(true);
      }
    }, 1000);
    void closed.then(async (status) => {
      clearInterval(watch);
      phone.stdout.removeAllListeners('data');
      phone.kill();
      await new Promise((done) => log.end(done));
      // Maestro that loses its driver ends without a word: no step says FAILED and no check was made.
      if (!asked && !cut && status !== 0 && /> Flow /.test(text) && !/FAILED|Exception:|is not connected/.test(text)) {
        text += '\nMaestro stopped without a word.';
        asked = ask(false);
      }
      resolve({ code: status, output: text, silent: await asked, cut, stuck });
    });
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  // A step that only warned, or a second look from the top, is shown even when the flow passes.
  const retried = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /WARNED$|^Looking again from the top.*(COMPLETED|FAILED)$/.test(line));
  const log = maestroLog(scratch);
  if (log) {
    fs.mkdirSync(path.join(OUT, 'logs'), { recursive: true });
    fs.copyFileSync(log, path.join(OUT, 'logs', `${name}${again ? '-again' : ''}.log`));
  }
  fs.mkdirSync(path.join(OUT, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'logs', `${name}.banners`), fs.readFileSync(PHONE_LOG, 'utf8').split('\n').filter((one) => one.includes('BANNER ')).join('\n'));
  if (code === 0 && !silent) {
    fs.rmSync(scratch, { recursive: true, force: true });
    return { name, seconds, passed: true, retried, stuck };
  }
  if (stuck && cut && !silent && !leave) return { name, seconds, passed: false, retried, cut, stuck };
  // Kept only for a failure: the picture, the app's log and Maestro's output.
  fs.mkdirSync(dir, { recursive: true });
  const to = silent ? quietDir : dir;
  fs.writeFileSync(path.join(to, 'maestro.txt'), output);
  if (log) fs.copyFileSync(log, path.join(to, 'maestro.log'));
  // silence.mjs has the pictures and the logs of a silent one.
  if (!silent) keepScreen(dir);
  const killed = !silent && killedAtStart(path.join(dir, 'logcat.txt'));
  fs.rmSync(scratch, { recursive: true, force: true });
  // The first step Maestro did not complete.
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  // A step that failed says FAILED; a script that threw says Exception on its own line.
  const at = lines.findIndex((line) => /FAILED$|Exception:/.test(line));
  const found = at >= 0 ? lines.slice(at, at + 2).join(' ') : (lines.at(-1) ?? '');
  // What it was doing when it went silent: the last line before the one that says so.
  const doing = lines.filter((line) => /\.\.\.( COMPLETED)?$/.test(line)).at(-1) ?? 'its start';
  const step = silent ? `silent at: ${doing} (${silent.words})` : `${killed ? `${KILLED}: ` : ''}${found.slice(0, 200)}`;
  return { name, seconds, passed: false, step, retried, cut, stuck, ...(silent && { silent: silent.app }) };
}

/** The phone's log of the flow that runs, as it is made. */
const PHONE_LOG = path.join(OUT, 'phone.log');
/** Everything the phone says, with times, but for Maestro's own lines: thousands a second, and none of use. */
const ALL_BUT_MAESTRO = ['-b', 'all', '-v', 'threadtime', 'Maestro:S', '*:V'];
const KILLED = 'Android killed the app as it started, see "When the phone is at fault"';
/**
 * Whether the app never came because Android took its new process for the old one's (README.md, "When the
 * phone is at fault"). The flow has failed all the same: this only says so, and spares the next search.
 */
function killedAtStart(file) {
  const log = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  return /START u0 .*app\.thecommotion[\s\S]*Killing \d+:app\.thecommotion.*: remove task/.test(log);
}

/**
 * What a failure needs beside Maestro's words: the phone's own log since the flow began, its windows, the
 * picture and the words on screen. The log is the whole one, with times: kept to the app's own errors it
 * was empty when the app had not come as far as its first line, which is just when it is needed.
 */
function keepScreen(dir) {
  const keep = (file, make) => {
    try {
      fs.writeFileSync(path.join(dir, file), make());
    } catch {
      // The emulator may be the thing that failed: Maestro's output is still there.
    }
  };
  // The picture first: what is on screen may change as soon as Maestro has let go.
  keep('screen.png', () => run(ADB, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { encoding: 'buffer' }));
  keep('logcat.txt', () => {
    const written = fs.existsSync(PHONE_LOG) ? fs.readFileSync(PHONE_LOG, 'utf8') : '';
    return (written || adb('logcat', '-d', ...ALL_BUT_MAESTRO)).slice(-8_000_000);
  });
  keep('windows.txt', () => adb('shell', 'dumpsys', 'window', 'windows'));
  // What was on screen as words: cheaper to read than the picture.
  keep('screen.txt', () => {
    const tree = run(...maestro(['--device', SERIAL, 'hierarchy', '--compact']), { timeout: 60_000 });
    return [...tree.matchAll(/(?:resource-id|text|accessibilityText)=[^;"]+/g)]
      .map((match) => match[0])
      .filter((word) => !word.includes('com.android.systemui'))
      .join('\n');
  });
}

const { values: options, positionals: wanted } = parseArgs({
  allowPositionals: true,
  options: {
    keep: { type: 'boolean', default: false },
    fresh: { type: 'boolean', default: false },
    watch: { type: 'boolean', default: false },
    // The parts GitHub runs on different machines.
    build: { type: 'string' },
    measure: { type: 'boolean', default: false },
    phone: { type: 'boolean', default: false },
    apk: { type: 'string' },
    'install-only': { type: 'boolean', default: false },
  },
});

/** Stops with what is missing, before anything has started. */
function need(...files) {
  for (const file of files) {
    if (!fs.existsSync(file)) fail(`Missing ${file}: see "Set-up" in e2e/README.md.`);
  }
}

/** The APK to test, its app id and a key that changes with it: a given one, or this checkout's. */
function appUnderTest() {
  if (options.apk) {
    const apk = path.resolve(options.apk);
    need(apk);
    const key = createHash('sha1').update(fs.readFileSync(apk)).digest('hex').slice(0, 12);
    console.log(`App: ${path.basename(apk)} (${key}), offline.`);
    return { apk, key, id: packageOf(apk) };
  }
  checkModules();
  const version = appVersion();
  console.log(`App: ${version.line}, in ${BASE_NAME}, offline.`);
  // --fresh: the APK kept for this key is built again and installed again.
  if (options.fresh) fs.rmSync(path.join(OUT, 'apk', `${version.key}.apk`), { force: true });
  const apk = buildApk(version.key);
  return { apk, key: version.key, id: packageOf(apk) };
}

/** Every flow names the app it opens. One that names another would only fail after a long wait. */
function checkIds(flows, id) {
  const common = path.join(E2E, 'flows', 'common');
  for (const file of [...flows, ...fs.readdirSync(common).map((name) => path.join(common, name))]) {
    const named = fs.readFileSync(file, 'utf8').match(/^appId: *(\S+)/m)?.[1];
    if (named !== id) fail(`${path.relative(REPO, file)} opens ${named}, but this app is ${id} (app/app.config.ts).`);
  }
}

async function stopOwn() {
  tryAdb('emu', 'kill');
  await sleep(5000);
  try {
    run(ADB, ['kill-server']);
  } catch {
    // Already stopped.
  }
}

async function main() {
  const java = path.join(JAVA_HOME, 'bin', `java${EXE}`);
  // --phone: a new emulator started once and saved, with no app on it.
  if (options.phone) {
    need(ADB, EMULATOR);
    if (running()) fail('An emulator is already up.');
    await boot();
    await settle();
    adb('emu', 'avd', 'snapshot', 'save', SNAPSHOT);
    await stopOwn();
    return;
  }
  // --build: the app under test, put where it is asked for.
  if (options.build) {
    need(java);
    const { apk, id } = appUnderTest();
    fs.copyFileSync(apk, options.build);
    console.log(`${options.build}: ${id}`);
    return;
  }

  need(ADB, EMULATOR, MAESTRO, java);
  const all = fs.readdirSync(path.join(E2E, 'flows')).filter((file) => file.endsWith('.yaml')).sort();
  // In the order asked for, or by name.
  const chosen = wanted.length ? wanted.flatMap((name) => all.filter((file) => file.includes(name))) : all;
  const flows = [...new Set(chosen)].map((file) => path.join(E2E, 'flows', file));
  if (!flows.length) fail(`No flow matches ${wanted.join(', ')}.`);

  const started = Date.now();
  const { apk, key, id } = appUnderTest();
  checkIds(flows, id);

  const startedHere = !running();
  // After a cold start the app is installed again, which also saves a new snapshot.
  const cold = startedHere && (await boot());
  const results = [];
  try {
    if (options.watch) watch();
    const first = !options['install-only'] && flows.find((file) => path.basename(file, '.yaml') === FIRST);
    // First of all, on an app that nobody has opened.
    if (first) flows.splice(0, 0, ...flows.splice(flows.indexOf(first), 1));
    await install(apk, id, key, options.fresh || cold || Boolean(first), !options.apk, { open: !first });
    console.log(`Ready after ${Math.round((Date.now() - started) / 1000)} s.`);
    if (options['install-only']) return;
    // Room for what the phone says faster than it is read: Maestro fills Android's own 256 KB in a second.
    tryAdb('logcat', '-G', '16M');
    const quiet = silence({ adb: ADB, serial: SERIAL, javaHome: JAVA_HOME, env, app: id, maestro });
    for (const flow of flows) {
      let result = await runFlow(flow, quiet);
      let lostTime = 0;
      // FIRST is asked again what the phone says: only an app that is alive and well may start again.
      let fault = flow === first ? appFault(id) : undefined;
      for (let start = 1; start <= STARTS && result.stuck && result.cut && !result.silent && !fault; start += 1) {
        console.log(`      ${result.name}: Android's opening animation is stuck, starting again.`);
        lostTime += result.seconds;
        await quiet.clean();
        // A second try of the first start is a first start too.
        if (flow === first) await install(apk, id, key, true, false, { open: false });
        result = await runFlow(flow, quiet, { leave: start === STARTS });
        if (flow === first) fault = appFault(id);
        result.retried.unshift(`Second try, after: Android's opening animation was stuck, so every touch took 10 s (${lostTime} s lost)`);
      }
      if (result.stuck && !result.cut) result.retried.unshift("Android's opening animation was stuck all along: every touch took 10 s.");
      // Maestro now and then loses the device between flows. That alone is tried once more, and a
      // flow that then passes is reported as unsteady.
      if (!result.passed && /is not connected/.test(result.step)) {
        console.log(`      ${result.name}: the device was lost, trying once more.`);
        run(ADB, ['wait-for-device'], { timeout: 60_000 });
        const lost = result.step;
        if (flow === first) await install(apk, id, key, true, false, { open: false });
        result = await runFlow(flow, quiet);
        result.retried.unshift(`Second try, after: ${lost}`);
      }
      // Silent: no check has failed. Unless the app itself was the one that froze or stopped, the flow
      // runs once more on a clean phone, and the result says so. A check that failed is never repeated.
      if (result.silent) {
        const before = result;
        console.log(`      ${before.name}: ${before.step}`);
        const again = before.silent === 'fine' || before.silent === 'unknown';
        const how = await quiet.restore();
        console.log(`      ${before.name}: ${how}${again ? ', running it once more' : ', no second run'}.`);
        if (again) {
          if (flow === first) await install(apk, id, key, true, false, { open: false });
          result = await runFlow(flow, quiet, { again: true, leave: true });
          if (result.silent) await quiet.restore();
          result.retried.unshift(...before.retried, `Second run, after it went ${before.step}; ${how}`);
          result.seconds += before.seconds;
          result.second = true;
        }
      }
      if (flow === first) {
        // Also after a pass: the app may have closed behind the last step. A second run may have changed it.
        fault = appFault(id);
        if (fault) {
          const dir = path.join(OUT, 'fail', result.name);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, 'crash.txt'), tryAdb('logcat', '-b', 'crash', '-d'));
          if (result.passed) keepScreen(dir);
          result.passed = false;
          result.step = [fault, result.step].filter(Boolean).join('. At: ');
        }
        await saveInstalled(!options.apk);
      }
      if (result.cut) await quiet.clean();
      if (firstStart && !results.length) result.firstStart = firstStart;
      results.push(result);
      fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
      for (const line of result.retried) console.log(`      ${result.name}: ${line}`);
      console.log(
        `${result.passed ? (result.second ? 'PASS after silence' : 'PASS') : 'FAIL'}  ${result.name}  ${result.seconds} s` +
          (result.passed && !result.second ? '' : result.passed ? `  (e2e/.out/fail/${result.name}/silent)` : `  at: ${result.step}  (e2e/.out/fail/${result.name})`),
      );
    }
  } finally {
    if (startedHere && !options.keep && !options['install-only']) await stopOwn();
  }
  const failed = results.filter((result) => !result.passed).length;
  console.log(
    `${flows.length - failed} of ${flows.length} passed in ${Math.round((Date.now() - started) / 1000)} s.`,
  );
  process.exit(failed ? 1 : 0);
}

await main();
