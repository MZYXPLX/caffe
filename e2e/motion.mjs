// How things move under a finger: `node e2e/motion.mjs [word ...]`, with the emulator up and the app on it
// (`node e2e/run.mjs --apk <apk> --install-only`). Pictures of a screen at rest cannot show that something
// stands still under a finger, jumps when it is touched again or ends in the wrong place. Each movement
// below is played with a finger that keeps its time (device/Finger.java), filmed, and where a finger holds
// still the places are read from the screen. e2e/.out/motion/ has a film and a list of touches and places of
// each. README.md, "How things move", says how to read them.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardLink } from './boards.mjs';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(E2E, '.out', 'motion');
const WINDOWS = process.platform === 'win32';
const HOME = process.env.E2E_ANDROID ?? 'C:\\Android';
const SDK = WINDOWS ? path.join(HOME, 'Sdk') : (process.env.ANDROID_HOME ?? '');
const JAVA = path.join(WINDOWS ? path.join(HOME, 'jdk-17') : (process.env.JAVA_HOME ?? ''), 'bin');
const ADB = path.join(SDK, 'platform-tools', WINDOWS ? 'adb.exe' : 'adb');
const D8 = path.join(SDK, 'build-tools', '35.0.0', 'lib', 'd8.jar');
const SERIAL = 'emulator-5580';
const SCHEME = 'caffe';
const PHONE = '/data/local/tmp';

/** How long a finger holds still where the places are read: one look at the screen takes a second or two. */
const HOLD = 6000;
/** One touch every so many milliseconds, about as often as a phone tells of them. */
const EVERY = 8;

/** [ms, down|move|up, x, y], in points from the middle of the thing. */
const line = (at, ms, [x1, y1], [x2, y2], down = true) => {
  const n = Math.max(1, Math.round(ms / EVERY));
  return Array.from({ length: n + 1 }, (_, i) => [at + (ms * i) / n, down && i === 0 ? 'down' : 'move', x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]);
};
const stroke = (at, ms, from, to) => [...line(at, ms, from, to), [at + ms + EVERY, 'up', ...to]];
const tap = (at, where = [0, 0]) => [[at, 'down', ...where], [at + 60, 'up', ...where]];
/** A finger that goes from stop to stop and holds still at each, and only then lets go. */
const stops = (...points) => {
  const path = line(0, 300, points[0], points[1]);
  let at = 300;
  points.slice(1).forEach((point, i) => {
    if (i) path.push(...line(at, 300, points[i], point, false));
    if (i) at += 300;
    at += HOLD;
  });
  return [...path, [at, 'up', ...points.at(-1)]];
};

const PILE = { board: '7.12 Person page', on: 'pile-Coffee', reads: /^pile-card-photo-/ };
const OPENED = { ...PILE, first: tap(0), then: 'viewer-photo' };
const MAP = { board: '5.1 Explore, every café of the city', on: 'map', fixed: true, reads: /^(map-card|explore-filters)$/ };
const SHEET = { ...MAP, on: 'map-card-cafe', first: tap(0), then: 'cafe-sheet-name', reads: /^cafe-sheet-name$/ };
/** The café's full page over the map; the finger's places count from the middle of the screen. */
const PAGE = { board: '8.6 Full café page', on: 'cafe-page', fixed: true, reads: /^(cafe-sheet-name|map-card-cafe)$/ };
/** The café's surface with a friend at the café, as the motion was drawn: its box, its sheet and its page. */
const BOX = { ...MAP, board: '5.16 Explore, a friend at a café', on: 'map-card-cafe', reads: /^(map-card-cafe|cafe-sheet-name)$/ };
const ON_SHEET = { ...BOX, first: tap(0), then: 'cafe-sheet-name' };
const ON_PAGE = { ...BOX, first: line(0, 60, [0, 0], [0, -90]).concat([[68, 'up', 0, -90]]), then: 'cafe-page' };
const NEAR = { board: '5.18 The list behind the line', on: 'near-list-handle', reads: /^near-list-(handle|title)$/ };
/** The simulated barista takes the last order back: a banner says so. `next`: a page opened after the board. */
const BANNER = {
  board: '10.3 Card, punches to share',
  next: '/preview?part=simulated-barista',
  on: 'Undo the last visit',
  fixed: true,
  reads: /none/,
};
/**
 * `link`: a board opened while the film runs, for what moves by itself as a screen opens. The tap marks the start.
 * `camera`: the app may use it.
 */
const OPENS = { board: '7.3 Settings', on: 'What others see', reads: /none/, finger: tap(0) };
const flick = (at, from, to) => stroke(at, 64, [0, from], [0, to]);
/** `reads`: whose places are read while the finger holds still. `first`, then `then` has to be there. */
const MOVES = {
  'pile held': { ...PILE, finger: stops([40, 0], [0, 0], [-60, 0], [10, 0]), holds: true },
  'pile slow swipe': { ...PILE, finger: stroke(0, 900, [60, 0], [-70, 4]) },
  'pile flick': { ...PILE, finger: stroke(0, 64, [30, 0], [-50, 2]) },
  'pile three quick swipes': { ...PILE, finger: [...stroke(0, 72, [50, 0], [-50, 0]), ...stroke(200, 72, [50, 0], [-50, 0]), ...stroke(400, 72, [50, 0], [-50, 0])] },
  'pile short swipe': { ...PILE, finger: [...line(0, 300, [20, 0], [-16, 0]), [420, 'up', -16, 0]] },
  'pile opens': { ...PILE, finger: tap(0) },
  'opened held': { ...OPENED, finger: stops([60, 0], [20, 0], [-60, 0]), holds: true },
  'opened two quick swipes': { ...OPENED, finger: [...stroke(0, 72, [70, 0], [-70, 0]), ...stroke(200, 72, [70, 0], [-70, 0])] },
  'opened held down': { ...OPENED, reads: /^(pile-card-photo-|viewer-print)/, finger: stops([0, -40], [2, 0], [4, 70]), holds: true },
  'pile rests': { ...PILE, finger: [], shots: 1 },
  'pile moves': { ...PILE, finger: [0, 1, 2, 3, 4, 5].flatMap((i) => stroke(i * 700, 500, [70, 0], [-70, 3])), shots: 5 },
  'opened swiped down': { ...OPENED, finger: stroke(0, 500, [0, -20], [6, 170]) },
  'map slow swipe': { ...MAP, finger: stroke(0, 900, [0, -60], [0, 80]) },
  'map three quick swipes': { ...MAP, finger: [0, 180, 360].flatMap((at) => flick(at, -50, 50)) },
  'map turned back': { ...MAP, finger: [...flick(0, -50, 50), ...flick(160, 50, -50)] },
  'map stretches': { ...MAP, finger: [...line(0, 400, [0, -10], [0, -140]), ...line(900, 200, [0, -140], [0, -70], false), [1110, 'up', 0, -70]] },
  'map stretch caught': { ...MAP, finger: [...stroke(0, 300, [0, -10], [0, -140]), ...line(400, 500, [0, -10], [0, -70]), [1000, 'up', 0, -70]] },
  'card swiped up': { ...MAP, on: 'map-card-cafe', finger: flick(0, 10, -70) },
  'card swiped up slowly': { ...MAP, on: 'map-card-cafe', finger: stroke(0, 700, [0, 10], [0, -60]) },
  'sheet opens': { ...MAP, on: 'map-card-cafe', finger: tap(0) },
  'sheet held': { ...SHEET, finger: stops([0, 0], [0, -60], [0, -160], [0, 50]), holds: true },
  'sheet flicked up': { ...SHEET, finger: flick(0, 0, -80) },
  'sheet flicked down': { ...SHEET, finger: flick(0, 0, 80) },
  'sheet caught': { ...SHEET, finger: [...flick(0, 0, -80), ...line(170, 500, [0, -100], [0, 20]), [900, 'up', 0, 20]] },
  // The café's surface: the box, the sheet and the full page. A finger that comes down on its way stops it.
  'surface opens': { ...BOX, finger: tap(0) },
  // Opened and closed once before: without what a phone does only the first time.
  'surface opens again': { ...BOX, first: [...tap(0), ...tap(1800, [-150, -300])], then: 'map-card-cafe', finger: tap(0) },
  'surface to the page': { ...ON_SHEET, finger: tap(0) },
  'surface back by the arrow': { ...ON_PAGE, then: 'Back', finger: tap(0) },
  // The phone's own way back, twice: from the edge of the screen, to the sheet and then to the box.
  'surface back by the gesture': { ...ON_PAGE, finger: [...stroke(0, 200, [-179, 60], [-20, 60]), ...stroke(2000, 200, [-179, 60], [-20, 60])] },
  'surface closed': { ...ON_SHEET, then: 'Back to the map', finger: tap(0) },
  'surface pulled slowly': { ...BOX, finger: stroke(0, 2400, [0, 0], [0, -330]) },
  'surface flicked': { ...BOX, finger: flick(0, 0, -90) },
  'surface stopped': { ...BOX, finger: [...tap(0), ...line(190, 700, [0, -40], [0, -40]), ...line(890, 500, [0, -40], [0, -90], false), [1400, 'up', 0, -90]] },
  'surface pulled back': { ...ON_PAGE, finger: stroke(0, 1200, [0, -60], [0, 190]) },
  'surface flicked back': { ...ON_PAGE, finger: flick(0, -60, 30) },
  'surface closed by a flick': { ...ON_SHEET, finger: flick(0, 0, 80) },
  ...Object.fromEntries(
    [
      ['no card', '5.15 Explore, a café without a punch card'],
      ['three friends', '5.16 Explore, 3 friends at a café'],
      ['location off', '5.9 Explore, location off'],
      ['largest text', '5.11 Explore, 360 wide, for the largest text'],
    ].flatMap(([one, board]) => {
      const text = one === 'largest text' ? 2 : 1;
      return [
        [`case ${one}, opens`, { ...BOX, board, text, finger: tap(0) }],
        [`case ${one}, to the page`, { ...ON_SHEET, board, text, finger: tap(0) }],
        [`case ${one}, back`, { ...ON_PAGE, board, text, finger: flick(0, -60, 30) }],
      ];
    }),
  ),
  // Its box is the event's: the café itself opens the sheet.
  'case an event, opens': { ...BOX, board: '5.6 Events on, one tonight', on: 'hut-juniper', finger: tap(0) },
  'case an event, to the page': {
    ...BOX,
    board: '5.6 Events on, one tonight',
    on: 'hut-juniper',
    first: tap(0),
    then: 'cafe-sheet-name',
    finger: tap(0),
  },
  // Its sheet was up from the start: nobody opened it from a box.
  'case closing soon, to the page': { ...BOX, board: '8.2 Café sheet, closing soon', on: 'cafe-sheet-name', finger: tap(0) },
  'case closing soon, closed': { ...BOX, board: '8.2 Café sheet, closing soon', on: 'Back to the map', finger: tap(0) },
  'list held': { ...NEAR, finger: stops([0, 0], [0, -60], [0, -200], [0, 50]), holds: true },
  'list flicked up': { ...NEAR, finger: flick(0, 0, -80) },
  'list flicked down': { ...NEAR, finger: flick(0, 0, 80) },
  'list caught': { ...NEAR, finger: [...flick(0, 0, -80), ...line(170, 500, [0, -100], [0, 20]), [900, 'up', 0, 20]] },
  // Until it has left by itself, and the app after it.
  'banner comes and goes': { ...BANNER, finger: tap(0), waits: 10_000 },
  'banner pushed up': { ...BANNER, first: tap(0), then: 'sim-banner', finger: stroke(0, 200, [0, 0], [0, -50]) },
  'banner held': { ...BANNER, first: tap(0), then: 'sim-banner', reads: /^sim-banner$/, finger: stops([0, 0], [0, 12], [0, -10]), holds: true },
  // From a café further up: it comes to stand in another column.
  'filter twice': { ...MAP, on: 'Open now', first: [0, 700, 1400, 2100, 2800, 3500].flatMap((at) => stroke(at, 80, [120, 118], [120, 200])), then: 'Open now', finger: [...tap(0), ...tap(260)] },
  'tabs quickly': { ...MAP, on: 'Explore', finger: [...tap(0, [90, 0]), ...tap(140, [180, 0]), ...tap(280, [-90, 0]), ...tap(420)] },
  'toggle twice': { board: '7.3 Settings', on: 'toggle-show-name', reads: /none/, finger: [...tap(0), ...tap(700), ...tap(820)] },
  'press held': { board: '7.12 Person page', on: 'Message', fixed: true, reads: /none/, finger: [[0, 'down', 0, 0], [400, 'move', 0, 0], [500, 'move', 0, -4], [600, 'move', 0, -14], [900, 'up', 0, -14]] },
  'page tapped twice': { ...OPENS, on: 'People you blocked', finger: [...tap(0), ...tap(150)] },
  'cups land': { ...OPENS, link: '9.4 The card is full, two rewards (9 drinks)' },
  'cup lands': { ...OPENS, link: '9.3 Punch added, one drink' },
  'bubble comes': { ...OPENS, link: '9.6 Friends can see you' },
  // No finger: what changes by itself. The bar runs down, a new code comes, and the host scans it.
  'ticket runs out': { ...OPENS, finger: [], link: '11.1 Your ticket, for a film: a new code, then the host scans it', waits: 30_000 },
  // Two guests come past the camera, and nobody taps between them.
  'scanner two guests': { ...OPENS, finger: [], camera: true, link: '11.5 A good scan, for a film: two guests, one after the other', waits: 20_000 },
  'stepper quickly': { board: '21.3 Plan a hangout, filled in', next: '/hangouts/start?board=filled', on: 'form-people-more', reads: /none/, finger: [0, 130, 260].flatMap((at) => tap(at)) },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const adb = (...rest) =>
  execFileSync(ADB, ['-s', SERIAL, ...rest], { env: { ...process.env, MSYS_NO_PATHCONV: '1' }, maxBuffer: 64 * 1024 * 1024, timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] });
const shell = (command) => adb('shell', command).toString().trim();
/** Milliseconds since the phone started: what its touches are timed by too. */
const uptime = () => Math.round(Number(shell('cat /proc/uptime').split(' ')[0]) * 1000);

/** What is on screen: its id or its words, and its box. */
function read() {
  let xml = '';
  try {
    shell(`uiautomator dump ${PHONE}/ui.xml`);
    xml = shell(`cat ${PHONE}/ui.xml`);
  } catch {
    return [];
  }
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const at = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
    const [x1, y1, x2, y2] = at('bounds').match(/-?\d+/g).map(Number);
    return { id: at('resource-id'), words: at('text') || at('content-desc'), x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: x2 - x1, height: y2 - y1 };
  });
}
/** The longest frames, and what each was busy with: the wait for the main thread, its layout and drawing, the render thread. */
function slowFrames(dump) {
  const rows = dump.split(/\r?\n/).filter((line) => /^[A-Za-z0-9]+,/.test(line));
  const names = rows.find((line) => line.startsWith('Flags,'))?.split(',') ?? [];
  const at = (cells, name) => Number(cells[names.indexOf(name)]);
  const steps = [['wait', 'IntendedVsync', 'HandleInputStart'], ['input', 'HandleInputStart', 'AnimationStart'], ['animations', 'AnimationStart', 'PerformTraversalsStart'], ['layout', 'PerformTraversalsStart', 'DrawStart'], ['draw', 'DrawStart', 'SyncStart'], ['sync', 'SyncStart', 'IssueDrawCommandsStart'], ['render', 'IssueDrawCommandsStart', 'FrameCompleted']];
  const frames = rows.filter((line) => /^\d+,/.test(line)).map((line) => line.split(','));
  const first = Math.min(...frames.map((cells) => at(cells, 'IntendedVsync')));
  return frames
    .map((cells) => ({
      at: Math.round((at(cells, 'IntendedVsync') - first) / 1e6),
      ms: Math.round((at(cells, 'FrameCompleted') - at(cells, 'IntendedVsync')) / 1e6),
      parts: steps.map(([name, from, to]) => `${name} ${Math.round((at(cells, to) - at(cells, from)) / 1e6)}`).join(', '),
    }))
    .sort((a, b) => b.ms - a.ms)
    .map(({ at: when, ms, parts }) => ({ ms, parts: `at ${when}, ${parts}` }));
}

async function find(id, tries = 25) {
  for (let i = 0; i < tries; i += 1) {
    const node = read().find((one) => (one.id === id || one.words === id) && one.width > 0 && one.height > 0);
    if (node) return node;
    await sleep(800);
  }
  throw new Error(`${id} is not on screen`);
}

function makeFinger() {
  const dir = path.join(OUT, 'finger');
  fs.mkdirSync(dir, { recursive: true });
  const java = (name, ...rest) => execFileSync(path.join(JAVA, WINDOWS ? `${name}.exe` : name), rest, { stdio: 'inherit' });
  java('javac', '--release', '11', '-d', dir, path.join(E2E, 'device', 'Finger.java'));
  java('java', '-cp', D8, 'com.android.tools.r8.D8', '--min-api', '28', '--output', path.join(dir, 'finger.jar'), path.join(dir, 'Finger.class'));
  adb('push', path.join(dir, 'finger.jar'), `${PHONE}/finger.jar`);
}

/** Runs a finger's path and answers with what it did, each touch with its time. */
function play(name, finger, centre, dp) {
  const file = path.join(OUT, `${name}.path`);
  fs.writeFileSync(file, finger.map(([ms, kind, x, y]) => `${ms.toFixed(1)} ${kind} ${(centre.x + x * dp).toFixed(1)} ${(centre.y + y * dp).toFixed(1)}`).join('\n'));
  adb('push', file, `${PHONE}/finger.txt`);
  const child = spawn(ADB, ['-s', SERIAL, 'shell', `CLASSPATH=${PHONE}/finger.jar app_process / Finger ${PHONE}/finger.txt`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  child.stdout.on('data', (chunk) => (said += chunk));
  child.stderr.on('data', (chunk) => (said += chunk));
  return new Promise((done) =>
    child.on('close', () => {
      const touches = said.split('\n').map((one) => one.trim().split(' ')).filter((one) => /^\d+$/.test(one[0]) && one.length === 4);
      if (touches.length < finger.length) console.log(`   ${touches.length} of ${finger.length} touches: ${said.slice(-400)}`);
      done(touches.map(([t, kind, x, y]) => ({ t: Number(t), kind, x: Number(x), y: Number(y) })));
    }),
  );
}

async function one(label, move, { width, height, dp, app }) {
  const name = label.replace(/\W+/g, '-');
  shell(`am force-stop ${app}`);
  shell(`settings put system font_scale ${move.text ?? 1}`);
  if (move.camera) shell(`pm grant ${app} android.permission.CAMERA`);
  shell(`am start -W -a android.intent.action.VIEW -d "${SCHEME}:/${boardLink(move.board)}" ${app}`);
  await sleep(6000);
  if (move.next) {
    shell(`am start -W -a android.intent.action.VIEW -d "${SCHEME}:/${move.next}" ${app}`);
    await sleep(5000);
  }
  // The phone lists only what is on screen: further down the page it has to be scrolled to.
  let centre = null;
  for (let i = 0; i < 14 && !centre; i += 1) {
    centre = await find(move.on, i ? 1 : 3).catch(() => null);
    if (!centre) shell(`input swipe 12 ${Math.round(height * 0.75)} 12 ${Math.round(height * 0.4)} 600`);
    await sleep(700);
  }
  if (!centre) throw new Error(`${move.on} is not on screen. There is: ${read().map(({ id, words }) => id || words).filter(Boolean).join(', ')}`);
  // Into the middle of the screen, where there is room for a finger on every side.
  for (let i = 0; i < 6 && !move.fixed; i += 1) {
    centre = await find(move.on);
    const off = centre.y - height * 0.52;
    if (Math.abs(off) < height * 0.12) break;
    const by = Math.sign(off) * Math.min(Math.abs(off), height * 0.4);
    shell(`input swipe 12 ${Math.round(height / 2 + by / 2)} 12 ${Math.round(height / 2 - by / 2)} 900`);
    await sleep(700);
  }
  if (move.first) {
    await play(`${name}-first`, move.first, centre, dp);
    centre = await find(move.then);
    await sleep(700);
  }
  const film = `${PHONE}/film.mp4`;
  const camera = spawn(ADB, ['-s', SERIAL, 'shell', `sleep 4`], { stdio: 'ignore' });
  await sleep(1500);
  const places = [];
  shell(`dumpsys gfxinfo ${app} reset`);
  if (label.startsWith('trace')) shell('atrace --async_start -c -b 60000 gfx view input sched');
  let over = false;
  const touched = play(name, move.finger, centre, dp).then((all) => ((over = true), all));
  if (move.link) shell(`am start -W -a android.intent.action.VIEW -d "${SCHEME}:/${boardLink(move.link)}" ${app}`);
  if (move.shots) for (let i = 0; i < move.shots; i += 1) fs.writeFileSync(path.join(OUT, `${name}-shot-${i}.png`), adb('exec-out', 'screencap', '-p'));
  if (move.holds) {
    while (!over) {
      // What the screen really shows, point for point: a film is squeezed.
      if (places.length % 2 === 0 && places.length < 12) fs.writeFileSync(path.join(OUT, `${name}-${uptime() % 1_000_000}.png`), adb('exec-out', 'screencap', '-p'));
      const from = uptime();
      const seen = read().filter(({ id }) => move.reads.test(id));
      places.push({ from, to: uptime(), seen: seen.map(({ id, x, y, width: w, height: h }) => ({ id, x: x / dp, y: y / dp, width: w / dp, height: h / dp })) });
      await sleep(50);
    }
  }
  const touches = await touched;
  await sleep(move.waits ?? (move.link ? 14000 : 1500));
  if (label.startsWith('trace')) { shell('atrace --async_stop > /data/local/tmp/trace.txt'); adb('pull', '/data/local/tmp/trace.txt', path.join(OUT, `${name}.trace`)); }
  const drawn = shell(`dumpsys gfxinfo ${app}`);
  const frames = ['Total frames rendered', 'Janky frames', '50th percentile', '90th percentile', '95th percentile'].map((key) => `${key.toLowerCase()} ${drawn.match(new RegExp(`${key}: ([^\\n\\r]*)`))?.[1] ?? '?'}`).join(', ');
  const slowest = slowFrames(shell(`dumpsys gfxinfo ${app} framestats`));
  const after = read().filter(({ id }) => move.reads.test(id)).map(({ id, x, y }) => ({ id, x: x / dp, y: y / dp }));
  shell('pkill -INT screenrecord || true');
  if (camera.exitCode === null) await new Promise((done) => camera.on('close', done));
  const start = touches[0]?.t ?? 0;
  const result = {
    label,
    middle: [centre.x / dp, centre.y / dp],
    touches: touches.map(({ t, kind, x, y }) => [t - start, kind, x / dp, y / dp]),
    // A look that began and ended while the finger held still.
    places: places
      .map(({ from, to, seen }) => {
        const before = touches.filter(({ t }) => t <= from).at(-1);
        const next = touches.find(({ t }) => t > from);
        const still = before && before.kind !== 'up' && next && next.t >= to && from - before.t > 150;
        return { ms: from - start, finger: still ? [(before.x - touches[0].x) / dp, (before.y - touches[0].y) / dp] : null, seen };
      })
      .filter(({ finger }) => finger),
    after,
    slowest,
  };
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(result, null, 1));
  console.log(`${label}: ${touches.length} touches in ${(touches.at(-1)?.t ?? 0) - start} ms`);
  console.log(`   ${frames}`);
  for (const { ms, parts } of slowest) console.log(`   ${ms} ms: ${parts}`);
  for (const { ms, finger, seen } of result.places)
    console.log(`   ${ms} ms, finger ${finger.map(Math.round).join(', ')}: ${seen.map(({ id, x, y }) => `${id} ${x.toFixed(1)}, ${y.toFixed(1)}`).join('; ')}`);
  console.log(`   at rest: ${after.map(({ id, x, y }) => `${id} ${x.toFixed(1)}, ${y.toFixed(1)}`).join('; ') || 'gone'}`);
}

/** `--phone 1080x2400x420`: the size and the density of another phone, for edges and what fits. */
for (const round of [1, 2, 3])
  for (const how of (process.argv.find((w) => w.startsWith('variants='))?.slice(9) ?? '0').split(','))
    for (const what of ['surface opens', 'surface opens again', 'surface to the page', 'surface pulled slowly'])
      if (!(how === '3' && what === 'surface to the page')) MOVES[`weigh ${what} v${how} r${round}`] = { ...MOVES[what], text: 1 + Number(how) / 1000 };
for (const what of ['surface opens', 'surface opens again', 'surface to the page', 'surface pulled slowly']) MOVES[`trace ${what}`] = MOVES[what];
process.argv = process.argv.filter((w) => !w.startsWith('variants='));
const phoneAt = process.argv.indexOf('--phone');
const other = phoneAt > 0 ? process.argv[phoneAt + 1].split('x') : null;
const still = process.argv.includes('--still');
const wanted = process.argv.slice(2).filter((word, i) => word !== 'all' && word !== '--still' && (phoneAt < 0 || i + 2 < phoneAt || i + 2 > phoneAt + 1));
const chosen = Object.entries(MOVES).filter(([label]) => !wanted.length || wanted.some((word) => label.includes(word)));
if (!chosen.length) throw new Error(`No movement matches ${wanted.join(', ')}. There are: ${Object.keys(MOVES).join(', ')}`);
fs.mkdirSync(OUT, { recursive: true });
makeFinger();
if (other) {
  shell(`wm size ${other[0]}x${other[1]}`);
  shell(`wm density ${other[2]}`);
}
const [width, height] = shell('wm size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
const dp = Number(shell('wm density').match(/(\d+)\s*$/)[1]) / 160;
const app = shell(`cat ${PHONE}/e2e-app-id`);
// The flows run with the phone's animations off, and with those off the app thinks that somebody asked for
// less motion: it cuts. `--still` plays that.
const scales = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];
const animate = (scale) => scales.forEach((key) => shell(`settings put global ${key} ${scale}`));
animate(still ? 0 : 1);
// A cross under the finger, in the film.
shell('settings put system pointer_location 1');
let failed = 0;
try {
  for (const [label, move] of chosen) {
    try {
      await one(label, move, { width, height, dp, app });
    } catch (error) {
      failed += 1;
      console.log(`${label}: NOT PLAYED ${String(error.message).slice(0, 500)}`);
    }
  }
} finally {
  shell('settings put system pointer_location 0');
  shell('settings put system font_scale 1');
  animate(0);
  if (other) shell('wm size reset; wm density reset');
}
process.exitCode = failed ? 1 : 0;
