// The printed QR for tables and the counter, as files for a print shop.
//   npm ci && node make.mjs      makes table-card-a6.pdf and counter-sign-a5.pdf
//   node check.mjs               proves that the finished files read, see there
// Everything on them is a shape: no font and no picture is in the file.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import opentype from 'opentype.js';
import { concatTransformationMatrix, grayscale, LineCapStyle, PDFDocument, popGraphicsState, pushGraphicsState, rgb } from 'pdf-lib';
import QRCode from 'qrcode';

// Printed cards last for years: this address can never change or stop working.
export const ADDRESS = 'https://thecommotion.app/get';

const LINES = {
  what: ['Your punch card for', 'this café, on your phone'],
  todo: ['Get the app, sign in, and', 'show your card when you pay'],
  who: 'For iPhone and Android, 18 and over',
};

const PT = 72 / 25.4;
const BLEED = 3;
/** Room around the card for the cut marks. */
const EDGE = 10;

// Grey values print with the black ink alone, so the QR and the small words stay sharp. The burgundy is
// the logo's own.
const BLACK = grayscale(0);
const BURGUNDY = rgb(0x96 / 255, 0x2d / 255, 0x4f / 255);
const WHITE = grayscale(1);

// `unit` is how much larger than the A6 card everything is drawn. Sizes are in mm.
export const PIECES = [
  { file: 'table-card-a6.pdf', title: 'Commotion table card, A6', width: 105, height: 148, unit: 1, qr: 56, qrAtLeast: 30 },
  { file: 'counter-sign-a5.pdf', title: 'Commotion counter sign, A5', width: 148, height: 210, unit: 148 / 105, qr: 79, qrAtLeast: 50 },
];

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const font = (file) => opentype.loadSync(here(`../site/static/fonts/${file}`));
const lora = font('Lora_500Medium.ttf');
const plain = font('AtkinsonHyperlegibleNext_400Regular.ttf');
const strong = font('AtkinsonHyperlegibleNext_600SemiBold.ttf');

/** The outline of the dark modules as one path, one unit a module, so that no hairline shows between two. */
function qrPath({ size, data }) {
  const dark = (x, y) => x >= 0 && y >= 0 && x < size && y < size && data[y * size + x];
  const next = new Map();
  const edge = (...ends) => next.set(`${ends[0]} ${ends[1]}`, [...(next.get(`${ends[0]} ${ends[1]}`) ?? []), `${ends[2]} ${ends[3]}`]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark(x, y)) continue;
      if (!dark(x, y - 1)) edge(x, y, x + 1, y);
      if (!dark(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!dark(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (!dark(x - 1, y)) edge(x, y + 1, x, y);
    }
  }
  let path = '';
  for (const start of next.keys()) {
    while (next.get(start).length) {
      let at = start;
      path += `M${start}`;
      do path += `L${(at = next.get(at).pop())}`;
      while (at !== start);
      path += 'Z';
    }
  }
  return path;
}

const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
  [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];

/** `transform` of the logo's file: translate, scale and rotate about a point. */
function matrixOf(text = '') {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, name, list] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [p, q = name === 'scale' ? p : 0, r = 0] = list.trim().split(/[\s,]+/).map(Number);
    if (name === 'translate') m = times(m, [1, 0, 0, 1, p, q]);
    else if (name === 'scale') m = times(m, [p, 0, 0, q, 0, 0]);
    else if (name === 'rotate') {
      const [cos, sin] = [Math.cos((p * Math.PI) / 180), Math.sin((p * Math.PI) / 180)];
      m = times(times(m, [1, 0, 0, 1, q, r]), times([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -q, -r]));
    } else throw new Error(`logo.svg: ${name} is not handled.`);
  }
  return m;
}

const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const roundedSquare = (w, h, r) =>
  `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;

/** The shapes of logo.svg, each with its place. It knows only what that file uses. */
function readLogo() {
  const svg = readFileSync(here('logo.svg'), 'utf8');
  const [, width, height] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  const groups = [{ m: [1, 0, 0, 1, 0, 0] }];
  const shapes = [];
  for (const [, end, tag, rest] of svg.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    if (tag === 'svg') continue;
    if (end) {
      groups.pop();
      continue;
    }
    const a = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const parent = groups.at(-1);
    const own = { fill: a.fill ?? parent.fill, m: times(parent.m, matrixOf(a.transform)) };
    if (tag === 'g') groups.push(own);
    else {
      const n = (key) => Number(a[key] ?? 0);
      const d = { path: () => a.d, circle: () => circle(n('cx'), n('cy'), n('r')), rect: () => roundedSquare(n('width'), n('height'), n('rx')) }[tag];
      if (!d) throw new Error(`logo.svg: <${tag}> is not handled.`);
      shapes.push({ ...own, d: d(), stroke: a.stroke, strokeWidth: n('stroke-width') });
    }
  }
  return { width, height, shapes };
}

const colourOf = (hex) => rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

async function make({ title, width, height, unit, qr: side, qrAtLeast }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreationDate(new Date(0));
  pdf.setModificationDate(new Date(0));
  const page = pdf.addPage([(width + 2 * EDGE) * PT, (height + 2 * EDGE) * PT]);
  const box = (out) => [(EDGE - out) * PT, (EDGE - out) * PT, (width + 2 * out) * PT, (height + 2 * out) * PT];
  page.setTrimBox(...box(0));
  page.setBleedBox(...box(BLEED));

  // From here on: mm from the top left corner of the cut card, y downwards.
  const toPage = [PT, 0, 0, -PT, EDGE * PT, (height + EDGE) * PT];
  const shape = (d, m, options) => {
    // pdf-lib turns a path upside down, so it is turned back first.
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...times(times(toPage, m), [1, 0, 0, -1, 0, 0])));
    page.drawSvgPath(d, { x: 0, y: 0, ...options });
    page.pushOperators(popGraphicsState());
  };
  const at = (x, y, scale = 1) => [scale, 0, 0, scale, x, y];
  const words = (face, text, size, y, color) => {
    const wide = face.getAdvanceWidth(text, size * unit);
    if (wide > width - 12 * unit) throw new Error(`"${text}" is too wide.`);
    shape(face.getPath(text, 0, 0, size * unit).toPathData(4), at((width - wide) / 2, y), { color });
  };

  // The band runs into the bleed on three sides. Its height is set from the lower edge.
  const band = height - 30 * unit;
  shape(`M${-BLEED} ${band}H${width + BLEED}V${height + BLEED}H${-BLEED}Z`, at(0, 0), { color: BURGUNDY });

  // The icon looks like the corner squares of a QR: dark, light, dark, light, dark. Near their size it sends
  // some readers the wrong way (seen with ZXing at 60 and 70 mm), so it stays well below it.
  const logo = readLogo();
  const wide = 42 * unit;
  const scale = wide / logo.width;
  for (const { d, m, fill, stroke, strokeWidth } of logo.shapes) {
    shape(d, times(at((width - wide) / 2, 9.5 * unit, scale), m), {
      ...(fill && fill !== 'none' && { color: colourOf(fill) }),
      ...(stroke && { borderColor: colourOf(stroke), borderWidth: strokeWidth, borderLineCap: LineCapStyle.Round }),
    });
  }

  LINES.what.forEach((line, i) => words(lora, line, 7.4, (28.5 + 9 * i) * unit, BLACK));

  const { modules } = QRCode.create(ADDRESS, { errorCorrectionLevel: 'H' });
  if (side < qrAtLeast) throw new Error(`The QR of ${title} is too small.`);
  const top = 47 * unit;
  shape(qrPath(modules), at((width - side) / 2, top, side / modules.size), { color: BLACK });
  // Four modules of white all around belong to the code.
  const clear = (4 * side) / modules.size;
  if (top + side + clear > band - 7.6 * unit) throw new Error('The QR has too little room below it.');
  words(plain, ADDRESS.replace('https://', ''), 3.6, band - 5 * unit, BLACK);

  LINES.todo.forEach((line, i) => words(strong, line, 5.4, band + (10.5 + 6.8 * i) * unit, WHITE));
  words(plain, LINES.who, 3.2, height - 6 * unit, WHITE);

  const marks = [];
  for (const x of [0, width]) marks.push(`M${x} ${-9}V${-4}`, `M${x} ${height + 4}V${height + 9}`);
  for (const y of [0, height]) marks.push(`M${-9} ${y}H${-4}`, `M${width + 4} ${y}H${width + 9}`);
  shape(marks.join(''), at(0, 0), { borderColor: BLACK, borderWidth: 0.09 });

  return { bytes: await pdf.save(), side, modules: modules.size, clear };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const piece of PIECES) {
    const { bytes, side, modules, clear } = await make(piece);
    writeFileSync(here(piece.file), bytes);
    console.log(`${piece.file}: ${piece.width} x ${piece.height} mm, QR ${side.toFixed(1)} mm, ${modules} modules, ${clear.toFixed(1)} mm clear, ${bytes.length} bytes`);
  }
}
