// What is going on at a café, drawn into its scene (boards 4.3 to 4.5, D65): a flag on the roof
// for a new café, string lights round the lot for a popular one, a star for top rated, people
// queueing for busy, a pink spark for a reward waiting and an amber edge for closing soon. An
// event tonight is the community's mark over the label, drawn by the map, so it adds nothing to
// the building. Never a badge stuck on. Ported from design/source/gen.js `modScene`, in the
// café's own drawing units (see draw.ts).
import { cafeInk, colors, mixColor } from '../../theme';
import { polyPath, type Building, type IconShape } from './draw';

/** The additions, in the order that decides which two show (CLAUDE.md, Café icons). */
export const ADDITIONS = ['reward', 'event', 'closing', 'busy', 'top', 'popular', 'new'] as const;
export type Addition = (typeof ADDITIONS)[number];

/** At most this many on one café. */
export const MOST_ADDITIONS = 2;

/** Where a flag (right) or a star (left) stands on each building's roof (cafes.js). */
const FLAG_AT: Record<Building, readonly [number, number]> = {
  cornerShop: [83, 49],
  kiosk: [83, 46],
  cottage: [66, 41],
  pavementCafe: [88, 49],
  gardenCafe: [73, 48],
  roofTerrace: [84, 53],
  roundCafe: [79, 52],
  coffeeVan: [80, 58],
};
const STAR_AT: Record<Building, readonly [number, number]> = {
  cornerShop: [17, 49],
  kiosk: [21, 46],
  cottage: [34, 25],
  pavementCafe: [33, 42],
  gardenCafe: [27, 48],
  roofTerrace: [16, 53],
  roundCafe: [21, 52],
  coffeeVan: [30, 47],
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const line = (x: number, y1: number, y2: number) => `M${r1(x)} ${r1(y1)}V${r1(y2)}`;

function star(cx: number, cy: number, r: number): string {
  const points: [number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    points.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return polyPath(points);
}

function circle(cx: number, cy: number, r: number): string {
  const a = `${r1(r)} ${r1(r)} 0 1 0`;
  return `M${r1(cx - r)} ${r1(cy)}A${a} ${r1(cx + r)} ${r1(cy)}A${a} ${r1(cx - r)} ${r1(cy)}Z`;
}

/** The pink spark of a reward waiting: top right, or top left when a flag stands right. */
function spark(x: number): IconShape {
  const d = `M${x} 2l2.2 6.3 6.3 2.2-6.3 2.2L${x} 19l-2.2-6.3-6.3-2.2 6.3-2.2Z`;
  return { d, fill: colors.pink };
}

function lights(): IconShape[] {
  const posts: [number, number][] = [
    [4, 88],
    [50, 111],
    [96, 88],
  ];
  const h = 15;
  const out: IconShape[] = posts.map(([x, y]) => ({
    d: line(x, y, y - h),
    stroke: colors.coffee,
    strokeWidth: 1.2,
    round: true,
  }));
  for (let k = 0; k < 2; k++) {
    const a = [posts[k]![0], posts[k]![1] - h] as const;
    const b = [posts[k + 1]![0], posts[k + 1]![1] - h] as const;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 9] as const;
    out.push({
      d: `M${a[0]} ${a[1]}Q${r1(m[0])} ${r1(m[1])} ${b[0]} ${b[1]}`,
      stroke: colors.coffee,
      strokeWidth: 1,
    });
    for (let j = 1; j <= 5; j++) {
      const t = j / 6;
      const u = 1 - t;
      const x = u * u * a[0] + 2 * u * t * m[0] + t * t * b[0];
      const y = u * u * a[1] + 2 * u * t * m[1] + t * t * b[1] + 1.4;
      out.push({ d: circle(x, y, 1.7), fill: colors.text });
    }
  }
  return out;
}

function queue(): IconShape[] {
  const out: IconShape[] = [];
  for (const [x, y] of [
    [6, 93.5],
    [15.5, 98.3],
    [25, 103],
    [34.5, 107.8],
  ] as const) {
    // A 4.8 by 7.5 body with rounded corners (radius 2.2), standing on the pavement.
    const [l, t, w, h, r] = [x - 2.4, y - 7.5, 4.8, 7.5, 2.2];
    const body =
      `M${r1(l + r)} ${r1(t)}H${r1(l + w - r)}A${r} ${r} 0 0 1 ${r1(l + w)} ${r1(t + r)}` +
      `V${r1(t + h - r)}A${r} ${r} 0 0 1 ${r1(l + w - r)} ${r1(t + h)}H${r1(l + r)}` +
      `A${r} ${r} 0 0 1 ${r1(l)} ${r1(t + h - r)}V${r1(t + r)}A${r} ${r} 0 0 1 ${r1(l + r)} ${r1(t)}Z`;
    out.push({ d: body, fill: colors.text, stroke: colors.bg, strokeWidth: 1.4, round: true });
    out.push({
      d: circle(x, y - 10.4, 2.6),
      fill: colors.text,
      stroke: colors.bg,
      strokeWidth: 1.4,
    });
  }
  return out;
}

/**
 * The shapes of a café's additions, drawn over its building, in the order given. At a closed café
 * the star and flag dim with the building, as its paint does.
 */
export function additionShapes(
  building: Building,
  additions: readonly Addition[],
  closed = false,
): IconShape[] {
  const flagged = additions.includes('new');
  const dim = (colour: string) =>
    closed ? mixColor(colour, cafeInk.closedPaintTo, cafeInk.closedPaintMix) : colour;
  const out: IconShape[] = [];
  for (const kind of additions) {
    switch (kind) {
      case 'new': {
        const [x, y] = FLAG_AT[building];
        out.push({
          d: line(x, y, y - 24),
          stroke: dim(colors.text),
          strokeWidth: 1.6,
          round: true,
        });
        out.push({
          d: polyPath([
            [x, y - 24],
            [x + 17, y - 19],
            [x, y - 14],
          ]),
          fill: dim(colors.white),
          stroke: colors.bg,
          strokeWidth: 1,
          round: true,
        });
        break;
      }
      case 'top': {
        const [x, y] = STAR_AT[building];
        out.push({ d: line(x, y, y - 9), stroke: dim(colors.text), strokeWidth: 1.4, round: true });
        out.push({
          d: star(x, y - 17, 10),
          fill: dim(colors.white),
          stroke: colors.bg,
          strokeWidth: 1,
          round: true,
        });
        break;
      }
      case 'popular':
        out.push(...lights());
        break;
      case 'busy':
        out.push(...queue());
        break;
      case 'closing':
        out.push({
          d: polyPath(
            [
              [3, 88],
              [50, 111.5],
              [97, 88],
            ],
            false,
          ),
          stroke: colors.caution,
          strokeWidth: 2,
          round: true,
        });
        break;
      case 'reward':
        out.push(spark(flagged ? 18 : 82));
        break;
      case 'event':
        // The community's mark over the label: the map draws it.
        break;
    }
  }
  return out;
}
