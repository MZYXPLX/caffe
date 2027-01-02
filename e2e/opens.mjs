// Trial only, never merged. node e2e/opens.mjs <tab|link|start|flow> <build> <round> <openings>: how long Explore takes to be there, filmed
// with the phone's own clock, and how long until a finger that taps the café all the time gets its answer.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const [asked, build, round, count] = process.argv.slice(2);
const [said, wide] = asked.split('-');
const second = said === 'second';
// `fresh`: the app starts, and one tap comes about half a second to a second and a half after the map.
const fresh = said === 'fresh';
// `scroll`: the page is opened by a flick and then scrolled.
const scroll = said === 'scroll';
const kind = second || scroll ? 'early' : fresh ? 'start' : said;
const OUT = path.join(E2E, '.out', 'motion', `${build}-${round}`);
const ADB = path.join(process.env.ANDROID_HOME, 'platform-tools', 'adb');
const D8 = path.join(process.env.ANDROID_HOME, 'build-tools', '35.0.0', 'lib', 'd8.jar');
const JAVA = path.join(process.env.JAVA_HOME ?? '', 'bin');
const SERIAL = 'emulator-5580';
const PHONE = '/data/local/tmp';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => execFileSync(ADB, ['-s', SERIAL, ...args], { maxBuffer: 1 << 28 });
const shell = (command) => adb('shell', command).toString().trim();
const app = shell(`cat ${PHONE}/e2e-app-id`);
const view = (url) => `am start -a android.intent.action.VIEW -d '${url}' ${app}`;
const clock = (said) => Number(said.split(/\s/)[0]) * 1000;

function read() {
  let xml = '';
  for (let i = 0; i < 4 && !xml; i += 1)
    try {
      shell(`uiautomator dump ${PHONE}/ui.xml`);
      xml = shell(`cat ${PHONE}/ui.xml`);
    } catch {
      xml = '';
    }
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const at = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
    const [x1, y1, x2, y2] = at('bounds').match(/-?\d+/g).map(Number);
    return { id: at('resource-id'), words: at('text') || at('content-desc'), x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1 };
  });
}
function makeFinger() {
  const dir = path.join(OUT, '..', 'finger');
  if (fs.existsSync(path.join(dir, 'finger.jar'))) return;
  fs.mkdirSync(dir, { recursive: true });
  execFileSync(path.join(JAVA, 'javac'), ['--release', '11', '-d', dir, path.join(E2E, 'device', 'Finger.java')]);
  execFileSync(path.join(JAVA, 'java'), ['-cp', D8, 'com.android.tools.r8.D8', '--min-api', '28', '--output', path.join(dir, 'finger.jar'), path.join(dir, 'Finger.class')]);
  adb('push', path.join(dir, 'finger.jar'), `${PHONE}/finger.jar`);
}
function play(touches) {
  const file = path.join(OUT, 'finger.path');
  fs.writeFileSync(file, touches.map(([ms, what, x, y]) => `${ms.toFixed(1)} ${what} ${x.toFixed(1)} ${y.toFixed(1)}`).join('\n') + '\n');
  adb('push', file, `${PHONE}/finger.txt`);
  const child = spawn(ADB, ['-s', SERIAL, 'shell', `CLASSPATH=${PHONE}/finger.jar app_process / Finger ${PHONE}/finger.txt`]);
  let said = '';
  child.stdout.on('data', (chunk) => (said += chunk));
  return new Promise((done) =>
    child.on('close', () => done(said.split('\n').map((one) => one.trim().split(' ')).filter((one) => /^\d+$/.test(one[0]) && one.length === 4).map(([t, what, x, y]) => [Number(t), what, Number(x), Number(y)]))),
  );
}
const tap = (at, [x, y], down = 60) => [[at, 'down', x, y], [at + down, 'up', x, y]];
/** A finger that keeps tapping. */
const taps = (from, to, where) => {
  const all = [];
  for (let at = from; at < to; at += 90) all.push(...tap(at, where, 30));
  return all;
};

fs.mkdirSync(OUT, { recursive: true });
makeFinger();
const scale = (to) => ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'].forEach((key) => shell(`settings put global ${key} ${to}`));
scale(kind === 'flow' ? 0 : 1);
if (wide === '390') shell('wm size 780x1688; wm density 320');
const [width, height] = shell('wm size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
// The person and the places, once.
shell(`am force-stop ${app}`);
shell(view(`caffe://preview?board=${encodeURIComponent('5.16 Explore, a friend at a café')}`));
await sleep(12_000);
shell(`am force-stop ${app}`);
shell(view('caffe://'));
await sleep(12_000);
const there = read();
fs.writeFileSync(path.join(OUT, 'there.json'), JSON.stringify(there.filter((one) => one.id || one.words)));
fs.writeFileSync(path.join(OUT, 'there.png'), adb('exec-out', 'screencap', '-p'));
const lowest = (all) => all.sort((a, b) => b.y - a.y)[0];
const hut = lowest(there.filter((one) => /^hut-/.test(one.id))) ?? lowest(there.filter((one) => /^row-/.test(one.id)));
const tab = lowest(there.filter((one) => one.words === 'Explore'));
if (!hut || !tab) throw new Error(`hut ${JSON.stringify(hut)} tab ${JSON.stringify(tab)}`);
const cafe = [hut.x, hut.y];
console.log(`${kind} ${build} ${round}: café ${hut.id} at ${cafe}, tab at ${tab.x},${tab.y}`);
let person = null;
if (kind === 'perf') {
  adb('root');
  await sleep(4000);
  adb('wait-for-device');
  console.log(shell('which simpleperf; id; getprop ro.build.version.sdk'));
  shell('setprop security.perf_harden 0; echo 0 > /proc/sys/kernel/kptr_restrict; echo -1 > /proc/sys/kernel/perf_event_paranoid');
}
const card = there.find((one) => one.id === 'map-card-cafe');
const EARLY = ['tap', 'flick', 'twice'];

for (let i = 0; i < 2 * Number(count); i += 1) {
  const tapping = wide !== 'seen' && i % 2 === 1;
  // `second`: most taps come once the map has stood for a second, some taps and the flicks sooner.
  const [what, first] = fresh ? ['tap', 3200 + (i % 6) * 250] : scroll ? ['flick', 4500] : second ? [['tap', 1800], ['flick', 1200], ['tap', 1800], ['tap', 1250], ['tap', 1800], ['flick', 1400]][i % 6] : [EARLY[i % 3], 1100 + (Math.floor(i / 3) % 3) * 150];
  const settled = i % 4 >= 2;
  const name = kind === 'trace' || kind === 'perf' ? `${kind}-${i % 2 ? 'flick' : 'tap'}-${settled ? 'settled' : 'early'}-${i}` : fresh ? `fresh-tap-${i}` : scroll ? `scroll-${i}` : kind === 'early' ? `early-${what}-${i}` : `${kind}-${tapping ? 'answers' : 'seen'}-${i}`;
  try {
    shell(`am force-stop ${app}`);
    await sleep(800);
    if (kind === 'flow') {
      shell(view('caffe://'));
      await sleep(6000);
      shell(view('caffe://preview?part=on-the-phone'));
      await sleep(4000);
      person ??= read().find((one) => one.words === 'Ayesha Rana');
      if (!person) throw new Error('no Ayesha');
    } else if (kind !== 'start') {
      shell(view('caffe://home'));
      await sleep(7000);
    }
    const long = { trace: 0, perf: 0, early: scroll ? 11 : 8, tab: 8, link: 9, start: fresh ? 9 : 16, flow: 12 }[kind];
    const film = `${PHONE}/film.mp4`;
    if (kind === 'trace' || kind === 'perf') {
      await sleep(1500);
      const when = settled ? 4500 : 1200;
      const on = [card.x, card.y];
      const up = Array.from({ length: 9 }, (_, k) => [when + k * 7.5, k ? 'move' : 'down', on[0], on[1] - (k * 180) / 8]);
      const pid = shell(`pidof ${app}`);
      const perf = `${PHONE}/perf.data`;
      const record = kind === 'perf' ? spawn(ADB, ['-s', SERIAL, 'shell', `simpleperf record -p ${pid} -e cpu-clock -f 800 -g --duration ${settled ? 8 : 5} -o ${perf}`]) : null;
      const recorded = record ? new Promise((done) => record.on('close', done)) : null;
      if (record) {
        record.stderr.on('data', (chunk) => process.stdout.write(String(chunk).slice(0, 300)));
        await sleep(1000);
      } else shell(`atrace --async_start -c -b 65536 -a ${app} gfx view input sched wm am dalvik res`);
      const touches = await play([...tap(0, [tab.x, tab.y]), ...(i % 2 ? [...up, [when + 68, 'up', on[0], on[1] - 180]] : tap(when, on))]);
      await sleep(2200);
      if (record) {
        await recorded;
        shell(`simpleperf report-sample -i ${perf} --show-callchain -o ${PHONE}/trace.txt && gzip -f ${PHONE}/trace.txt`);
      } else shell(`atrace --async_stop -o ${PHONE}/trace.txt && gzip -f ${PHONE}/trace.txt`);
      adb('pull', `${PHONE}/trace.txt.gz`, path.join(OUT, `${name}.gz`));
      fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ kind, name, build, touches }));
      fs.writeFileSync(path.join(OUT, `${name}.ps`), shell(`ps -AT -o PID,TID,CMD | grep -i ${app.slice(-15)}; ps -T -p $(pidof ${app}) -o TID,CMD`));
      continue;
    }
    const camera = spawn(ADB, ['-s', SERIAL, 'shell', `screenrecord ${kind === 'early' ? '--bugreport ' : ''}--size ${width / 2}x${height / 2} --bit-rate 6000000 --time-limit ${long} ${film}`]);
    const filmed = new Promise((done) => camera.on('close', done));
    await sleep(1200);
    let from = 0;
    let touches = [];
    if (kind === 'early') {
      const on = [card.x, card.y];
      const up = Array.from({ length: 9 }, (_, k) => [first + k * 7.5, k ? 'move' : 'down', on[0], on[1] - (k * 180) / 8]);
      const then = { tap: tap(first, on), flick: [...up, [first + 68, 'up', on[0], on[1] - 180]], twice: [...tap(first, cafe), ...tap(first + 170, cafe)] }[what];
      const down = Array.from({ length: 41 }, (_, k) => [6800 + k * 15, k ? (k === 40 ? 'up' : 'move') : 'down', on[0], height * 0.72 - k * 9]);
      touches = await play([...tap(0, [tab.x, tab.y]), ...then, ...(scroll ? down : [])]);
      from = touches[1][0];
    } else if (kind === 'tab') {
      touches = await play([...tap(0, [tab.x, tab.y]), ...(tapping ? taps(150, 5000, cafe) : [])]);
      from = touches[1][0];
    } else if (kind === 'link') {
      const finger = tapping ? play(taps(0, 6500, cafe)) : null;
      if (finger) await sleep(900);
      from = clock(shell(`cat /proc/uptime; ${view('caffe://')}`));
      touches = (await finger) ?? [];
    } else if (kind === 'start') {
      from = clock(shell(`cat /proc/uptime; am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${app}/.MainActivity`));
      if (fresh) touches = await play(tap(first, [card.x, card.y]));
      else if (tapping) touches = await play(taps(300, 11_000, cafe));
    } else {
      touches = await play(tap(0, [person.x, person.y]));
      await sleep(300);
      from = clock(shell(`cat /proc/uptime; ${view('caffe://')}`));
    }
    await filmed;
    await sleep(300);
    adb('pull', film, path.join(OUT, `${name}.mp4`));
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ kind, what, first, build, round, tapping, from, cafe, touches }));
  } catch (error) {
    console.log(`${name}: NOT PLAYED ${String(error.message).slice(0, 300)}`);
  }
}
scale(0);
if (wide === '390') shell('wm size reset; wm density reset');
