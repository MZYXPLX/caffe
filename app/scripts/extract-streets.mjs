// Extracts the night streets drawn on boards 3.10 (BlockTop), 3.11 (SheetMap), 5.x (ExploreList),
// 6.1 (SignInLanding), 7.1 (Home's top card), 14.1 (ManageCafe) and 14.8 (CafeLook) into data the
// app draws with Skia: src/components/map/streets/<name>.ts, with every colour kept as an index
// into one palette in src/theme/streets.ts (colour literals live only in src/theme).
//
// Cafés are left out (groups moved by a transform): the app draws its own café icons on top.
// Run from app/: node scripts/extract-streets.mjs, then npx prettier --write on its output.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const CANVAS = join(APP, '..', 'design', 'canvas');

const SOURCES = [
  { name: 'blockTop', file: 'BlockTop.dc.html', svg: '<svg width="390" height="220"' },
  { name: 'sheetMap', file: 'SheetMap.dc.html', svg: '<svg width="390" height="576"' },
  { name: 'miniMap', file: 'ExploreList.dc.html', svg: '<svg width="350" height="140"' },
  { name: 'landingStreet', file: 'SignInLanding.dc.html', svg: '<svg width="390" height="426"' },
  { name: 'homeStreet', file: 'Home.dc.html', svg: '<svg width="350" height="136"' },
  { name: 'ownerStreet', file: 'ManageCafe.dc.html', svg: '<svg width="390" height="220"' },
  { name: 'lookStreet', file: 'CafeLook.dc.html', svg: '<svg width="350" height="220"' },
];

const attrs = (tag) => {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
};
const num = (v) => Math.round(Number(v) * 10) / 10;
const pathOf = (kind, a) => {
  switch (kind) {
    case 'polygon':
    case 'polyline': {
      const pts = a.points
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      let d = '';
      for (let i = 0; i < pts.length; i += 2)
        d += (i ? 'L' : 'M') + num(pts[i]) + ' ' + num(pts[i + 1]);
      return kind === 'polygon' ? d + 'Z' : d;
    }
    case 'line':
      return `M${num(a.x1)} ${num(a.y1)}L${num(a.x2)} ${num(a.y2)}`;
    case 'rect': {
      const x = num(a.x ?? 0),
        y = num(a.y ?? 0),
        w = num(a.width),
        h = num(a.height);
      return `M${x} ${y}L${num(x + w)} ${y}L${num(x + w)} ${num(y + h)}L${x} ${num(y + h)}Z`;
    }
    case 'circle':
    case 'ellipse': {
      const cx = Number(a.cx),
        cy = Number(a.cy);
      const rx = Number(a.rx ?? a.r),
        ry = Number(a.ry ?? a.r);
      const arc = `${num(rx)} ${num(ry)} 0 1 0`;
      return `M${num(cx - rx)} ${num(cy)}A${arc} ${num(cx + rx)} ${num(cy)}A${arc} ${num(cx - rx)} ${num(cy)}Z`;
    }
    case 'path':
      return a.d;
    default:
      return null;
  }
};

const palette = [];
const colourIndex = (c) => {
  if (!c || c === 'none') return -1;
  const hex = c.toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(hex)) throw new Error(`Unexpected colour ${c}`);
  let i = palette.indexOf(hex);
  if (i < 0) i = palette.push(hex) - 1;
  return i;
};

const results = [];
for (const src of SOURCES) {
  const html = readFileSync(join(CANVAS, src.file), 'utf8');
  const start = html.indexOf(src.svg);
  const end = html.indexOf('</svg>', start);
  const head = html.slice(start, html.indexOf('>', start) + 1);
  const view = attrs(head).viewBox.split(' ').map(Number);
  const body = html.slice(html.indexOf('>', start) + 1, end);
  const stack = [{ skip: false, opacity: 1, style: {} }];
  const shapes = [];
  let skipped = 0;
  let inDefs = false;
  for (const m of body.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, close, tag, rest, selfClose] = m;
    if (tag === 'defs') {
      inDefs = !close;
      continue;
    }
    if (inDefs) continue;
    if (tag === 'g') {
      if (close) stack.pop();
      else {
        const a = attrs(rest);
        const top = stack.at(-1);
        const style = { ...top.style };
        for (const k of [
          'fill',
          'stroke',
          'stroke-width',
          'stroke-opacity',
          'stroke-linecap',
          'stroke-linejoin',
        ]) {
          if (a[k] !== undefined) style[k] = a[k];
        }
        stack.push({
          skip: top.skip || a.transform !== undefined,
          opacity: top.opacity * (a.opacity === undefined ? 1 : Number(a.opacity)),
          style,
        });
      }
      continue;
    }
    if (close) continue;
    const top = stack.at(-1);
    const a = { ...top.style, ...attrs(rest) };
    if (top.skip || a.filter) {
      skipped++;
      continue;
    }
    const d = pathOf(tag, a);
    if (!d) continue;
    const opacity =
      num(top.opacity * (a.opacity === undefined ? 1 : Number(a.opacity)) * 1000) / 1000;
    if (opacity <= 0) continue;
    shapes.push([
      d,
      colourIndex(a.fill === undefined ? '#000000' : a.fill),
      colourIndex(a.stroke),
      a.stroke && a.stroke !== 'none' ? num(a['stroke-width'] ?? 1) : 0,
      Math.round(opacity * 1000) / 1000,
      a['stroke-opacity'] === undefined ? 1 : Number(a['stroke-opacity']),
      a['stroke-linecap'] === 'round' || a['stroke-linejoin'] === 'round' ? 1 : 0,
    ]);
    void selfClose;
  }
  results.push({ ...src, view, shapes, skipped });
}

mkdirSync(join(APP, 'src', 'components', 'map', 'streets'), { recursive: true });
for (const r of results) {
  const lines = [
    `// Generated by scripts/extract-streets.mjs from design/canvas/${r.file}. Do not edit by hand.`,
    `// ${r.shapes.length} shapes; cafés left out. Colours index STREET_INK in src/theme/streets.ts.`,
    "import type { StreetScene } from './types';",
    '',
    `export const ${r.name}: StreetScene = {`,
    `  view: [${r.view.join(', ')}],`,
    '  shapes: [',
    ...r.shapes.map((s) => `    ${JSON.stringify(s)},`),
    '  ],',
    '};',
    '',
  ];
  writeFileSync(join(APP, 'src', 'components', 'map', 'streets', `${r.name}.ts`), lines.join('\n'));
  console.log(`${r.name}: ${r.shapes.length} shapes, ${r.skipped} café parts left out`);
}
writeFileSync(
  join(APP, 'src', 'theme', 'streets.ts'),
  [
    '// Generated by scripts/extract-streets.mjs: the colours of the night streets on boards 3.10 and',
    '// 3.11 (ground, buildings, windows, trees). Decorative only; never a meaning.',
    'export const STREET_INK: readonly string[] = [',
    ...palette.map((c) => `  '${c}',`),
    '];',
    '',
  ].join('\n'),
);
console.log(`${palette.length} colours`);
