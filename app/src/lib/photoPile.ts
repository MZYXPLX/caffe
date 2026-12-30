// A pile of up to three polaroids on a person's page (7.12, 7.34): where each one lies, and how the one
// in front goes to the back. One clock runs a whole move, so a new touch can end it at once, and every
// place is worked out from it on the UI thread. Pure.
import { duration } from '../theme/motion';
import { ease } from './motion';

/** Past this a slow swipe sends the photo to the back: small on the page, or opened. */
export const SWIPE = { small: 48, opened: 90 } as const;
/** Down this far, an opened photo goes back into its pile. */
export const PULL_CLOSES = 100;

/** The front one slides out, then goes behind the others, which have come forward meanwhile. */
const OUT_MS = duration.fast;
const FORWARD_MS = duration.standard;
export const MOVE_MS = OUT_MS + FORWARD_MS;

type Spot = readonly [x: number, y: number, turn: number];
/** On a pile 204 wide, front to back. The Activities pile is the mirror of the Coffee one. */
const SMALL: readonly Spot[] = [
  [-19, 4, -1.5],
  [-4, -2, -6.5],
  [5, -4, 8.5],
];
/** Opened, 318 wide: the front one lies straight. */
const OPENED: readonly Spot[] = [
  [0, 0, 0],
  [3, 4, 4],
  [-4, 2, -5],
];
const SMALL_WIDE = 204;
const OPENED_WIDE = 318;
/** The further back, the darker: how much of the page's black lies over it. */
const SHADE = [0, 0.09, 0.18] as const;

export type PileMove = {
  /** Which photo is in front. The rest follow it in order. */
  front: number;
  /** How far a finger holds the front one from its place. */
  drag: number;
  /** Which way the front one is leaving. 0: nothing moves. */
  leaving: -1 | 0 | 1;
  /** Where the finger let go of it. */
  from: number;
  /** Milliseconds into the move. */
  clock: number;
};

const mix = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};

/** Where a place in the pile is, on its way from the small pile (0) to the opened one (1). */
function spotAt(
  rank: number,
  side: 1 | -1,
  width: number,
  opened: number,
): [number, number, number] {
  'worklet';
  const small = SMALL[Math.min(rank, SMALL.length - 1)]!;
  const large = OPENED[Math.min(rank, OPENED.length - 1)]!;
  const s = width / SMALL_WIDE;
  const l = width / OPENED_WIDE;
  return [
    mix(small[0] * side * s, large[0] * l, opened),
    mix(small[1] * s, large[1] * l, opened),
    mix(small[2] * side, large[2], opened),
  ];
}

const shadeAt = (rank: number) => {
  'worklet';
  return SHADE[Math.min(rank, SHADE.length - 1)]!;
};

/** The one behind the front one, whichever way it is swiped: a pile goes round. */
export const nextFront = (front: number, count: number) => {
  'worklet';
  return count < 2 ? 0 : (front + 1) % count;
};

/** Where photo `at` of `count` lies: its place from the middle, its turn, its depth and its shade. */
export function cardAt(
  at: number,
  count: number,
  move: PileMove,
  look: { side: 1 | -1; width: number; opened: number },
) {
  'worklet';
  const { side, width, opened } = look;
  const rank = (at - (move.front % count) + count) % count;
  const [x, y, turn] = spotAt(rank, side, width, opened);
  if (rank === 0) {
    if (move.leaving === 0) {
      return {
        x: x + move.drag,
        y,
        turn: turn + move.drag * 0.04,
        depth: count,
        shade: 0,
        front: 1,
      };
    }
    const outX = x + move.leaving * width * 1.02;
    const outTurn = turn + move.leaving * 9;
    if (move.clock < OUT_MS) {
      const t = ease.out(move.clock / OUT_MS);
      return {
        x: mix(x + move.from, outX, t),
        y,
        turn: mix(turn + move.from * 0.04, outTurn, t),
        depth: count,
        shade: 0,
        front: 1 - t,
      };
    }
    const t = ease.out(Math.min(1, (move.clock - OUT_MS) / FORWARD_MS));
    const [lastX, lastY, lastTurn] = spotAt(count - 1, side, width, opened);
    return {
      x: mix(outX, lastX, t),
      y: mix(y, lastY, t),
      turn: mix(outTurn, lastTurn, t),
      depth: 0,
      shade: mix(0, shadeAt(count - 1), t),
      front: 0,
    };
  }
  const depth = count - rank;
  if (move.leaving === 0) return { x, y, turn, depth, shade: shadeAt(rank), front: 0 };
  const t = ease.out(Math.min(1, move.clock / FORWARD_MS));
  const [toX, toY, toTurn] = spotAt(rank - 1, side, width, opened);
  return {
    x: mix(x, toX, t),
    y: mix(y, toY, t),
    turn: mix(turn, toTurn, t),
    depth,
    shade: mix(shadeAt(rank), shadeAt(rank - 1), t),
    front: rank === 1 ? t : 0,
  };
}

/** Whether letting go here sends the front one to the back. A flick does, however short. */
export function goesRound(dx: number, velocityX: number, enough: number, flick: number): boolean {
  'worklet';
  return Math.abs(dx) > enough || Math.abs(velocityX) > flick;
}
