// The quiet night streets around the cafés on the Explore map (boards 5.1, 5.12 and 5.13), made
// from the board's own generator (design/source/gen.js, `scene`). One cell is one 96 by 48 ground
// diamond; a café takes a whole cell, and every other cell holds a building, trees or an empty
// lot, chosen from the cell's own number, so the neighbourhood is the same on every visit and
// moves with the cafés. Main roads leave room for cars and people later (5.13); none crosses a
// café's lot.
//
// The drawing is in map units: x across the map, y down it, with the front café's ground (row 0)
// at y = 0 and row k at y = -96k. It is cut into bands of rows, each drawn as its own picture,
// so the map draws only the bands near the screen. Pure numbers, so tests can run it.
import type { StreetScene, StreetShape } from '../../components/map/streets/types';
import { columns, FRONT_LOWEST, ROW } from './scroll';

/** Indexes into STREET_INK (src/theme/streets.ts): the board's colours for each part. */
export const INK = {
  pad: 0,
  padEdge: 1,
  walk: 2,
  road: 9,
  light: 16,
  wallLeft: 17,
  wallEdge: 18,
  wallRight: 19,
  roof: 20,
  roofEdge: 21,
  treeEdge: 22,
  tree: 23,
} as const;

/** A band covers this many rows of the map. */
export const BAND_ROWS = 4;
export const BAND = BAND_ROWS * ROW;
/** Room in a band's picture above its cells for buildings and trees, and below for its ground. */
export const BAND_ABOVE = 72;
export const BAND_BELOW = 32;

/** The main roads, as grid lines (gen.js RX, RY): none touches a café's lot. */
const ROAD_X = [3, -1, -10, -15];
const ROAD_Y = [-6, -10, -16];
const ROAD = 0.21;
const WALK = 0.31;
const SIDE = 0.34;
/** A lot's inset from its cell. */
const G = 0.11;

/** The board's seeded random numbers (gen.js `rng`), so each cell is always the same. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cellSeed = (x: number, y: number) =>
  (Math.imul(x + 1000, 73856093) ^ Math.imul(y + 1000, 19349663) ^ 0x9e3779b9) >>> 0;

const r1 = (n: number) => Math.round(n * 10) / 10;

type Pt = readonly [number, number];

const poly = (points: Pt[]) =>
  points.map((p, k) => `${k ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join('') + 'Z';

const fillShape = (d: string, fill: number, opacity = 1): StreetShape => [
  d,
  fill,
  -1,
  0,
  opacity,
  1,
  0,
];

/** The column steps of scroll.ts: which column each row's café stands in. */
const STEPS_FOUR = [1, 2, 0, 3, 1, 2, 3, 0, 2, 1];
const STEPS_THREE = [1, 2, 0, 2, 1, 2, 0, 1, 2, 1];

/** The grid cell of the café in row `row`, with `count` columns (gen.js: p - 2i, -p - 2i). */
export function cafeCell(row: number, count: number): [number, number] {
  const steps = count === 4 ? STEPS_FOUR : STEPS_THREE;
  const lap = Math.floor(row / steps.length);
  const p = (steps[row % steps.length]! + lap) % count;
  return [p - 2 * row, -p - 2 * row];
}

export type StreetBand = {
  /** The band's index: 0 holds the front rows, higher bands are further up. */
  index: number;
  /** The band's picture, in map units. */
  scene: StreetScene;
};

export type StreetMap = { bands: StreetBand[] };

/** A cell's depth is its X + Y: the middle of its ground stands 24px further down for each. */
const DEPTHS = BAND / 24;

/** The furthest and the nearest depth of a map: a screen and a row past its cafés, both ways. */
function depths(cafes: number, height: number): [number, number] {
  const top = -(Math.max(0, cafes - 1) * ROW + height + ROW);
  return [Math.floor(top / 24) - 1, Math.ceil((height + ROW) / 24) + 1];
}

/** The nearest and the furthest band a map has. */
export function bandsOfMap(cafes: number, height: number): [near: number, far: number] {
  const [from, to] = depths(cafes, height);
  return [Math.floor(0.5 - to / DEPTHS), Math.floor(0.5 - from / DEPTHS)];
}

/** Bands worked out before, the one used last at the end. */
const kept = new Map<string, StreetBand>();
const KEPT = 24;

/** One band of a map, the same object each time: its picture is recorded once for each. */
export function streetBand(
  width: number,
  cafes: number,
  height: number,
  index: number,
): StreetBand | null {
  const key = `${width} ${cafes} ${height} ${index}`;
  const band = kept.get(key) ?? streetMap(width, cafes, height, [index, index]).bands[0] ?? null;
  if (!band) return null;
  kept.delete(key);
  kept.set(key, band);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return band;
}

/**
 * The streets for a map `width` wide with `cafes` cafés on it, deep enough to show `height` of
 * map above the furthest café and below the front one.
 */
export function streetMap(
  width: number,
  cafes: number,
  height: number,
  only?: readonly [near: number, far: number],
): StreetMap {
  const cols = columns(width);
  const count = cols.length;
  const left = cols[0]!;
  const cells = new Set<string>();
  const key = (x: number, y: number) => `${x},${y}`;
  for (let i = 0; i < cafes; i++) {
    const [x, y] = cafeCell(i, count);
    cells.add(key(x, y));
  }
  const has = (x: number, y: number) => cells.has(key(x, y));

  // A lot beside a main road is squeezed, and so is what stands on it (gen.js `rm`).
  let squeeze: { X: number; Y: number; x0: number; x1: number; y0: number; y1: number } | null =
    null;
  const P = (x: number, y: number, z = 0): Pt => {
    if (squeeze) {
      const s = squeeze;
      x = s.X + s.x0 + ((x - s.X - G) / 0.78) * (1 - s.x0 - s.x1);
      y = s.Y + s.y0 + ((y - s.Y - G) / 0.78) * (1 - s.y0 - s.y1);
    }
    return [left + (x - y) * 48, (x + y) * 24 - 24 - z];
  };

  const bandOf = (y: number) => Math.floor(-y / BAND + 0.5);

  type Parts = {
    pads: StreetShape[];
    walks: StreetShape[];
    roads: StreetShape[];
    dashes: StreetShape[];
    lamps: StreetShape[];
    objs: { z: number; shapes: StreetShape[] }[];
  };
  const bands = new Map<number, Parts>();
  const partsOf = (band: number) => {
    let parts = bands.get(band);
    if (!parts) {
      parts = { pads: [], walks: [], roads: [], dashes: [], lamps: [], objs: [] };
      bands.set(band, parts);
    }
    return parts;
  };

  const box = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    R: () => number,
  ): StreetShape[] => {
    const top = [P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)];
    const lf = [P(x, y + d), P(x + w, y + d), P(x + w, y + d, h), P(x, y + d, h)];
    const rf = [P(x + w, y), P(x + w, y + d), P(x + w, y + d, h), P(x + w, y, h)];
    const out: StreetShape[] = [
      [poly(lf), INK.wallLeft, INK.wallEdge, 0.8, 1, 1, 1],
      [poly(rf), INK.wallRight, INK.wallEdge, 0.8, 1, 1, 1],
      [poly(top), INK.roof, INK.roofEdge, 0.8, 1, 1, 1],
    ];
    // A few lit windows, on floors 7px apart.
    const floors = Math.floor((h - 6) / 7);
    const count = floors > 0 ? Math.floor(R() * 3.2) : 0;
    for (let k = 0; k < count; k++) {
      const z = 3 + Math.floor(R() * floors) * 7;
      const op = r1(0.2 + R() * 0.3);
      if (R() < 0.62) {
        const u = 0.06 + Math.floor(R() * Math.max(1, (w - 0.16) / 0.11)) * 0.11;
        const pane = [
          P(x + u, y + d, z),
          P(x + u + 0.07, y + d, z),
          P(x + u + 0.07, y + d, z + 4.5),
          P(x + u, y + d, z + 4.5),
        ];
        out.push(fillShape(poly(pane), INK.light, op));
      } else {
        const u = 0.06 + Math.floor(R() * Math.max(1, (d - 0.16) / 0.11)) * 0.11;
        const pane = [
          P(x + w, y + u, z),
          P(x + w, y + u + 0.07, z),
          P(x + w, y + u + 0.07, z + 4.5),
          P(x + w, y + u, z + 4.5),
        ];
        out.push(fillShape(poly(pane), INK.light, r1(op * 0.7)));
      }
    }
    return out;
  };

  const trees = (
    x: number,
    y: number,
    w: number,
    d: number,
    R: () => number,
    count: number,
  ): StreetShape[] => {
    const spots: [number, number, number][] = [];
    for (let k = 0; k < count; k++) {
      spots.push([x + 0.1 + R() * (w - 0.2), y + 0.1 + R() * (d - 0.2), 4 + R() * 2.2]);
    }
    spots.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    const out: StreetShape[] = [];
    for (const [tx, ty, r] of spots) {
      const [sx, sy] = P(tx, ty);
      out.push([`M${r1(sx)} ${r1(sy)}L${r1(sx)} ${r1(sy - 6)}`, -1, INK.treeEdge, 1, 1, 1, 0]);
      out.push([circle(sx, sy - 8, r), INK.tree, INK.treeEdge, 1, 1, 1, 0]);
    }
    return out;
  };

  // Every cell whose centre falls on the map: s = X + Y down the map, d = X - Y across it.
  const [mapFrom, mapTo] = depths(cafes, height);
  const sFrom = only ? Math.max(mapFrom, DEPTHS * (0.5 - only[1] - 1) + 1) : mapFrom;
  const sTo = only ? Math.min(mapTo, DEPTHS * (0.5 - only[0])) : mapTo;
  const dFrom = Math.floor((-56 - left) / 48) - 1;
  const dTo = Math.ceil((width + 56 - left) / 48) + 1;
  for (let s = sFrom; s <= sTo; s++) {
    for (let d = dFrom; d <= dTo; d++) {
      if ((((s + d) % 2) + 2) % 2 !== 0) continue;
      const X = (s + d) / 2;
      const Y = (s - d) / 2;
      const [cx, cy] = P(X + 0.5, Y + 0.5);
      if (cx < -56 || cx > width + 56) continue;
      const parts = partsOf(bandOf(cy));
      const R = rng(cellSeed(X, Y));
      const onX = ROAD_X.includes(X);
      const onY = ROAD_Y.includes(Y);
      const edge = {
        x0: onX ? SIDE : G,
        x1: ROAD_X.includes(X + 1) ? SIDE : G,
        y0: onY ? SIDE : G,
        y1: ROAD_Y.includes(Y + 1) ? SIDE : G,
      };

      const strip = (along: 'x' | 'y', half: number, ink: number): StreetShape => {
        const q =
          along === 'x'
            ? [P(X - half, Y), P(X + half, Y), P(X + half, Y + 1), P(X - half, Y + 1)]
            : [P(X, Y - half), P(X + 1, Y - half), P(X + 1, Y + half), P(X, Y + half)];
        return [poly(q), ink, ink, 0.6, 1, 1, 0];
      };
      const dash = (a: Pt, b: Pt): StreetShape => [
        `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`,
        -1,
        INK.padEdge,
        1,
        0.95,
        1,
        0,
      ];
      if (onX) {
        parts.walks.push(strip('x', WALK, INK.walk));
        parts.roads.push(strip('x', ROAD, INK.road));
        if (!onY) parts.dashes.push(dash(P(X, Y + 0.3), P(X, Y + 0.45)));
        if (!ROAD_Y.includes(Y + 1)) parts.dashes.push(dash(P(X, Y + 0.65), P(X, Y + 0.8)));
      }
      if (onY) {
        parts.walks.push(strip('y', WALK, INK.walk));
        parts.roads.push(strip('y', ROAD, INK.road));
        if (!onX) parts.dashes.push(dash(P(X + 0.3, Y), P(X + 0.45, Y)));
        if (!ROAD_X.includes(X + 1)) parts.dashes.push(dash(P(X + 0.65, Y), P(X + 0.8, Y)));
      }
      // Street lamps on every other crossing: they fall on a side corner of each café's lot.
      if (((X % 2) + 2) % 2 === 0 && ((Y % 2) + 2) % 2 === 1 && !onX && !onY) {
        const [lx, ly] = P(X, Y);
        parts.lamps.push(fillShape(circle(lx, ly, 5), INK.light, 0.07));
        parts.lamps.push(fillShape(circle(lx, ly, 1.1), INK.light, 0.55));
      }

      // A café's cell: the café draws its own lot.
      if (has(X, Y)) continue;

      const lot = [
        P(X + edge.x0, Y + edge.y0),
        P(X + 1 - edge.x1, Y + edge.y0),
        P(X + 1 - edge.x1, Y + 1 - edge.y1),
        P(X + edge.x0, Y + 1 - edge.y1),
      ];
      parts.pads.push([poly(lot), INK.pad, INK.padEdge, 1, 1, 0.55, 0]);

      // Keep the ground low in front of a café, and quiet right behind it.
      const inFront = has(X - 1, Y) || has(X, Y - 1) || has(X - 1, Y - 1);
      const nearFront = has(X - 2, Y - 1) || has(X - 1, Y - 2);
      const behind = has(X + 1, Y) || has(X, Y + 1) || has(X + 1, Y + 1);
      const r = R();
      let shapes: StreetShape[] = [];
      squeeze = { X, Y, ...edge };
      if (inFront) {
        // Only a few trees, on the side of the lot away from the café.
        const x0 = has(X - 1, Y) || has(X - 1, Y - 1) ? 0.5 : G;
        const y0 = has(X, Y - 1) || has(X - 1, Y - 1) ? 0.5 : G;
        if (r < 0.7) {
          shapes = trees(X + x0, Y + y0, 1 - G - x0, 1 - G - y0, R, 1 + Math.floor(R() * 2));
        }
      } else if (r < 0.52) {
        // One building, smaller than its lot.
        const w = 0.44 + R() * 0.22;
        const dd = 0.44 + R() * 0.22;
        const bx = X + G + 0.05 + R() * (1 - 2 * G - 0.1 - w);
        const by = Y + G + 0.05 + R() * (1 - 2 * G - 0.1 - dd);
        let h = 8 + R() * 16 + (R() > 0.85 ? 12 : 0);
        if (behind) h = Math.min(h, 14);
        if (nearFront) h = Math.min(h, 16);
        shapes = box(bx, by, w, dd, h, R);
      } else if (r < 0.66) {
        const cap = behind ? 14 : nearFront ? 16 : 99;
        const h1 = Math.min(cap, 7 + R() * 16);
        const h2 = Math.min(cap, 7 + R() * 16);
        shapes =
          R() < 0.5
            ? [
                ...box(X + 0.17, Y + 0.2, 0.28, 0.58, h1, R),
                ...box(X + 0.55, Y + 0.2, 0.28, 0.58, h2, R),
              ]
            : [
                ...box(X + 0.2, Y + 0.17, 0.58, 0.28, h1, R),
                ...box(X + 0.2, Y + 0.55, 0.58, 0.28, h2, R),
              ];
      } else if (r < 0.86) {
        shapes = trees(X + G, Y + G, 1 - 2 * G, 1 - 2 * G, R, 2 + Math.floor(R() * 3));
      }
      squeeze = null;
      if (shapes.length) parts.objs.push({ z: X + Y, shapes });
    }
  }

  const out: StreetBand[] = [];
  for (const [index, parts] of [...bands.entries()].sort((a, b) => b[0] - a[0])) {
    parts.objs.sort((a, b) => a.z - b.z);
    const top = -index * BAND - BAND / 2;
    out.push({
      index,
      scene: {
        view: [0, top - BAND_ABOVE, width, BAND + BAND_ABOVE + BAND_BELOW],
        shapes: [
          ...parts.pads,
          ...parts.walks,
          ...parts.roads,
          ...parts.dashes,
          ...parts.lamps,
          ...parts.objs.flatMap((o) => o.shapes),
        ],
      },
    });
  }
  return { bands: out };
}

/**
 * The bands a screen `height` tall shows of a map at `shift` (where map y = 0 stands on screen),
 * nearest and furthest: every band whose drawing, with its overhang above and below, reaches the
 * screen. All bands are drawn in one canvas; this says which of them the screen needs.
 */
export function bandsOnScreen(shift: number, height: number): [number, number] {
  // Band i is drawn from map y -i*BAND - BAND/2 - BAND_ABOVE to -i*BAND + BAND/2 + BAND_BELOW.
  const nearest = Math.ceil((shift - height - BAND / 2 - BAND_ABOVE) / BAND);
  const furthest = Math.floor((shift + BAND / 2 + BAND_BELOW) / BAND);
  return [nearest, furthest];
}

/**
 * The bands a phone keeps while the map moves between two places, wherever the card or the sheet
 * puts the front row meanwhile.
 */
export function streetWindow(
  from: number,
  to: number,
  front: number,
  height: number,
  cafes: number,
): [near: number, far: number] {
  const [first, last] = bandsOfMap(cafes, height);
  const highest = Math.min(front, height * 0.4);
  const lowest = Math.max(front, height - FRONT_LOWEST);
  const [near] = bandsOnScreen(highest + from * ROW, height);
  const [, far] = bandsOnScreen(lowest + to * ROW, height);
  return [Math.max(first, near), Math.min(last, far)];
}

/** About 7 MB of picture memory each on a small phone. */
export const BANDS_HELD = 8;

/**
 * The bands on the map once these are needed too. Each has a canvas of its own, and putting one in
 * or taking one out costs the screen more than moving them all, so the drawn ones stay until there
 * are more than BANDS_HELD; then the furthest go.
 */
export function holdBands(
  held: readonly [near: number, far: number],
  near: number,
  far: number,
): readonly [near: number, far: number] {
  const [from, to] = held;
  if (near >= from && far <= to) return held;
  // A jump: nothing of what stood there is near.
  if (near > to + 1 || far < from - 1) return [near, far];
  const most = Math.max(BANDS_HELD, far - near + 1);
  return far > to
    ? [Math.max(Math.min(from, near), far - most + 1), far]
    : [near, Math.min(to, near + most - 1)];
}

function circle(cx: number, cy: number, r: number): string {
  const a = `${r1(r)} ${r1(r)} 0 1 0`;
  return `M${r1(cx - r)} ${r1(cy)}A${a} ${r1(cx + r)} ${r1(cy)}A${a} ${r1(cx - r)} ${r1(cy)}Z`;
}
