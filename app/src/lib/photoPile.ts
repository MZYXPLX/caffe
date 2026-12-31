// A pile of up to three polaroids on a person's page (7.12, 7.34): where each one lies, and how the one
// in front goes to the back. Every photo has a way of its own, from where it is to where it goes. So a
// second swipe takes hold of the next photo while the last one still glides to its place: what does not
// change its goal goes on undisturbed, and what does sets off from wherever it is. Pure.
import { duration } from '../theme/motion';

/** Past this a slow swipe sends the photo to the back: small on the page, or opened. */
export const SWIPE = { small: 48, opened: 90 } as const;
/** Down this far, an opened photo goes back into its pile. */
export const PULL_CLOSES = 100;

/** The front one slides out. */
export const OUT_MS = duration.fast;
/** The others come forward meanwhile, and then it glides to its place behind them. */
export const FORWARD_MS = duration.standard;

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
/** The further back, the greyer its paper: from white, 0, to `PAPER_BEHIND`, 1. */
const SHADE = [0, 0.5, 1] as const;

/**
 * A place, on a small pile and an opened one alike: how much of each of the three spots is in it, how far
 * out to a side it is (-1 to 1), and how many points a finger took it.
 */
export type Place = readonly [
  first: number,
  second: number,
  third: number,
  out: number,
  finger: number,
];

/** One photo's way. How far along it is comes from two clocks, one for the place and one for the paper. */
export type Way = {
  from: Place;
  to: Place;
  /** Its paper, 0 to 1. */
  paperFrom: number;
  paperTo: number;
};

const mix = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};

/** The place of a photo that rests, counted from the front. */
export function spot(rank: number): Place {
  'worklet';
  return [rank === 0 ? 1 : 0, rank === 1 ? 1 : 0, rank > 1 ? 1 : 0, 0, 0];
}

/** The front one, out to this side. */
export function outTo(side: -1 | 1): Place {
  'worklet';
  return [1, 0, 0, side, 0];
}

export const shadeAt = (rank: number) => {
  'worklet';
  return SHADE[Math.min(rank, SHADE.length - 1)]!;
};

/** A photo that is where it belongs. */
export function atRest(rank: number): Way {
  'worklet';
  const paper = shadeAt(rank);
  return { from: spot(rank), to: spot(rank), paperFrom: paper, paperTo: paper };
}

/** The front one in the hand, `finger` points from its spot. */
export function inHand(finger: number): Way {
  'worklet';
  const place: Place = [1, 0, 0, 0, finger];
  return { from: place, to: place, paperFrom: 0, paperTo: 0 };
}

/** Where it is once this much of its way is behind it, 0 to 1. On a spring it may be a little past 1. */
export function placeOn({ from, to }: Way, moved: number): Place {
  'worklet';
  const at = (k: 0 | 1 | 2 | 3 | 4) => mix(from[k], to[k], moved);
  return [at(0), at(1), at(2), at(3), at(4)];
}

export function paperOn({ paperFrom, paperTo }: Way, faded: number): number {
  'worklet';
  return mix(paperFrom, paperTo, faded);
}

/** Another way, from wherever it is now. */
export function goingTo(way: Way, moved: number, faded: number, to: Place, paperTo: number): Way {
  'worklet';
  return { from: placeOn(way, moved), to, paperFrom: paperOn(way, faded), paperTo };
}

/** How far behind the front one photo `at` is, in a pile that goes round. */
export const rankOf = (at: number, front: number, count: number) => {
  'worklet';
  return (at - (front % count) + count) % count;
};

/** The one behind the front one, whichever way it is swiped: a pile goes round. */
export const nextFront = (front: number, count: number) => {
  'worklet';
  return count < 2 ? 0 : (front + 1) % count;
};

/**
 * Where a place is drawn: from the middle of the pile, and its turn. `opened`: from the small pile (0) to
 * the opened one (1).
 */
export function lies(
  place: Place,
  { side, width, opened }: { side: 1 | -1; width: number; opened: number },
) {
  'worklet';
  const [, , , out, finger] = place;
  let x = out * width * 1.02 + finger;
  let y = 0;
  let turn = out * 9 + finger * 0.04;
  for (let k = 0; k < SMALL.length; k += 1) {
    const share = place[k]!;
    const small = SMALL[k]!;
    const large = OPENED[k]!;
    x +=
      share * mix((small[0] * side * width) / SMALL_WIDE, (large[0] * width) / OPENED_WIDE, opened);
    y += share * mix((small[1] * width) / SMALL_WIDE, (large[1] * width) / OPENED_WIDE, opened);
    turn += share * mix(small[2] * side, large[2], opened);
  }
  return { x, y, turn };
}

/** Whether letting go here sends the front one to the back. A flick does, however short. */
export function goesRound(dx: number, velocityX: number, enough: number, flick: number): boolean {
  'worklet';
  return Math.abs(dx) > enough || Math.abs(velocityX) > flick;
}
