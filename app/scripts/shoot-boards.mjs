// Takes pictures of the running web app beside the design sheet's boards, to compare them.
//
//   node scripts/shoot-boards.mjs --out <folder> [--base <url> | --dist <folder>] <board> ...
//
// Each <board> is a number on the sheet (design/BOARDS.md):
//   5.1        opens /preview?board=5.1, which sets the simulated world and opens that screen
//   8.7:3      the third board with number 8.7 on the preview page
//   3.1=gallery    any path of the app (here /gallery), shot against board 3.1's picture
// --scroll: at 200% text, a board longer than the screen is also shot scrolled down a screen at a
// time (<number>-360-text200-b.png, -c and so on), so the buttons at its foot are seen.
// For each it saves the app at 390 wide, 360 wide, and 360 wide with text at 200%, and writes a
// page <out>/<number>.html with those pictures beside design/images/<Name>.webp, plus
// <out>/index.html listing them all. Paths (like /gallery) are shot their full length.
//
// The app must run in dev or staging (the preview page and gallery are off in production):
//   --base http://localhost:8081   a running `npm run web` (the default)
//   --dist dist                    a static export (`npx expo export --platform web`), served here
// Chrome: set CHROME_PATH, or the usual install places are tried. Nothing is installed: the
// script drives Chrome over the DevTools protocol with Node's own WebSocket. Keep --out outside
// the repo; pictures are not committed.
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');

const SIZES = [
  { key: '390', width: 390, height: 844, text: 1 },
  { key: '360', width: 360, height: 780, text: 1 },
  { key: '360-text200', width: 360, height: 780, text: 2 },
];

function parseArgs(argv) {
  const options = {
    base: 'http://localhost:8081',
    dist: null,
    out: null,
    wait: 3000,
    scroll: false,
    items: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base') options.base = argv[++i];
    else if (arg === '--dist') options.dist = resolve(argv[++i]);
    else if (arg === '--out') options.out = resolve(argv[++i]);
    else if (arg === '--wait') options.wait = Number(argv[++i]);
    else if (arg === '--scroll') options.scroll = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option ${arg}`);
    else options.items.push(arg);
  }
  if (!options.out || options.items.length === 0) {
    throw new Error(
      'Usage: node scripts/shoot-boards.mjs --out <folder> [--base <url> | --dist <folder>] <board> ...',
    );
  }
  if (options.out.startsWith(REPO)) throw new Error('Keep --out outside the repo.');
  return options;
}

/** Board number to its title and file, from design/BOARDS.md. */
function readBoards() {
  const text = readFileSync(join(REPO, 'design', 'BOARDS.md'), 'utf8');
  const boards = new Map();
  const pattern = /^### (\d+\.\d+) (.+)\n\n`([A-Za-z0-9]+)`/gm;
  for (const match of text.matchAll(pattern)) {
    boards.set(match[1], { title: match[2], name: match[3] });
  }
  return boards;
}

/** "8.7:3" or "3.1=/gallery" or "5.1". */
function parseItem(item) {
  const [left, path] = item.split('=');
  const [number, nth] = left.split(':');
  // "gallery" and "/gallery" both work; Git Bash turns a bare /gallery into a Windows path.
  const route = path ? `/${path.replace(/^\/+/, '')}` : null;
  return { number, nth: nth ? Number(nth) : 1, path: route };
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('Chrome not found. Set CHROME_PATH.');
  return found;
}

/** A static server for an exported web build, falling back to index.html for app routes. */
function serveDist(folder) {
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.ttf': 'font/ttf',
    '.json': 'application/json',
  };
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = join(folder, path);
    if (!file.startsWith(folder) || !existsSync(file) || !extname(file)) {
      file = existsSync(`${file}.html`) ? `${file}.html` : join(folder, 'index.html');
    }
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

/** Chrome, headless, and a DevTools connection to it. */
async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'shoot-boards-'));
  const chrome = spawn(findChrome(), [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    // A camera that says yes and shows a test picture, so the staff scanner (16.1) draws its frame.
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    'about:blank',
  ]);
  const url = await new Promise((done, fail) => {
    let seen = '';
    chrome.stderr.on('data', (chunk) => {
      seen += chunk;
      const match = seen.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) done(match[1]);
    });
    chrome.on('exit', () => fail(new Error(`Chrome stopped: ${seen}`)));
  });
  const socket = new WebSocket(url);
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', fail, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    } else {
      for (const listener of listeners) listener(message);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      const id = nextId++;
      pending.set(id, { done, fail });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const close = () => {
    socket.close();
    chrome.kill();
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // Chrome may still hold the profile for a moment; the system cleans its temp folder.
    }
  };
  return { send, listeners, close };
}

/** The height of one slice of a long page. */
const SLICE = 1600;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** One picture: a fresh tab at that size, the URL, a wait for it to settle, then a screenshot. */
async function shoot(browser, url, size, { full, wait, scroll }) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  try {
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: size.width,
      height: size.height,
      deviceScaleFactor: full ? 1 : 2,
      mobile: true,
    });
    const loaded = new Promise((done) => {
      const listener = (message) => {
        if (message.sessionId === sessionId && message.method === 'Page.loadEventFired') {
          browser.listeners.delete(listener);
          done();
        }
      };
      browser.listeners.add(listener);
    });
    await send('Page.navigate', { url });
    await loaded;
    await sleep(wait);
    let height = size.height;
    if (full) {
      // React Native web scrolls inside its own views: grow the window to the tallest of them.
      const { result } = await send('Runtime.evaluate', {
        expression:
          'Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll("div")].map((d) => d.scrollHeight))',
        returnByValue: true,
      });
      height = Math.min(Math.max(size.height, Number(result.value) || 0), 60000);
      await send('Emulation.setDeviceMetricsOverride', {
        width: size.width,
        height,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await sleep(800);
    }
    // A long page comes in slices of SLICE, so each picture stays easy to open.
    const pictures = [];
    for (let top = 0; top < height; top += SLICE) {
      const clip = {
        x: 0,
        y: top,
        width: size.width,
        height: Math.min(SLICE, height - top),
        scale: 1,
      };
      const { data } = await send(
        'Page.captureScreenshot',
        full ? { format: 'png', clip } : { format: 'png' },
      );
      pictures.push(Buffer.from(data, 'base64'));
      if (!full) break;
    }
    // Scrolled views: the view that scrolls under the lower part of the screen (a dialog's over
    // the page's) moves down most of a screen at a time.
    for (let part = 0; scroll && !full && part < 5; part++) {
      const { result } = await send('Runtime.evaluate', {
        expression: `(() => {
          const scrolls = (d) =>
            d.scrollHeight > d.clientHeight + 4 && getComputedStyle(d).overflowY !== 'visible';
          let view = document.elementFromPoint(innerWidth / 2, innerHeight * 0.6);
          while (view && !(view instanceof HTMLElement && scrolls(view))) view = view.parentElement;
          if (!view) return false;
          const before = view.scrollTop;
          view.scrollTop = before + Math.round(view.clientHeight * 0.8);
          return view.scrollTop > before;
        })()`,
        returnByValue: true,
      });
      if (!result.value) break;
      await sleep(500);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      pictures.push(Buffer.from(data, 'base64'));
    }
    return pictures;
  } finally {
    await browser.send('Target.closeTarget', { targetId });
  }
}

const escape = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

function boardPage(number, board, shots) {
  const cells = [
    board
      ? `<figure><figcaption>Board ${escape(number)}: ${escape(board.name)}</figcaption><img src="${escape(board.name)}.webp"></figure>`
      : '<figure><figcaption>No board picture</figcaption></figure>',
    ...shots.map(
      (s) =>
        `<figure><figcaption>App, ${escape(s.label)}</figcaption>${s.files.map((f) => `<img src="${escape(f)}" style="width:${s.width}px">`).join('')}</figure>`,
    ),
  ];
  return `<!doctype html><meta charset="utf-8"><title>${escape(number)} ${escape(board?.title ?? '')}</title>
<style>body{margin:24px;background:#222;color:#eee;font:14px system-ui}main{display:flex;gap:24px;align-items:flex-start}figure{margin:0}figcaption{margin-bottom:8px}img{display:block;outline:1px solid #555}</style>
<h1>${escape(number)} ${escape(board?.title ?? '')}</h1><main>${cells.join('')}</main>`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const boards = readBoards();
  mkdirSync(options.out, { recursive: true });
  const server = options.dist ? await serveDist(options.dist) : null;
  const base = server
    ? `http://127.0.0.1:${server.address().port}`
    : options.base.replace(/\/$/, '');
  const browser = await launchChrome();
  const index = [];
  try {
    for (const item of options.items) {
      const { number, nth, path } = parseItem(item);
      const board = boards.get(number) ?? null;
      const id = `${number}${nth > 1 ? `-${nth}` : ''}${path ? `-${path.replace(/\W+/g, '')}` : ''}`;
      const shots = [];
      for (const size of SIZES) {
        const query = new URLSearchParams(
          path ? {} : { board: number, ...(nth > 1 ? { n: String(nth) } : {}) },
        );
        if (size.text === 2) query.set('text', '2');
        const url = `${base}${path ?? '/preview'}${query.size ? `?${query}` : ''}`;
        const pictures = await shoot(browser, url, size, {
          full: Boolean(path),
          wait: options.wait,
          scroll: options.scroll && size.text === 2,
        });
        const files = pictures.map((png, i) => {
          // Slices of a full page are -1, -2; scrolled views of a board are -b, -c.
          let part = '';
          if (path && pictures.length > 1) part = `-${i + 1}`;
          else if (i > 0) part = `-${String.fromCharCode(97 + i)}`;
          const file = `${id}-${size.key}${part}.png`;
          writeFileSync(join(options.out, file), png);
          return file;
        });
        shots.push({
          files,
          width: size.width,
          label: size.text === 2 ? `${size.width}, text 200%` : String(size.width),
        });
        console.log(`${id} ${size.key}: ${files.join(', ')}`);
      }
      if (board) {
        const picture = join(REPO, 'design', 'images', `${board.name}.webp`);
        if (existsSync(picture)) copyFileSync(picture, join(options.out, `${board.name}.webp`));
      } else {
        console.warn(`${number}: not in design/BOARDS.md, shot without a board picture`);
      }
      writeFileSync(join(options.out, `${id}.html`), boardPage(number, board, shots));
      index.push({ id, number, title: board?.title ?? '' });
    }
  } finally {
    browser.close();
    server?.close();
  }
  // The index lists every board page in the folder, from this run and earlier ones.
  const pages = readdirSync(options.out)
    .filter((file) => file.endsWith('.html') && file !== 'index.html')
    .map((file) => file.slice(0, -5))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const titles = new Map(index.map((b) => [b.id, b.title]));
  writeFileSync(
    join(options.out, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>Boards</title><ul>${pages
      .map((id) => {
        const number = id.split('-')[0];
        const title = titles.get(id) ?? boards.get(number)?.title ?? '';
        return `<li><a href="${escape(id)}.html">${escape(id)} ${escape(title)}</a></li>`;
      })
      .join('')}</ul>`,
  );
  console.log(`Done: ${join(options.out, 'index.html')}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
