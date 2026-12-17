// The eight café buildings as shapes (boards 3.9, 4.1, 4.2; D65). A port of
// design/source/cafes.js, the drawing behind the boards: every café has one floor, a big lit
// front window, an awning or parasols and a whole cup sign; only the roof and what stands outside
// change. The shapes are plain SVG path data with colours, so the Skia map and the SVG icon in
// lists draw the very same café.
//
// Units: the boards' icon box, 112 wide by 118 tall with x from -6, the café standing on the
// ground point (50, 88). At 96 px wide one unit is 96 / 112 px.
import { cafeInk as ink, colors, mixColor, paints, type Paint } from '../../theme';

/** One part of a café drawing. Colours are #RRGGBB; opacity applies to the whole part. */
export type IconShape = {
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  /** Opacity of the stroke only, as on the bars of a window. */
  strokeOpacity?: number;
  opacity?: number;
  round?: boolean;
  dash?: readonly [number, number];
};

export const BUILDINGS = [
  'cornerShop',
  'kiosk',
  'cottage',
  'pavementCafe',
  'gardenCafe',
  'roofTerrace',
  'roundCafe',
  'coffeeVan',
] as const;

export type Building = (typeof BUILDINGS)[number];

/** The building's name, as on board 4.1. */
export const BUILDING_NAME: Record<Building, string> = {
  cornerShop: 'Corner shop',
  kiosk: 'Kiosk',
  cottage: 'Cottage',
  pavementCafe: 'Pavement café',
  gardenCafe: 'Garden café',
  roofTerrace: 'Roof terrace',
  roundCafe: 'Round café',
  coffeeVan: 'Coffee van',
};

/** What sets each building apart (board 4.1). */
export const BUILDING_WHAT: Record<Building, string> = {
  cornerShop: 'Awning on two sides',
  kiosk: 'Counter and stools',
  cottage: 'Pitched roof',
  pavementCafe: 'Tables out front',
  gardenCafe: 'Trees and tables',
  roofTerrace: 'Parasols on the roof',
  roundCafe: 'Awning all the way round',
  coffeeVan: 'Serving hatch',
};

/** The icon box in drawing units (board 3.9: 112 by 118, x from -6). */
export const ICON_VIEW = {
  x: -6,
  y: 0,
  width: 112,
  height: 118,
  /** Where the café stands. */
  ground: { x: 50, y: 88 },
  /** About where the roof tops out: labels hang just above it. */
  roof: 24,
} as const;

type Pt = readonly [number, number];

const r1 = (v: number) => Math.round(v * 10) / 10;
const xy = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`;

/** Path data for a polygon (closed) or polyline. */
export function polyPath(points: readonly Pt[], close = true): string {
  return 'M' + points.map(xy).join('L') + (close ? 'Z' : '');
}

/** Path data for an ellipse, as two arcs. */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const a = `${r1(rx)} ${r1(ry)} 0 1 0`;
  return `M${r1(cx - rx)} ${r1(cy)}A${a} ${r1(cx + rx)} ${r1(cy)}A${a} ${r1(cx - rx)} ${r1(cy)}Z`;
}

/** The isometric ground: x to the lower right, y to the lower left, z up. */
const Q = (x: number, y: number, z = 0): Pt => [50 + (x - y) * 35, 62.5 + (x + y) * 17.5 - z];

/** The lot every café stands on. */
export const LOT = polyPath([
  [3, 88],
  [50, 64.5],
  [97, 88],
  [50, 111.5],
]);

/** The dashed ring under the café in focus (board 4.2). */
export const FOCUS_RING = ellipsePath(50, 90, 53, 25);

/** The pink sparkle of a reward waiting (board 4.2), top right. */
export const REWARD_SPARKLE = 'M82 2l2.2 6.3 6.3 2.2-6.3 2.2L82 19l-2.2-6.3-6.3-2.2 6.3-2.2Z';

type Wall = (u: number, z: number) => Pt;

/**
 * Draws one café building. `sign` is the cup sign's colour: the café's status (pink, white or
 * cyan). Closed turns the lights off and greys the sign; the building keeps its paint, dimmed.
 */
export function drawBuilding(
  id: Building,
  paint: Paint,
  sign: string,
  closed: boolean,
): IconShape[] {
  const out: IconShape[] = [];
  const BG = ink.night;
  const cl = closed;
  const c = cl ? ink.off : sign;
  const own = cl ? mixColor(paints[paint], ink.closedPaintTo, ink.closedPaintMix) : paints[paint];
  const cream = paint === 'cream';
  const WL = cl ? ink.wallLeftClosed : ink.wallLeft;
  const WR = cl ? ink.wallRightClosed : ink.wallRight;
  const WT = cl ? ink.wallTopClosed : ink.wallTop;
  const SL = mixColor(own, BG, 0.28);
  const SR = mixColor(own, BG, 0.5);
  const win = cl ? ink.windowClosed : ink.light;
  const winR = cl ? ink.windowClosedRight : mixColor(ink.light, BG, 0.18);
  const s1 = own;
  const s2 = cl ? ink.stripeClosed : cream ? ink.stripeOnCream : ink.light;
  const s1R = mixColor(own, BG, 0.25);
  const s2R = cl
    ? ink.stripeClosedRight
    : cream
      ? ink.stripeOnCreamRight
      : mixColor(ink.light, BG, 0.25);
  const furniture = cl ? ink.furnitureClosed : ink.furniture;

  const fillShape = (d: string, fill: string, extra?: Partial<IconShape>) =>
    out.push({ d, fill, ...extra });
  const edge: Partial<IconShape> = { stroke: BG, strokeWidth: 0.9, round: true };
  const P = (p: readonly Pt[], fill: string, extra?: Partial<IconShape>) =>
    fillShape(polyPath(p), fill, extra);
  const ln = (a: Pt, b: Pt, col: string, w: number, strokeOpacity?: number) =>
    out.push({ d: `M${xy(a)}L${xy(b)}`, stroke: col, strokeWidth: w, round: true, strokeOpacity });
  const ellipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fill: string,
    e?: Partial<IconShape>,
  ) => fillShape(ellipsePath(cx, cy, rx, ry), fill, e);

  type Box = {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    z0: number;
    h: number;
    L: Wall;
    R: Wall;
  };
  const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): Box => ({
    x0,
    y0,
    x1,
    y1,
    z0,
    h: z1 - z0,
    L: (u, z) => Q(x0 + u * (x1 - x0), y1, z0 + z),
    R: (u, z) => Q(x1, y1 - u * (y1 - y0), z0 + z),
  });
  const walls = (b: Box, a: string, d: string, t: string | null, z1: number) => {
    P([b.L(0, b.h), b.L(1, b.h), b.L(1, 0), b.L(0, 0)], a, edge);
    P([b.R(0, b.h), b.R(1, b.h), b.R(1, 0), b.R(0, 0)], d, edge);
    if (t) P([Q(b.x0, b.y0, z1), Q(b.x1, b.y0, z1), Q(b.x1, b.y1, z1), Q(b.x0, b.y1, z1)], t, edge);
  };
  const rect = (W: Wall, u0: number, u1: number, za: number, zb: number, fill: string) =>
    P([W(u0, zb), W(u1, zb), W(u1, za), W(u0, za)], fill);
  // A shop window: one big light with thin bars.
  const window = (b: Box, W: Wall, u0: number, u1: number, za: number, zb: number, bars = 0) => {
    rect(W, u0, u1, za, zb, W === b.L ? win : winR);
    for (let k = 1; k < bars; k++) {
      const u = u0 + ((u1 - u0) * k) / bars;
      ln(W(u, za), W(u, zb), BG, 1, 0.75);
    }
  };
  const door = (b: Box, W: Wall, u0: number, u1: number, zb: number) => {
    rect(W, u0, u1, 0, zb, cl ? ink.doorClosed : W === b.L ? SL : SR);
    const inset = (u1 - u0) * 0.24;
    rect(W, u0 + inset, u1 - inset, zb * 0.42, zb - 2.5, W === b.L ? win : winR);
  };
  // Light on the pavement in front of the windows.
  const spill = (b: Box, d: number) => {
    if (cl) return;
    const ex = Math.min(1.38, b.x1 + d);
    const ey = Math.min(1.38, b.y1 + d);
    P(
      [Q(b.x0, b.y1), Q(b.x0, ey), Q(ex, ey), Q(ex, b.y0), Q(b.x1, b.y0), Q(b.x1, b.y1)],
      ink.light,
      { opacity: 0.09 },
    );
  };
  // A striped awning with a scalloped hem; sides 'L', 'R' or 'LR' (mitred at the corner).
  const awning = (
    b: Pick<Box, 'x0' | 'y0' | 'x1' | 'y1' | 'z0' | 'L'> & { R?: Wall },
    zA: number,
    n: number,
    sides: 'L' | 'R' | 'LR',
    out = 0.17,
    drop = 7.5,
  ) => {
    const both = sides === 'LR';
    const one = (inP: (u: number) => Pt, outP: (u: number) => Pt, a: string, d: string) => {
      for (let k = 0; k < n; k++) {
        const u0 = k / n;
        const u1 = (k + 1) / n;
        const p = outP(u0);
        const q = outP(u1);
        const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 6];
        fillShape(
          `M${xy(inP(u0))}L${xy(inP(u1))}L${xy(q)}Q${xy(m)} ${xy(p)}Z`,
          k % 2 ? d : a,
          edge,
        );
      }
    };
    if (sides.includes('R') && b.R) {
      const R = b.R;
      const y1 = b.y1 + (both ? out : 0);
      one(
        (u) => R(u, zA),
        (u) => Q(b.x1 + out, y1 - u * (y1 - b.y0), b.z0 + zA - drop),
        s1R,
        s2R,
      );
    }
    if (sides.includes('L')) {
      const x1 = b.x1 + (both ? out : 0);
      one(
        (u) => b.L(1 - u, zA),
        (u) => Q(x1 - u * (x1 - b.x0), b.y1 + out, b.z0 + zA - drop),
        s1,
        s2,
      );
    }
  };
  // The cup sign: a whole standing cup facing the viewer, its base at p, k times its size.
  const cup = (p: Pt, k = 1) => {
    const T = (x: number, y: number): string => `${r1(p[0] + x * k)} ${r1(p[1] + y * k)}`;
    const rr = r1(2.8 * k);
    const body = `M${T(-8.5, -13)}L${T(8.5, -13)}C${T(8.5, -6)} ${T(5.5, -3)} ${T(3, -3)}L${T(-3, -3)}C${T(-5.5, -3)} ${T(-8.5, -6)} ${T(-8.5, -13)}Z`;
    const handle = `M${T(8.5, -11.5)}L${T(10.5, -11.5)}A${rr} ${rr} 0 0 1 ${T(10.5, -5.9)}L${T(7.3, -5.9)}`;
    const saucer = `M${T(-8, 0)}L${T(8, 0)}`;
    out.push({ d: body + handle + saucer, stroke: BG, strokeWidth: 5 * k, round: true });
    out.push({ d: body, fill: c, stroke: c, strokeWidth: 1 * k, round: true });
    out.push({ d: handle + saucer, stroke: c, strokeWidth: 1.9 * k, round: true });
    if (!cl) {
      const steam = (x: number) =>
        `M${T(x, -16.5)}C${T(x - 1.8, -18.5)} ${T(x + 1.8, -19.7)} ${T(x, -21.9)}`;
      out.push({ d: steam(-3.2) + steam(3.2), stroke: c, strokeWidth: 1.9 * k, round: true });
    }
  };
  const stool = (p: Pt) => {
    ellipse(p[0], p[1] - 3.5, 2.3, 1.3, furniture);
    ln([p[0], p[1] - 2.5], p, furniture, 1.1);
  };
  const table = (p: Pt) => {
    stool([p[0] - 8, p[1] - 1]);
    stool([p[0] + 8, p[1] - 1]);
    ln([p[0], p[1] - 6], p, furniture, 1.3);
    ellipse(p[0], p[1] - 6.5, 5, 2.5, cl ? ink.trimClosed : ink.light, {
      stroke: BG,
      strokeWidth: 0.7,
    });
  };
  const parasol = (p: Pt, r: number, z: number) => {
    const hy = p[1] - z;
    const ay = hy - r * 0.62;
    const ry = r * 0.42;
    ln(p, [p[0], ay], furniture, 1.4);
    const at = (t: number): Pt => {
      const a = Math.PI * (1 - t);
      return [p[0] + r * Math.cos(a), hy + ry * Math.sin(a)];
    };
    for (let k = 0; k < 5; k++) {
      const a = at(k / 5);
      const b = at((k + 1) / 5);
      const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 3];
      const fill = k % 2 ? (k > 2 ? s2R : s2) : k > 3 ? s1R : s1;
      fillShape(`M${xy([p[0], ay])}L${xy(a)}Q${xy(m)} ${xy(b)}Z`, fill, edge);
    }
    ellipse(p[0], ay, 1.2, 1.2, s1);
  };
  const tree = (p: Pt, r: number) => {
    ln(p, [p[0], p[1] - 8], ink.trunk, 1.4);
    ellipse(p[0], p[1] - 8 - r * 0.7, r, r, cl ? ink.leafClosed : ink.leaf, {
      stroke: cl ? ink.leafEdgeClosed : ink.leafEdge,
      strokeWidth: 1,
    });
  };
  const planter = (p: Pt) => {
    ellipse(p[0], p[1] - 5.5, 3.2, 3.2, cl ? ink.leafClosed : ink.leaf, {
      stroke: cl ? ink.leafEdgeClosed : ink.leafEdge,
      strokeWidth: 0.9,
    });
    P(
      [
        [p[0] - 2.4, p[1] - 3.5],
        [p[0] + 2.4, p[1] - 3.5],
        [p[0] + 2.4, p[1]],
        [p[0] - 2.4, p[1]],
      ],
      cl ? ink.stripeClosedRight : ink.furniture,
    );
  };
  // A head and shoulders behind a counter, at p.
  const person = (p: Pt, w: number, h: number, ry: number, head: number, headR: number) => {
    fillShape(
      `M${xy([p[0] - w, p[1]])}L${xy([p[0] - w, p[1] - h])}A${w} ${ry} 0 0 1 ${xy([p[0] + w, p[1] - h])}L${xy([p[0] + w, p[1]])}Z`,
      BG,
    );
    ellipse(p[0], p[1] - head, headR, headR, BG);
  };

  if (id === 'cornerShop') {
    const b = box(0.1, 0.1, 1.02, 1.02, 0, 31);
    spill(b, 0.3);
    walls(b, WL, WR, WT, 31);
    window(b, b.L, 0.06, 0.62, 3, 20, 3);
    door(b, b.L, 0.7, 0.93, 19);
    window(b, b.R, 0.08, 0.92, 3, 20, 4);
    awning(b, 28, 7, 'LR');
    cup(Q(0.5, 0.5, 31));
  } else if (id === 'kiosk') {
    const b = box(0.3, 0.3, 0.98, 0.98, 0, 30);
    spill(b, 0.28);
    walls(b, SL, SR, null, 30);
    window(b, b.L, 0.08, 0.92, 13, 27);
    window(b, b.R, 0.08, 0.92, 13, 27);
    if (!cl) person(b.L(0.5, 13), 4, 4, 3, 9.5, 2.5);
    const lip = box(0.24, 0.24, 1.06, 1.06, 11, 13);
    P(
      [lip.L(0, 2), lip.L(1, 2), lip.L(1, 0), lip.L(0, 0)],
      cl ? ink.stripeClosed : ink.light,
      edge,
    );
    P(
      [lip.R(0, 2), lip.R(1, 2), lip.R(1, 0), lip.R(0, 0)],
      cl ? ink.stripeClosedRight : mixColor(ink.light, BG, 0.25),
      edge,
    );
    const a = 0.16;
    const e = 1.14;
    const n = 6;
    const zt = 35;
    const hem = (W: (u: number) => Pt, A: string, B: string) => {
      for (let k = 0; k < n; k++) {
        const p = W(k / n);
        const q = W((k + 1) / n);
        fillShape(
          `M${xy(p)}L${xy(q)}L${xy([q[0], q[1] + 4])}Q${xy([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 9])} ${xy([p[0], p[1] + 4])}Z`,
          k % 2 ? B : A,
          edge,
        );
      }
    };
    hem((u) => Q(a + u * (e - a), e, zt), SL, cl ? ink.stripeClosedRight : s2R);
    hem((u) => Q(e, a + u * (e - a), zt), SR, cl ? ink.stripeClosedHem : mixColor(s2, BG, 0.4));
    for (let k = 0; k < n; k++) {
      const x = a + (k * (e - a)) / n;
      const y = a + ((k + 1) * (e - a)) / n;
      P([Q(x, a, zt), Q(y, a, zt), Q(y, e, zt), Q(x, e, zt)], k % 2 ? s2 : s1, edge);
    }
    stool(Q(0.5, 1.28));
    stool(Q(0.82, 1.28));
    cup(Q(0.55, 0.55, zt));
  } else if (id === 'cottage') {
    const b = box(0.1, 0.1, 1.04, 1.0, 0, 25);
    const mid = (b.y0 + b.y1) / 2;
    const rz = 46;
    spill(b, 0.3);
    P([b.L(0, 25), b.L(1, 25), b.L(1, 0), b.L(0, 0)], WL, edge);
    P(
      [Q(b.x1, b.y1), Q(b.x1, b.y0), Q(b.x1, b.y0, 25), Q(b.x1, mid, rz), Q(b.x1, b.y1, 25)],
      WR,
      edge,
    );
    window(b, b.L, 0.07, 0.62, 3, 18, 3);
    door(b, b.L, 0.7, 0.93, 18);
    window(b, b.R, 0.1, 0.9, 3, 18, 4);
    const roof: Pt[] = [
      Q(b.x0 - 0.04, b.y1 + 0.09, 22),
      Q(b.x1 + 0.05, b.y1 + 0.09, 22),
      Q(b.x1 + 0.05, mid, rz),
      Q(b.x0 - 0.04, mid, rz),
    ];
    awning(b, 25, 6, 'R', 0.15, 6);
    P(roof, own, edge);
    for (const t of [0.33, 0.66]) {
      const m = (p: Pt, q: Pt): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      ln(m(roof[0], roof[3]), m(roof[1], roof[2]), BG, 0.9, 0.35);
    }
    planter(Q(0.2, 1.16));
    planter(Q(1.2, 0.2));
    cup(Q(0.55, mid, rz), 0.95);
  } else if (id === 'pavementCafe') {
    const b = box(0.1, 0.1, 1.24, 0.66, 0, 30);
    spill(b, 0.5);
    walls(b, WL, WR, WT, 30);
    window(b, b.L, 0.05, 0.36, 3, 20, 2);
    door(b, b.L, 0.41, 0.57, 19);
    window(b, b.L, 0.62, 0.95, 3, 20, 2);
    window(b, b.R, 0.12, 0.88, 3, 20, 2);
    awning(b, 28, 9, 'L', 0.15, 6.5);
    cup(Q(0.62, 0.38, 30));
    for (const [x, y] of [
      [0.36, 1.2],
      [1.08, 1.2],
    ]) {
      const p = Q(x, y);
      table(p);
      parasol(p, 12, 16);
    }
  } else if (id === 'gardenCafe') {
    P(
      [Q(0.1, 0.1), Q(1.36, 0.1), Q(1.36, 1.36), Q(0.1, 1.36)],
      cl ? ink.gardenLotClosed : ink.gardenLot,
      {
        stroke: ink.gardenLotEdge,
        strokeWidth: 1,
      },
    );
    tree(Q(0.2, 1.0), 8);
    tree(Q(1.0, 0.18), 8);
    const b = box(0.14, 0.14, 0.82, 0.82, 0, 29);
    spill(b, 0.3);
    walls(b, WL, WR, WT, 29);
    window(b, b.L, 0.08, 0.6, 3, 19, 2);
    door(b, b.L, 0.68, 0.92, 18);
    window(b, b.R, 0.1, 0.9, 3, 19, 3);
    awning(b, 27, 5, 'LR', 0.15, 6.5);
    cup(Q(0.42, 0.42, 29));
    tree(Q(0.16, 1.28), 6.5);
    tree(Q(1.28, 0.16), 6.5);
    table(Q(0.56, 1.24));
    table(Q(1.24, 0.6));
  } else if (id === 'roofTerrace') {
    const b = box(0.08, 0.08, 1.06, 1.06, 0, 28);
    const g = own;
    spill(b, 0.28);
    walls(b, WL, WR, WT, 28);
    window(b, b.L, 0.06, 0.62, 3, 18, 3);
    door(b, b.L, 0.7, 0.93, 18);
    window(b, b.R, 0.08, 0.92, 3, 18, 4);
    awning(b, 25, 7, 'LR', 0.14, 6);
    cup([49, Q(0.26, 0.26, 28)[1]], 0.95);
    for (const [x, y] of [
      [0.2, 0.9],
      [0.9, 0.2],
    ]) {
      const p = Q(x, y, 28);
      table(p);
      parasol(p, 11, 15);
    }
    out.push({
      d: polyPath([Q(0.08, 1.06, 34), Q(1.06, 1.06, 34), Q(1.06, 0.08, 34)], false),
      stroke: g,
      strokeWidth: 1.3,
      round: true,
    });
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      ln(b.L(u, 28), b.L(u, 34), g, 1.1);
      ln(b.R(u, 28), b.R(u, 34), g, 1.1);
    }
  } else if (id === 'roundCafe') {
    const cx = 50;
    const cy = 84;
    const rx = 32;
    const ry = 16;
    const h = 30;
    const at = (t: number, r: number, z: number): Pt => [
      cx + r * Math.cos(t),
      cy - z + (r / 2) * Math.sin(t),
    ];
    const band = (t0: number, t1: number, z0: number, z1: number, fill: string) => {
      const N = 6;
      const p: Pt[] = [];
      for (let k = 0; k <= N; k++) p.push(at(t0 + ((t1 - t0) * k) / N, rx, z1));
      for (let k = N; k >= 0; k--) p.push(at(t0 + ((t1 - t0) * k) / N, rx, z0));
      P(p, fill);
    };
    if (!cl)
      P([Q(0.1, 0.1), Q(1.36, 0.1), Q(1.36, 1.36), Q(0.1, 1.36)], ink.light, { opacity: 0.07 });
    band(Math.PI / 2, Math.PI, 0, h, WL);
    band(0, Math.PI / 2, 0, h, WR);
    const D = Math.PI / 180;
    for (const [a, e] of [
      [8, 32],
      [35, 59],
      [62, 86],
      [114, 141],
      [144, 172],
    ]) {
      band(a * D, e * D, 3, 20, a < 90 ? winR : win);
    }
    band(90 * D, 110 * D, 0, 19, cl ? ink.doorClosed : SL);
    band(95 * D, 105 * D, 8, 17, win);
    const n = 12;
    const zA = 28;
    for (let k = 0; k < n; k++) {
      const a = Math.PI * (-0.06 + (1.12 * k) / n);
      const e = Math.PI * (-0.06 + (1.12 * (k + 1)) / n);
      const p = at(a, rx + 6.5, zA - 8);
      const q = at(e, rx + 6.5, zA - 8);
      const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 5];
      const right = k < n / 2 - 1;
      const fill = k % 2 ? (right ? s2R : s2) : right ? s1R : s1;
      fillShape(
        `M${xy(at(a, rx, zA))}L${xy(at(e, rx, zA))}L${xy(q)}Q${xy(m)} ${xy(p)}Z`,
        fill,
        edge,
      );
    }
    ellipse(cx, cy - h, rx, ry, WT, { stroke: BG, strokeWidth: 0.9 });
    cup([cx, cy - h + 2]);
  } else {
    // The coffee van: long side to the left, windscreen to the right.
    const x0 = 0.06;
    const x1 = 1.3;
    const y0 = 0.46;
    const y1 = 1.0;
    const zb = 5;
    const zm = 17;
    const zt = 33;
    const xs = 1.14;
    const up = cl ? ink.stripeClosed : ink.light;
    const wheel = (x: number) => {
      const p = Q(x, y1, 4.5);
      ellipse(p[0], p[1], 5.2, 6.2, BG, { stroke: ink.off, strokeWidth: 1.4 });
      ellipse(p[0], p[1], 1.8, 2.2, furniture);
    };
    if (!cl)
      P([Q(0.1, 1.02), Q(1.0, 1.02), Q(1.04, 1.38), Q(0.06, 1.38)], ink.light, { opacity: 0.1 });
    P(
      [Q(x0, y1, zb), Q(x1, y1, zb), Q(x1, y1, zm), Q(x0, y1, zm)],
      cream && !cl ? ink.stripeOnCream : SL,
      edge,
    );
    P([Q(x0, y1, zm), Q(x1, y1, zm), Q(xs, y1, zt), Q(x0, y1, zt)], own, edge);
    P(
      [Q(x1, y1, zb), Q(x1, y0, zb), Q(x1, y0, zm), Q(x1, y1, zm)],
      cream && !cl ? ink.stripeOnCreamRight : SR,
      edge,
    );
    P([Q(x1, y1, zm), Q(x1, y0, zm), Q(xs, y0, zt), Q(xs, y1, zt)], s1R, edge);
    P([Q(x0, y0, zt), Q(xs, y0, zt), Q(xs, y1, zt), Q(x0, y1, zt)], WT, edge);
    // Windscreen, headlights.
    const wp = (t: number, u: number) =>
      Q(x1 + (xs - x1) * t, y1 + (y0 - y1) * u, zm + (zt - zm) * t);
    P([wp(0.1, 0.1), wp(0.1, 0.9), wp(0.85, 0.9), wp(0.85, 0.1)], cl ? ink.windowClosed : BG);
    if (!cl)
      P([wp(0.2, 0.2), wp(0.2, 0.42), wp(0.75, 0.32), wp(0.75, 0.16)], ink.furniture, {
        opacity: 0.6,
      });
    for (const u of [0.18, 0.82]) {
      const p = Q(x1, y1 + (y0 - y1) * u, 11);
      ellipse(p[0], p[1], 1.8, 2.3, up);
    }
    // Serving hatch, counter and barista.
    const hatch = (x: number, z: number) => Q(x, y1, z);
    P([hatch(0.16, 29), hatch(0.92, 29), hatch(0.92, 15), hatch(0.16, 15)], BG);
    P([hatch(0.18, 28), hatch(0.9, 28), hatch(0.9, 16), hatch(0.18, 16)], win);
    if (!cl) person(hatch(0.5, 16), 3.6, 2.5, 2.6, 7, 2.2);
    P([Q(0.14, 1.0, 15), Q(0.94, 1.0, 15), Q(0.94, 1.1, 15), Q(0.14, 1.1, 15)], up, edge);
    awning(
      { x0: 0.14, x1: 0.94, y1: 1.0, y0: 0.46, z0: 0, L: (u, z) => Q(0.14 + u * 0.8, 1.0, z) },
      33,
      6,
      'L',
      0.3,
      -3,
    );
    wheel(0.24);
    wheel(1.08);
    cup(Q(0.55, 0.73, zt), 0.95);
    stool(Q(0.34, 1.32));
    stool(Q(0.62, 1.32));
  }
  return out;
}

/** The lot under every café. */
export const lotShape: IconShape = {
  d: LOT,
  fill: ink.lot,
  stroke: ink.lotEdge,
  strokeWidth: 1,
  round: true,
};

/** The focus ring in a status colour; grey when the café is closed. */
export function focusRingShape(sign: string, closed: boolean): IconShape {
  return {
    d: FOCUS_RING,
    stroke: closed ? colors.textMuted : sign,
    strokeWidth: 1.6,
    dash: [4, 4],
  };
}

export const rewardSparkleShape: IconShape = { d: REWARD_SPARKLE, fill: colors.pink };

/**
 * A flat dark copy of a drawing, laid under a café shown at 50% so the streets and buildings
 * behind it never show through (gen.js, cafe8). Faint light on the ground is left out.
 */
export function silhouette(shapes: readonly IconShape[]): IconShape[] {
  return shapes
    .filter((s) => (s.opacity ?? 1) >= 0.2)
    .map((s) => ({
      ...s,
      fill: s.fill ? ink.night : undefined,
      stroke: s.stroke ? ink.night : undefined,
    }));
}
