// How much work the app does, to compare one version with another (e2e/README.md, "Speed"):
//   node e2e/measure.mjs before.apk after.apk [--rounds 2]
// Each APK comes from `node e2e/run.mjs --build <file> --measure`. The emulator gets two processor
// cores and 2 GB. Its times say which of two versions does less, not how fast a phone is: read the
// counts first. It walks the invented world, offline, and prints one table.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(E2E, '.out');
const HOME = process.env.E2E_ANDROID ?? '';
const SDK = process.env.ANDROID_HOME ?? '';
const ADB = path.join(SDK, 'platform-tools', 'adb');
const SERIAL = 'emulator-5580';
const APP = 'app.thecommotion.staging';

const { values: options, positionals: apks } = parseArgs({
  allowPositionals: true,
  options: {
    rounds: { type: 'string', default: '2' },
    cores: { type: 'string', default: '2' },
    memory: { type: 'string', default: '2048' },
    /** How often to go round the five tabs for the memory. */
    trips: { type: 'string', default: '20' },
    /** Only these parts of the walk, for example: "map,memory". */
    only: { type: 'string', default: '' },
  },
});
if (!HOME || !SDK || !apks.length) {
  console.error('Set E2E_ANDROID and ANDROID_HOME, and name one APK or more.');
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });

const env = { ...process.env, ANDROID_AVD_HOME: path.join(HOME, 'avd'), MAESTRO_CLI_NO_ANALYTICS: '1' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (file, args, more = {}) =>
  execFileSync(file, args, { env, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...more });
const adb = (...args) => run(ADB, ['-s', SERIAL, ...args], { timeout: 180_000 });
const shell = (command) => adb('shell', command);
const quiet = (command) => {
  try {
    return shell(command);
  } catch {
    return '';
  }
};
const median = (list) => {
  const sorted = list.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : NaN;
};

async function boot() {
  const log = fs.openSync(path.join(OUT, 'emulator.log'), 'w');
  spawn(
    path.join(SDK, 'emulator', 'emulator'),
    ['-avd', 'commotion', '-port', '5580', '-cores', options.cores, '-memory', options.memory,
      '-no-window', '-no-audio', '-no-boot-anim', '-gpu', 'swiftshader_indirect',
      '-no-snapshot-load', '-no-snapshot-save'],
    { env, detached: true, stdio: ['ignore', log, log] },
  ).unref();
  for (let i = 0; i < 180; i += 1) {
    await sleep(2000);
    if (quiet('getprop sys.boot_completed').trim() === '1') break;
    if (i === 179) throw new Error('The emulator did not boot.');
  }
  adb('root');
  await sleep(3000);
  adb('wait-for-device');
  shell('cmd connectivity airplane-mode enable');
  for (const name of ['window_animation_scale', 'transition_animation_scale'])
    shell(`settings put global ${name} 0`);
  // The phone's own work after a start would count as noise.
  for (let i = 0; i < 40; i += 1) {
    await sleep(5000);
    if (Number(quiet('cat /proc/loadavg').split(' ')[0] || 99) < 1) break;
  }
}

const pid = () => quiet(`pidof ${APP}`).trim().split(' ')[0];

/** Processor time each part of the app has used so far, in ms. */
function cpu() {
  const id = pid();
  const parts = { screen: 0, drawing: 0, javascript: 0, other: 0 };
  if (!id) return parts;
  const lines = quiet(
    `for t in /proc/${id}/task/*; do echo "$(basename $t)|$(cat $t/comm 2>/dev/null)|$(cat $t/schedstat 2>/dev/null)"; done`,
  );
  for (const line of lines.split('\n')) {
    const [task, name, stat] = line.trim().split('|');
    const ms = Number(stat?.split(' ')[0]) / 1e6;
    if (!Number.isFinite(ms)) continue;
    const part = task === id ? 'screen'
      : /RenderThread|hwuiTask|skia|Skia/.test(name) ? 'drawing'
        : /^mqt_|js/i.test(name) ? 'javascript'
          : 'other';
    parts[part] += ms;
  }
  return parts;
}

/** What measure.js has counted so far. */
function counted() {
  const text = quiet("logcat -d -v raw -s ReactNativeJS:I | grep '^MEASURE '");
  const lines = text.split('\n').map((line) => line.match(/^MEASURE (\w+) (.*)$/)).filter(Boolean);
  // Only what the app has said since its last start.
  const from = lines.findLastIndex(([, kind]) => kind === 'bundle');
  const now = { total: { commits: 0, rendered: 0, mounted: 0, own: 0 }, made: 0, ran: 0, names: {}, timers: {}, commits: [], slow: {}, at: 0 };
  for (const [, kind, json] of lines.slice(Math.max(0, from))) {
    let value;
    try {
      value = JSON.parse(json);
    } catch {
      continue;
    }
    if (kind === 'bundle') now.at = value.at;
    if (kind === 'commit') now.commits.push(value);
    if (kind === 'slow') now.slow = value;
    if (kind === 'total') Object.assign(now, value);
    if (kind === 'names' || kind === 'timers') {
      for (const pair of value) {
        const cut = pair.lastIndexOf('=');
        now[kind][pair.slice(0, cut)] = Number(pair.slice(cut + 1));
      }
    }
  }
  return now;
}

/** Android's own count of the frames drawn since the last reset. */
function frames() {
  const text = quiet(`dumpsys gfxinfo ${APP}`);
  const number = (pattern) => Number(text.match(pattern)?.[1]);
  return {
    drawn: number(/Total frames rendered: (\d+)/),
    // Not "Janky frames": Android holds those to a deadline that it moves as frames pile up, so an
    // app that draws too much looks better by it than one that draws little.
    missed: number(/Number Missed Vsync: (\d+)/),
    half: number(/50th percentile: (\d+)ms/),
    slowest: number(/95th percentile: (\d+)ms/),
  };
}

function memory() {
  const text = quiet(`dumpsys meminfo ${APP}`);
  const mb = (pattern) => Math.round(Number(text.match(pattern)?.[1]) / 1024);
  return {
    all: mb(/TOTAL PSS:\s+(\d+)/),
    native: mb(/Native Heap:\s+(\d+)/),
    graphics: mb(/Graphics:\s+(\d+)/),
    java: mb(/Java Heap:\s+(\d+)/),
    views: Number(text.match(/\bViews:\s+(\d+)/)?.[1]),
  };
}

const less = (after, before) => {
  const out = {};
  for (const [key, n] of Object.entries(after)) {
    const by = n - (before[key] ?? 0);
    if (by > 0) out[key] = by;
  }
  return out;
};
const top = (map, n) =>
  Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([key, k]) => `${key} ${k}`).join(', ');

/** Does something, waits, and returns what it cost. `times` divides it into one of several. */
async function step(name, action, { wait = 2500, times = 1 } = {}) {
  await sleep(1200);
  quiet(`dumpsys gfxinfo ${APP} reset`);
  const words = counted();
  const work = cpu();
  await action();
  await sleep(wait);
  const spent = less(cpu(), work);
  const drawn = frames();
  await sleep(1100);
  const now = counted();
  const each = (n) => (n ?? 0) / times;
  const result = {
    name,
    screen: each(spent.screen),
    drawing: each(spent.drawing),
    javascript: each(spent.javascript),
    other: each(spent.other),
    commits: each(now.total.commits - words.total.commits),
    rendered: each(now.total.rendered - words.total.rendered),
    mounted: each(now.total.mounted - words.total.mounted),
    modules: each(now.ran - words.ran),
    frames: each(drawn.drawn),
    missed: each(drawn.missed),
    slowest: drawn.slowest,
    names: less(now.names, words.names),
    timers: less(now.timers, words.timers),
  };
  console.log(
    `  ${name}: screen ${Math.round(result.screen)} drawing ${Math.round(result.drawing)} js ${Math.round(result.javascript)} other ${Math.round(result.other)} ms;` +
      ` ${result.commits} commits, ${result.rendered} rendered, ${result.mounted} views made; ${result.frames} frames, ${result.missed} missed`,
  );
  if (result.rendered > 5) console.log(`      ${top(result.names, 16)}`);
  if (Object.keys(result.timers).length) console.log(`      timers: ${top(result.timers, 6)}`);
  return result;
}

/** The middle of the first thing on screen whose id, words or spoken label match. */
async function find(pattern, tries = 8) {
  for (let i = 0; i < tries; i += 1) {
    quiet('uiautomator dump /data/local/tmp/ui.xml');
    const xml = quiet('cat /data/local/tmp/ui.xml');
    for (const [node] of xml.matchAll(/<node [^>]*>/g)) {
      const at = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
      if (![at('resource-id'), at('text'), at('content-desc')].some((word) => pattern.test(word))) continue;
      const [x1, y1, x2, y2] = at('bounds').match(/\d+/g).map(Number);
      if (x2 > x1 && y2 > y1) return { x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
    }
    await sleep(1500);
  }
  const seen = quiet('cat /data/local/tmp/ui.xml');
  const words = [...seen.matchAll(/(?:resource-id|text|content-desc)="([^"]+)"/g)].map((m) => m[1]);
  throw new Error(`${pattern} is not on screen. There is: ${[...new Set(words)].slice(0, 60).join(' | ')}`);
}
/** The cafés a finger can reach on the map, nearest first. */
async function cafesOnMap() {
  quiet('uiautomator dump /data/local/tmp/ui.xml');
  const xml = quiet('cat /data/local/tmp/ui.xml');
  return [...new Set([...xml.matchAll(/resource-id="hut-([^"]+)"/g)].map((m) => m[1]))].join(', ');
}
const tap = ({ x, y }) => shell(`input tap ${x} ${y}`);
const open = (link) => shell(`am start -a android.intent.action.VIEW -d '${link}' ${APP} > /dev/null`);

function maestro(file) {
  run(path.join(HOME, 'maestro', 'bin', 'maestro'), ['--device', SERIAL, 'test', path.join(E2E, file)], {
    timeout: 600_000,
    cwd: E2E,
  });
}

async function start() {
  quiet(`am force-stop ${APP}`);
  await sleep(2500);
  quiet('logcat -c');
  const began = Number(shell('date +%s%3N'));
  const said = shell(`am start -W -n ${APP}/.MainActivity`);
  await sleep(7000);
  const now = counted();
  const work = cpu();
  // The first commit that puts a whole screen up, and the last one of the opening.
  const first = now.commits.find((commit) => commit.mounted >= 15) ?? now.commits.at(-1);
  return {
    window: Number(said.match(/TotalTime: (\d+)/)?.[1]),
    script: now.at - began,
    first: now.at - began + (first?.after ?? NaN),
    modulesFirst: first?.modules ?? NaN,
    modules: now.ran,
    made: now.made,
    rendered: now.total.rendered,
    commits: now.commits,
    javascript: work.javascript,
    all: work.screen + work.drawing + work.javascript + work.other,
    slow: now.slow,
    memory: memory().all,
  };
}

async function visit(apk) {
  const results = {};
  const steps = [];
  const keep = async (...args) => steps.push(await step(...args));
  /** One part of the walk: when it cannot be done, the rest still is. */
  const part = async (name, work) => {
    if (name && options.only && !options.only.split(',').some((word) => name.includes(word))) return;
    try {
      await work();
    } catch (error) {
      console.log(`  NOT MEASURED ${name}: ${String(error.message).slice(0, 900)}`);
    }
  };

  quiet(`pm uninstall ${APP}`);
  adb('install', apk);
  quiet(`pm grant ${APP} android.permission.ACCESS_FINE_LOCATION`);
  quiet(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
  shell('logcat -G 16M');
  await start();
  const starts = [];
  for (let i = 0; i < 5; i += 1) starts.push(await start());
  results.start = Object.fromEntries(
    ['window', 'script', 'first', 'modulesFirst', 'modules', 'made', 'rendered', 'javascript', 'all', 'memory'].map(
      (key) => [key, median(starts.map((one) => one[key]))],
    ),
  );
  console.log('  start', JSON.stringify(results.start));
  if (!pid()) throw new Error(`${apk} closes as it opens: ${quiet('logcat -d -s AndroidRuntime:E ReactNativeJS:E | tail -20')}`);
  console.log('      commits', JSON.stringify(starts[2].commits.slice(0, 14)));
  console.log('      slow modules', JSON.stringify(starts[2].slow));

  let tabs;
  await part('', async () => {
    tabs = {};
    for (const name of ['Home', 'Explore', 'Communities', 'Hangouts'])
      tabs[name] = await find(new RegExp(`^${name}(,.*)?$`));
  });
  // The app opens on Explore. Until 29 Dec 2026 it opened on Home, where this tap does nothing.
  await part('Home at rest', async () => {
    tap(tabs.Home);
    await keep('Home, 10 s at rest', async () => {}, { wait: 10_000 });
  });
  await part('the map', async () => {
    await keep('Open the map', async () => tap(tabs.Explore), { wait: 5000 });
    await keep('Map, 10 s at rest', async () => {}, { wait: 10_000 });
    const swipe = 'input swipe 360 420 360 700 200';
    await keep('Map, one swipe', async () => shell(swipe));
    await keep('Map, each of 10 swipes', async () => {
      for (let i = 0; i < 5; i += 1) shell(`${swipe}; sleep 0.9`);
      for (let i = 0; i < 5; i += 1) shell('input swipe 360 700 360 420 200; sleep 0.9');
    }, { times: 10 });
    await keep('Map, each of 8 quick swipes', async () => {
      shell(Array(8).fill('input swipe 360 420 360 700 60').join('; '));
    }, { times: 8 });
    console.log(`      on screen: ${await cafesOnMap()}`);
    await keep('Map, 8 quick swipes back', async () => {
      shell(Array(8).fill('input swipe 360 700 360 420 60').join('; '));
    }, { times: 8 });
    console.log(`      on screen: ${await cafesOnMap()}`);
    const card = await find(/^map-card-cafe$|^map-card$/);
    await keep('Open the café sheet', async () => tap(card));
    await keep('Close the café sheet', async () => shell('input keyevent BACK'));
  });
  await part('lists', async () => {
    const fling = async () => {
      for (let i = 0; i < 4; i += 1) shell('input swipe 360 1000 360 300 120; sleep 0.8');
      for (let i = 0; i < 2; i += 1) shell('input swipe 360 300 360 1000 120; sleep 0.8');
    };
    for (const [name, link] of [
      ['Café list', 'caffe://explore/list'],
      ['Notifications', 'caffe://notifications'],
      ['Chats', 'caffe://chats'],
      ['One chat', 'caffe://chats/chat-omar'],
      ['Café page', 'caffe://explore/cafe/grove-coffee'],
    ]) {
      await keep(`${name}, open`, async () => open(link), { wait: 3500 });
      await keep(`${name}, each of 6 flings`, fling, { times: 6 });
    }
    await keep('One chat behind it, 10 s at rest', async () => {}, { wait: 10_000 });
  });
  await part('memory', async () => {
    await start();
    results.memory = [memory()];
    for (let trip = 1; trip <= Number(options.trips); trip += 1) {
      for (const name of ['Explore', 'Communities', 'Hangouts', 'Home']) {
        tap(tabs[name]);
        await sleep(900);
        if (name === 'Explore') shell('input swipe 360 420 360 700 200');
      }
      if (trip % 10 === 0) {
        await sleep(3000);
        results.memory.push(memory());
      }
    }
    console.log('  memory', JSON.stringify(results.memory));
    await keep('All tabs opened, Home 10 s at rest', async () => {}, { wait: 10_000 });
    await keep('All tabs opened, Home to the map', async () => tap(tabs.Explore));
    await keep('All tabs opened, map to Home', async () => tap(tabs.Home));
    shell('input keyevent HOME');
    await sleep(4000);
    await keep('App in the background, 20 s', async () => {}, { wait: 20_000 });
  });
  await part('the pass', async () => {
    maestro('device/measure-pass.yaml');
    await keep('Pass, 30 s', async () => {}, { wait: 30_000 });
  });
  await part('the counter', async () => {
    maestro('device/measure-counter.yaml');
    await keep('Counter, 10 s at rest', async () => {}, { wait: 10_000 });
    const scan = await find(/^scanner-simulate$/);
    await keep('Counter, open the simulated scan', async () => tap(scan));
    const person = await find(/^Ayesha/);
    await keep('Counter, code read to result', async () => tap(person));
    const more = await find(/^drinks-more$/);
    await keep('Counter, one more drink', async () => tap(more));
    const add = await find(/^scan-add$/);
    await keep('Counter, confirm to done', async () => tap(add));
  });
  results.steps = steps;
  return results;
}

await boot();
const all = apks.map((apk) => ({ name: path.basename(apk, '.apk'), rounds: [] }));
for (let round = 0; round < Number(options.rounds); round += 1) {
  // The other way round each time, so neither version always comes first.
  const order = round % 2 ? [...all.keys()].reverse() : [...all.keys()];
  for (const k of order) {
    console.log(`\n== ${all[k].name}, round ${round + 1}`);
    all[k].rounds.push(await visit(apks[k]));
  }
}
quiet('reboot -p');
fs.writeFileSync(path.join(OUT, 'measure.json'), JSON.stringify(all));

const show = (n) => (Number.isFinite(n) ? (Math.abs(n) >= 20 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)) : '-');
const table = [];
const row = (label, read) =>
  table.push(`| ${label} | ${all.map((one) => show(median(one.rounds.map(read)))).join(' | ')} |`);
table.push(`| | ${all.map((one) => one.name).join(' | ')} |`, `|---|${all.map(() => '---:').join('|')}|`);
row('Start: modules in the app', (r) => r.start.made);
row('Start: modules run before the first screen', (r) => r.start.modulesFirst);
row('Start: tap to the JavaScript, ms', (r) => r.start.script);
row('Start: tap to the first screen, ms', (r) => r.start.first);
row('Start: JavaScript, ms of processor', (r) => r.start.javascript);
row('Start: whole app, ms of processor', (r) => r.start.all);
row('Start: components rendered', (r) => r.start.rendered);
row('Start: memory, MB', (r) => r.start.memory);
const lastOf = (r) => r.memory?.at(-1) ?? {};
row('After the tabs many times: memory, MB', (r) => lastOf(r).all);
row('After the tabs many times: graphics, MB', (r) => lastOf(r).graphics);
row('After the tabs many times: native views', (r) => lastOf(r).views);
const every = [...new Set(all.flatMap((one) => one.rounds.flatMap((r) => r.steps.map((s) => s.name))))];
for (const name of every) {
  const of = (r) => r.steps.find((s) => s.name === name) ?? {};
  row(`${name}: components`, (r) => of(r).rendered);
  row(`${name}: screen thread, ms`, (r) => of(r).screen);
  row(`${name}: JavaScript, ms`, (r) => of(r).javascript);
  row(`${name}: drawing, ms`, (r) => of(r).drawing);
  row(`${name}: other threads, ms`, (r) => of(r).other);
}
console.log(`\n${table.join('\n')}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table.join('\n')}\n`);
process.exit(0);
