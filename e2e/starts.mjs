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
const FLOW = (home) => `appId: ${id}
---
${home ? '- pressKey: Home\n' : ''}- launchApp:
    clearState: true
    clearKeychain: true
- extendedWaitUntil:
    visible: {id: map-card}
    timeout: 25000
`;
fs.mkdirSync(OUT, { recursive: true });
for (const home of [true, false]) fs.writeFileSync(path.join(OUT, `start-${home}.yaml`), FLOW(home));
const between = (a, b) => Math.round(a + Math.random() * (b - a));
const OPEN = `am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n ${id}/.MainActivity`;
const pidOf = () => shell('pidof', id).trim();

/** Waits until the app is seen. Returns what was seen on the way and the time it took, or null. */
async function watch(from, limit) {
  const seen = [];
  while (Date.now() - from < limit) {
    const sees = look();
    if (seen.at(-1)?.[1] !== sees) seen.push([Date.now() - from, sees]);
    if (sees === 'app') return { seen, ms: Date.now() - from };
    await sleep(300);
  }
  return { seen, ms: null };
}
/** Until the app's screen is no longer in front for the phone: its activity is stopped, or gone. */
async function stopped() {
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    const part = shell('dumpsys', 'activity', 'activities')
      .split(/\n(?=\s+\* Hist )/)
      .find((text) => text.trimStart().startsWith('* Hist') && text.split('\n')[0].includes(`${id}/.MainActivity`));
    if (!part || /\bstate=(STOPPED|DESTROYED)\b/.test(part)) return true;
    await sleep(100);
  }
  return false;
}
const clear = () => {
  shell('pm', 'clear', id);
  for (const name of PERMISSIONS) shell('pm', 'grant', id, `android.permission.${name}`);
};
const opened = async () => {
  shell(OPEN);
  return (await watch(Date.now(), 20_000)).ms !== null;
};

const MODES = {
  /** As the flows open it now. */
  'maestro-clear': () => byMaestro(false),
  /** The app goes to the background first. */
  'maestro-home': () => byMaestro(true),
  /** Cleared, and opened just when Android's second is over: the worst case. */
  'adb-clear': async () => {
    const at = Date.now();
    clear();
    await sleep(Math.max(0, between(930, 1010) - (Date.now() - at)));
    shell(OPEN);
    return {};
  },
  'adb-home': async () => {
    shell('input', 'keyevent', 'KEYCODE_HOME');
    const waited = await stopped();
    const at = Date.now();
    clear();
    await sleep(Math.max(0, between(930, 1010) - (Date.now() - at)));
    shell(OPEN);
    return { waited };
  },
  /** Swiped away while it works, and opened again at once: 0 to 600 ms after the finger lets go. */
  'swipe-now': () => swiped(between(0, 600)),
  /** The same, about a second after. */
  'swipe-second': () => swiped(between(600, 1300)),
  /** Its main thread is busy as it is swiped away, for 0.5 to 3 s. */
  'swipe-busy': () => swiped(between(500, 1300), between(500, 3000)),
  /** It hangs, for good. */
  'swipe-hung': () => swiped(between(600, 1300), 60_000),
  /** Left while the logo shows (Expo's issue 55702), and opened again. */
  'leave-home': () => left('KEYCODE_HOME'),
  'leave-recents': () => left('KEYCODE_APP_SWITCH'),
  'leave-sleep': () => left('KEYCODE_SLEEP'),
};

async function byMaestro(home) {
  const child = spawn(MAESTRO, ['--device', SERIAL, 'test', path.join(OUT, `start-${home}.yaml`)], { env, cwd: E2E });
  let text = '';
  child.stdout.on('data', (chunk) => (text += chunk));
  child.stderr.on('data', (chunk) => (text += chunk));
  let ended = false;
  child.on('close', () => (ended = true));
  const end = Date.now() + 60_000;
  while (!ended && Date.now() < end && !/Launch app .*COMPLETED/.test(text)) await sleep(50);
  const from = Date.now();
  while (!ended && Date.now() < end) await sleep(100);
  if (!ended) child.kill('SIGKILL');
  return { found: /is visible\.\.\. COMPLETED/.test(text) ? Date.now() - from : null, text };
}

async function swiped(delay, busy) {
  if (look() !== 'app' && !(await opened())) return { odd: 'was not open' };
  await sleep(1200);
  const pid = pidOf();
  shell('input', 'keyevent', 'KEYCODE_APP_SWITCH');
  await sleep(1300);
  if (busy) shell('su', '0', 'kill', '-STOP', pid);
  if (busy) void sleep(busy + 250).then(() => shell('su', '0', 'kill', '-CONT', pid));
  // On the phone itself, so that nothing but the delay lies between the finger and the tap.
  shell(`input swipe 360 640 360 60 120; sleep ${(delay / 1000).toFixed(3)}; ${OPEN}`);
  return { delay, busy, old: pid, resume: () => busy && shell('su', '0', 'kill', '-CONT', pid) };
}

async function left(key) {
  const warm = Math.random() < 0.5;
  shell('input', 'keyevent', 'KEYCODE_HOME');
  await stopped();
  shell('am', 'force-stop', id);
  if (!warm) clear();
  await sleep(1300);
  const after = between(150, 2600);
  const away = between(300, 4000);
  shell(`${OPEN}; sleep ${(after / 1000).toFixed(3)}; input keyevent ${key}; sleep ${(away / 1000).toFixed(3)}${key === 'KEYCODE_SLEEP' ? '; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard' : ''}; ${OPEN}`);
  return { warm, after, away };
}

/** One start, and whether the app came. */
async function start(n, mode) {
  const dir = path.join(OUT, `slow-${String(n).padStart(3, '0')}-${mode}`);
  tryAdb(['logcat', '-b', 'all', '-c']);
  const did = await MODES[mode]();
  const from = Date.now();
  const { resume, text, ...facts } = did;
  if (did.odd) return { n, mode, ...facts };
  // A hung app is the person's to wait for: 12 s here, then the end of the trial's own hang.
  let { seen, ms } = await watch(from, 12_000);
  if (ms === null) keep(dir, 'at-12');
  let back;
  if (ms === null) {
    resume?.();
    // What a person does: leaves it and taps the icon again.
    shell('input', 'keyevent', 'KEYCODE_HOME');
    await sleep(1500);
    shell(OPEN);
    back = (await watch(Date.now(), 15_000)).ms;
    if (back === null) {
      // And then swipes it away and taps it once more.
      shell('am', 'force-stop', id);
      await sleep(1500);
      shell(OPEN);
      back = `only after closing it: ${(await watch(Date.now(), 15_000)).ms}`;
    }
  }
  resume?.();
  const log = tryAdb(['logcat', '-d', '-b', 'main,system,crash,events', '-v', 'threadtime']);
  const lines = log.split('\n');
  const time = (line) => line && Number(line.slice(6, 8)) * 3600 + Number(line.slice(9, 11)) * 60 + Number(line.slice(12, 18));
  const removed = lines.find((line) => /wm_finish_activity.*commotion.*(remove-task|clear)|wm_task_removed/i.test(line));
  const begun = lines.filter((line) => /ActivityTaskManager: START u0 .*commotion/.test(line)).at(back === undefined ? -1 : 0);
  const crash = tryAdb(['logcat', '-d', '-b', 'crash']);
  const crashed = crash.includes(id) ? (crash.match(/^.*(?:Exception|Error|signal)[^\n]*$/m)?.[0] ?? 'yes').slice(0, 220) : undefined;
  const facts2 = {
    timer: lines.some((line) => /Destroy timeout of remove-task/.test(line)),
    killed: lines.filter((line) => /Killing \d+:app\.the/.test(line)).map((line) => line.match(/\): (.*)/)?.[1]?.replace(/pid \d+/, 'pid')).join('; ').slice(0, 160),
    gap: removed && begun ? Number((time(begun) - time(removed)).toFixed(3)) : undefined,
    gaveup: lines.some((line) => /transferring splash screen timeout/.test(line)) || undefined,
    crashed,
  };
  if (ms === null || crashed) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'end-logcat.txt'), log);
    fs.writeFileSync(path.join(dir, 'crash.txt'), crash);
    if (text) fs.writeFileSync(path.join(dir, 'maestro.txt'), text);
  }
  if (n <= 3) {
    fs.writeFileSync(path.join(OUT, `log-${n}-${mode}.txt`), log);
    fs.writeFileSync(path.join(OUT, `end-${n}-${mode}.png`), execFileSync(ADB, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { env, maxBuffer: 64 << 20 }));
  }
  return { n, mode, ms, back, seen: ms === null || ms > 6000 ? seen : undefined, ...facts, ...facts2 };
}

const end = Date.now() + Number(o.minutes) * 60_000;
const modes = o.modes.split(',');
tryAdb(['logcat', '-G', '16M']);
console.log(`Android ${shell('getprop', 'ro.build.version.release').trim()}`);
await opened();
const all = [];
for (let n = 1; Date.now() < end; n += 1) {
  let result;
  try {
    result = await start(n, modes[(n - 1) % modes.length]);
  } catch (error) {
    result = { n, mode: modes[(n - 1) % modes.length], odd: String(error.message).slice(0, 200) };
  }
  all.push(result);
  console.log(JSON.stringify(result));
  fs.writeFileSync(path.join(OUT, 'starts.json'), JSON.stringify(all));
}
const table = modes.map((mode) => {
  const of = all.filter((r) => r.mode === mode && !r.odd);
  const ms = of.map((r) => r.ms).filter(Boolean).sort((a, b) => a - b);
  return `| ${mode} | ${of.length} | ${of.filter((r) => r.timer).length} | ${of.filter((r) => r.ms === null).length} | ${of.filter((r) => r.crashed).length} | ${ms[ms.length >> 1]} | ${ms.at(-1)} | ${all.filter((r) => r.mode === mode && r.odd).length} |`;
});
const text = ['| How | Starts | Timer ran | App did not come | Crashed | Middle (ms) | Longest (ms) | Odd |', '|---|---|---|---|---|---|---|---|', ...table].join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
