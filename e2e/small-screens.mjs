// Small screens and large text: `node e2e/small-screens.mjs [--font 2] [--size 390x844/360x780]
// [--one] [board ...]`, with the
// emulator already up (`node e2e/run.mjs 01 --keep`). Opens every board of the preview page at 360
// wide, scrolls it to its end and lists what looks wrong. It only points at places: look at the
// pictures in e2e/.out/small/<font>/ before calling something broken. README.md has more.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardFile, boardLink, boards } from './boards.mjs';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const ADB =
  process.platform === 'win32'
    ? path.join(process.env.E2E_ANDROID ?? 'C:\\Android', 'Sdk', 'platform-tools', 'adb.exe')
    : path.join(process.env.ANDROID_HOME ?? '', 'platform-tools', 'adb');
const SERIAL = 'emulator-5580';
const SCHEME = 'caffe';
const WIDTH_DP = 360;
/** Boards that are drawn with the camera on: it is allowed for them, and for no other. */
const WITH_CAMERA = /^(16\.1 |11\.5 A good scan|11\.(4|6|11|12) The scanner(?!, a phone without))/;
/** Pages of one screen. A long list (all of Lahore) says nothing new after these. */
const MAX_PAGES = 7;

const args = process.argv.slice(2);
const fontAt = args.indexOf('--font');
const font = fontAt < 0 ? 2 : Number(args[fontAt + 1]);
const sizeAt = args.indexOf('--size');
/** Another phone, in dp, and after a slash one for large text. Left out: this one, 360 wide. */
const sizes = sizeAt < 0 ? [`${WIDTH_DP}`] : args[sizeAt + 1].split('/');
const [wide, high] = sizes.at(font > 1 ? -1 : 0).split('x').map(Number);
const wanted = args.filter(
  (arg, i) => !arg.startsWith('--') && ![fontAt, sizeAt].some((at) => at >= 0 && i === at + 1),
);
/** Only the first board of each number: most of the others differ by a line. */
const one = args.includes('--one');
const OUT = path.join(E2E, '.out', 'small', String(font));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const adb = (...rest) =>
  execFileSync(ADB, ['-s', SERIAL, ...rest], {
    env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const shell = (command) => adb('shell', command).toString().trim();
/** The app's id, which run.mjs left on the phone when it put the app there. */
const PACKAGE = shell('cat /data/local/tmp/e2e-app-id');

/** What is on screen, as a flat list of nodes that know their parent. Null while it still moves. */
function read() {
  let xml = '';
  for (let attempt = 0; attempt < 2 && !xml.includes('<hierarchy'); attempt += 1) {
    try {
      xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty').toString('utf8');
    } catch {
      xml = '';
    }
  }
  if (!xml.includes('<hierarchy')) return null;
  const nodes = [];
  const open = [];
  for (const [tag, close] of xml.matchAll(/<(\/?)node\b(?:[^>"]|"[^"]*")*>/g)) {
    if (close) {
      open.pop();
      continue;
    }
    const at = (name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
    const [x1, y1, x2, y2] = at('bounds').match(/-?\d+/g).map(Number);
    const node = {
      parent: open.at(-1) ?? null,
      text: at('text'),
      name: at('text') || at('content-desc') || at('resource-id'),
      kind: at('class').split('.').pop(),
      clickable: at('clickable') === 'true',
      scrollable: at('scrollable') === 'true',
      package: at('package'),
      x1, y1, x2, y2,
    };
    nodes.push(node);
    if (!tag.endsWith('/>')) open.push(node);
  }
  return nodes.filter((node) => node.package === PACKAGE);
}

const above = (node) => (node.parent ? [node.parent, ...above(node.parent)] : []);

/** What looks wrong on one page of a screen. `last`: nothing more scrolls in. */
function check(nodes, { dp, width, height, staff, last }) {
  const found = [];
  const say = (what, node, more = '') =>
    found.push(`${what}: "${node.name.slice(0, 60)}"${more ? ` ${more}` : ''}`);
  const size = (node) => `${Math.round((node.x2 - node.x1) / dp)}x${Math.round((node.y2 - node.y1) / dp)}`;
  const texts = nodes.filter((node) => node.text && node.x2 > node.x1 && node.y2 > node.y1);

  for (const node of texts) {
    const sideways = above(node).some((up) => up.kind === 'HorizontalScrollView');
    // A line as wide as the screen has its margin inside.
    const whole = node.x1 <= 0 && node.x2 >= width;
    if (!sideways && !whole && (node.x1 <= 2 * dp || node.x2 >= width - 2 * dp)) say('at the side edge', node, size(node));
    const scroller = above(node).find((up) => up.scrollable || up.kind === 'ScrollView');
    const clipped =
      (node.y2 - node.y1) / dp < 13 || (node.y2 >= height - dp && !(scroller && !last));
    const passing = scroller && (node.y1 <= scroller.y1 || (!last && node.y2 >= scroller.y2));
    if (clipped && !passing) say('cut off', node, size(node));
    const longest = Math.max(...node.text.split(/[\s-]+/).map((word) => word.length));
    const lines = (node.y2 - node.y1) / dp / (18 * font);
    if (lines >= 1.8 && longest * 6 * font > (node.x2 - node.x1) / dp) say('squeezed', node, size(node));
  }

  for (let i = 0; i < texts.length; i += 1) {
    for (let j = i + 1; j < texts.length; j += 1) {
      const [a, b] = [texts[i], texts[j]];
      const wide = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
      const tall = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      if (wide > 3 * dp && tall > 7 * dp && !above(b).includes(a) && !above(a).includes(b)) {
        say('overlaps', a, `with "${b.name.slice(0, 40)}"`);
      }
    }
  }

  // Extra touch room (hitSlop) is not in the tree: look a small target up in the code.
  const least = staff ? 56 : 48;
  for (const node of nodes) {
    if (!node.clickable) continue;
    const scroller = above(node).find((up) => up.scrollable || up.kind === 'ScrollView');
    if (scroller && (node.y1 <= scroller.y1 || node.y2 >= scroller.y2)) continue;
    const [w, h] = [(node.x2 - node.x1) / dp, (node.y2 - node.y1) / dp];
    if (w > 0 && h > 0 && (w < least - 0.6 || h < least - 0.6)) say(`tap target under ${least}`, node, size(node));
  }
  return [...new Set(found)];
}

/** Turns on what a production build shows. The phone keeps it for every board after. */
async function firstVersion(width, height) {
  shell(`am force-stop ${PACKAGE}`);
  shell(`am start -W -a android.intent.action.VIEW -d "${SCHEME}://preview" ${PACKAGE}`);
  let there = false;
  for (let look = 0; look < 30; look += 1) {
    await sleep(1000);
    const nodes = read() ?? [];
    const chip = nodes.find((node) => node.clickable && node.name === 'First version');
    if (chip) {
      shell(`input tap ${(chip.x1 + chip.x2) >> 1} ${(chip.y1 + chip.y2) >> 1}`);
      await sleep(1500);
      return;
    }
    there ||= nodes.some((node) => node.text === 'Preview');
    if (there) {
      shell(`input swipe ${width / 2} ${height * 0.7} ${width / 2} ${height * 0.35} 400`);
    }
  }
  throw new Error('The preview page has no "First version" chip.');
}

async function main() {
  const before = {
    font: shell('settings get system font_scale'),
    density: shell('wm density'),
    size: shell('wm size'),
  };
  fs.mkdirSync(OUT, { recursive: true });
  const report = {};
  try {
    if (high) shell(`wm size ${wide * 2}x${high * 2}`);
    const [width, height] = shell('wm size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
    shell(`wm density ${Math.round((width / wide) * 160)}`);
    shell(`settings put system font_scale ${font}`);
    const dp = width / wide;
    await firstVersion(width, height);
    const list = boards(wanted, one);
    const startedAt = Date.now();
    let afresh = true;
    let cameraOn = false;
    let before = null;
    for (const [index, label] of list.entries()) {
      const file = boardFile(label);
      const link = boardLink(label);
      // A link opens a new preview page over the last board. Now and then the app starts afresh, so
      // the pages under it do not pile up.
      const camera = WITH_CAMERA.test(label);
      const cold = afresh || camera !== cameraOn || index % 12 === 0;
      afresh = false;
      if (cold) shell(`am force-stop ${PACKAGE}`);
      if (camera !== cameraOn) {
        shell(`pm ${camera ? 'grant' : 'revoke'} ${PACKAGE} android.permission.CAMERA`);
        cameraOn = camera;
      }
      shell(`am start -W -a android.intent.action.VIEW -d "${SCHEME}:/${link}" ${PACKAGE}`);
      await sleep(cold ? 3000 : 1500);
      // What shows while it loads is gone before the first look at the words.
      if (/loading|in grey/i.test(label)) {
        for (const nth of [1, 2, 3, 4, 5]) {
          fs.writeFileSync(path.join(OUT, `${file}~first${nth}.png`), adb('exec-out', 'screencap', '-p'));
          await sleep(500);
        }
      }
      // The board has opened once the preview page is gone and two looks agree. A page with next to
      // no words is still loading: it gets longer.
      let nodes = null;
      let mark = '';
      let opened = false;
      let missing = false;
      const started = Date.now();
      while (Date.now() - started < 40_000) {
        nodes = read();
        const next = JSON.stringify(nodes?.map((n) => [n.name, n.x1, n.y1, n.x2, n.y2]) ?? null);
        const words = nodes?.filter((n) => n.text).length ?? 0;
        const there = words > 0 && !nodes.some((n) => /^There is no board/.test(n.text) || (n.name === 'Preview' && n.y1 < height / 6));
        // Some boards are only there in one of the two versions.
        missing = nodes?.some((n) => /^There is no board/.test(n.text)) ?? false;
        if (missing) break;
        opened ||= there;
        if (there && next === mark && (words > 6 || Date.now() - started > 9000)) break;
        // Something on it never rests, such as the pass timer: only its picture can be looked at.
        if (nodes === null && Date.now() - started > 15_000) break;
        if (nodes?.some((n) => / did not open: /.test(n.text))) break;
        mark = next;
        await sleep(300);
      }
      if (missing) {
        afresh = true;
        console.log(`${index + 1}/${list.length} ${label}: not a board of this version`);
        continue;
      }
      // The preview page is still in front: a picture of it says nothing about the board.
      if (!opened && nodes?.some((n) => n.name === 'Preview')) {
        const why = nodes.find((n) => / did not open: /.test(n.text))?.text ?? 'did not open';
        console.log(`${index + 1}/${list.length} ${label}: NOT OPENED\n   ${why}`);
        report[label] = [why];
        fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
        afresh = true;
        continue;
      }
      const flags = new Set();
      // The link may have opened nothing over the page before it: the next board starts cold.
      const looks = (page) => JSON.stringify(page?.map((n) => [n.name, n.x1, n.y1]) ?? null);
      if (!cold && nodes && looks(nodes) === before) {
        flags.add('the same as the board before it: did it open?');
        afresh = true;
      }
      const staff = Boolean(nodes?.some((n) => n.text === 'Staff mode'));
      let pages = 0;
      for (; pages < MAX_PAGES; pages += 1) {
        fs.writeFileSync(path.join(OUT, `${file}~${pages}.png`), adb('exec-out', 'screencap', '-p'));
        const seen = nodes;
        // A tall pinned button or a sheet may lie under the first swipe: the second starts higher.
        for (const from of [0.64, 0.46]) {
          shell(`input swipe ${width / 2} ${Math.round(height * from)} ${width / 2} ${Math.round(height * (from - 0.44))} 300`);
          await sleep(400);
          nodes = read();
          if (looks(nodes) !== looks(seen)) break;
        }
        const last = looks(nodes) === looks(seen);
        for (const flag of check(seen ?? [], { dp, width, height, staff, last })) flags.add(flag);
        if (last) break;
      }
      before = looks(nodes);
      if (!nodes) flags.add('could not be read');
      report[label] = [...flags];
      const at = Math.round((Date.now() - startedAt) / 1000);
      console.log(`${index + 1}/${list.length} ${label} (${pages + 1}, ${at} s)${flags.size ? `\n   ${[...flags].join('\n   ')}` : ''}`);
      fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
    }
  } finally {
    shell(`settings put system font_scale ${/^[\d.]+$/.test(before.font) ? before.font : '1.0'}`);
    const size = before.size.match(/Override size: (\S+)/)?.[1];
    if (high) shell(size ? `wm size ${size}` : 'wm size reset');
    const density = before.density.match(/Override density: (\d+)/)?.[1];
    shell(density ? `wm density ${density}` : 'wm density reset');
  }
}

await main();
