// Many starts of the app on one emulator, to see how often the opening logo stays. Temporary (p7-logo-try).
//   node e2e/run.mjs --apk <apk> --install-only && node e2e/starts.mjs [--minutes 40] [--modes a,b]
// Modes: maestro-clear, maestro-warm (Maestro opens the app and looks all the time, as in the flows),
//        adb-clear, adb-warm (nobody looks but a picture now and then).
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(E2E, '.out', 'starts');
const HOME = process.env.E2E_ANDROID;
const SDK = process.env.ANDROID_HOME;
const ADB = path.join(SDK, 'platform-tools', 'adb');
const MAESTRO = path.join(HOME, 'maestro', 'bin', 'maestro');
const SERIAL = 'emulator-5580';
const env = { ...process.env, ANDROID_SDK_ROOT: SDK, MAESTRO_CLI_NO_ANALYTICS: '1', MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true' };
const { values: o } = parseArgs({
  options: {
    minutes: { type: 'string', default: '40' },
    modes: { type: 'string', default: 'maestro-clear,adb-clear,maestro-warm,adb-warm' },
  },
});
const SLOW = 15_000;
const LIMIT = 100_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const adb = (args, options = {}) =>
  execFileSync(ADB, ['-s', SERIAL, ...args], { env, encoding: 'utf8', maxBuffer: 256 << 20, timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'], ...options });
const tryAdb = (args, options) => {
  try {
    return adb(args, options);
  } catch (error) {
    return `failed: ${String(error.message).slice(0, 200)}`;
  }
};
const shell = (...args) => tryAdb(['shell', ...args]);
const id = shell('cat', '/data/local/tmp/e2e-app-id').trim();

/** What the picture shows: the phone's own splash, our opening screen, nothing yet, or the app. */
function look() {
  let raw;
  try {
    raw = execFileSync(ADB, ['-s', SERIAL, 'exec-out', 'screencap'], { env, maxBuffer: 64 << 20, timeout: 20_000 });
  } catch {
    return 'none';
  }
  const width = raw.readUInt32LE(0);
  const height = raw.readUInt32LE(4);
  const head = raw.length - width * height * 4;
  const at = (x, y) => [0, 1, 2].map((i) => raw[head + (y * width + x) * 4 + i]);
  const white = (p) => p.every((v) => v > 200);
  if (white(at(298, 598)) && white(at(419, 598)) && !white(at(245, 573))) return 'phone';
  if (white(at(248, 573)) && !white(at(298, 598)) && !white(at(360, 573))) return 'ours';
  const bg = [9, 12, 16];
  let dark = 0;
  let seen = 0;
  for (let y = 80; y < height - 60; y += 40)
    for (let x = 20; x < width; x += 40) {
      seen += 1;
      if (at(x, y).every((v, i) => Math.abs(v - bg[i]) < 5)) dark += 1;
    }
  return dark / seen > 0.985 ? 'night' : 'app';
}

function keep(dir, name) {
  fs.mkdirSync(dir, { recursive: true });
  const put = (file, text) => fs.writeFileSync(path.join(dir, `${name}-${file}`), text);
  try {
    put('screen.png', execFileSync(ADB, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { env, maxBuffer: 64 << 20, timeout: 20_000 }));
  } catch {
    // The phone is too busy for a picture.
  }
  put('logcat.txt', tryAdb(['logcat', '-d', '-b', 'all', '-v', 'threadtime']));
  put('window.txt', shell('dumpsys', 'window', 'windows'));
  put('activities.txt', shell('dumpsys', 'activity', 'activities'));
  put('layers.txt', shell('dumpsys', 'SurfaceFlinger', '--list'));
  put('sf.txt', shell('dumpsys', 'SurfaceFlinger'));
  put('top.txt', shell('top', '-b', '-n', '1', '-H', '-m', '25'));
  const pid = shell('pidof', id).trim();
  put('stack.txt', shell('su', '0', 'debuggerd', '-b', pid));
  // The Java side of every thread.
  shell('su', '0', 'kill', '-3', pid);
  put('java.txt', shell('su', '0', 'sh', '-c', `'sleep 2; f=$(ls -t /data/anr/* | head -1); cat $f'`));
  put('view.txt', shell('dumpsys', 'activity', 'top'));
  put('gfx.txt', shell('dumpsys', 'gfxinfo', id));
}

const PERMISSIONS = ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'CAMERA', 'POST_NOTIFICATIONS', 'RECORD_AUDIO', 'READ_MEDIA_IMAGES'];
const FLOW = (clear) => `appId: ${id}
---
- launchApp:
    clearState: ${clear}
    clearKeychain: ${clear}
- extendedWaitUntil:
    visible: {id: map-card}
    timeout: 60000
`;
fs.mkdirSync(OUT, { recursive: true });
for (const clear of [true, false]) fs.writeFileSync(path.join(OUT, `start-${clear}.yaml`), FLOW(clear));

/** One start. `ms`: from the launch until the app is seen (adb), or Maestro finds the card (maestro). */
async function start(n, mode) {
  const [who, how] = mode.split('-');
  const dir = path.join(OUT, `slow-${String(n).padStart(3, '0')}-${mode}`);
  tryAdb(['logcat', '-b', 'all', '-c']);
  const seen = [];
  let opened;
  let found;
  let ended = false;
  let kept = 0;
  let child;
  let text = '';
  if (who === 'maestro') {
    child = spawn(MAESTRO, ['--device', SERIAL, 'test', path.join(OUT, `start-${how === 'clear'}.yaml`)], { env, cwd: E2E });
    child.stdout.on('data', (chunk) => {
      text += chunk;
      if (!opened && /Launch app .*COMPLETED/.test(text)) opened = Date.now();
      if (!found && /is visible\.\.\. COMPLETED/.test(text)) found = Date.now();
    });
    child.stderr.on('data', (chunk) => (text += chunk));
    child.on('close', () => (ended = true));
    const end = Date.now() + 60_000;
    while (!opened && !ended && Date.now() < end) await sleep(50);
  } else {
    shell('am', 'force-stop', id);
    if (how === 'clear') {
      shell('pm', 'clear', id);
      for (const name of PERMISSIONS) shell('pm', 'grant', id, `android.permission.${name}`);
    }
    await sleep(500);
    opened = Date.now();
    shell('am', 'start', '-n', `${id}/.MainActivity`);
  }
  if (!opened) return { n, mode, odd: `not opened: ${text.slice(-300)}` };
  while (Date.now() - opened < LIMIT) {
    const passed = Date.now() - opened;
    // A picture disturbs little: twice a second without Maestro, every two seconds beside it.
    const sees = look();
    if (seen.at(-1)?.[1] !== sees) seen.push([passed, sees]);
    if (who === 'adb' && sees === 'app') found = Date.now();
    if (found) break;
    if (who === 'maestro' && ended && sees === 'app') break;
    if (kept < 2 && passed > SLOW * (kept + 1)) {
      kept += 1;
      keep(dir, `at-${Math.round(passed / 1000)}`);
    }
    await sleep(who === 'adb' ? 400 : 1500);
  }
  const ms = found ? found - opened : null;
  if (child) {
    const end = Date.now() + 30_000;
    while (!ended && Date.now() < end) await sleep(100);
    if (!ended) child.kill('SIGKILL');
  }
  const log = tryAdb(['logcat', '-d', '-b', 'main,system,crash', '-v', 'threadtime']);
  const lines = log.split('\n');
  const grab = (re) => lines.find((line) => re.test(line))?.slice(6, 18);
  const skipped = Math.max(0, ...lines.map((line) => Number(line.match(/Skipped (\d+) frames/)?.[1] ?? 0)));
  const marks = {
    start: grab(/ActivityTaskManager: START /),
    main: grab(/ReactNativeJS: Running "main"/),
    hide: grab(/LOGO hide/),
    gone: grab(/LOGO gone/),
    shown: grab(/Displayed /),
    timeout: grab(/transferring splash screen timeout/),
    late: grab(/STARTING|starting window.*timeout/i),
  };
  const slow = !ms || ms > SLOW;
  if (slow || marks.timeout) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'end-logcat.txt'), log);
    fs.writeFileSync(path.join(dir, 'maestro.txt'), text);
  }
  return { n, mode, ms, slow, skipped, seen, marks };
}

const end = Date.now() + Number(o.minutes) * 60_000;
const modes = o.modes.split(',');
tryAdb(['logcat', '-G', '16M']);
const all = [];
for (let n = 1; Date.now() < end; n += 1) {
  const result = await start(n, modes[(n - 1) % modes.length]);
  all.push(result);
  console.log(JSON.stringify(result));
  fs.writeFileSync(path.join(OUT, 'starts.json'), JSON.stringify(all));
}
const table = modes.map((mode) => {
  const of = all.filter((r) => r.mode === mode);
  const ms = of.map((r) => r.ms).filter(Boolean).sort((a, b) => a - b);
  return `| ${mode} | ${of.length} | ${of.filter((r) => r.slow).length} | ${of.filter((r) => r.marks?.timeout).length} | ${ms[ms.length >> 1]} | ${ms.at(-1)} | ${of.filter((r) => r.odd).length} |`;
});
const text = ['| How | Starts | Slow or never | Android gave up | Middle (ms) | Longest (ms) | Odd |', '|---|---|---|---|---|---|---|', ...table].join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
