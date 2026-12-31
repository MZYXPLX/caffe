// Where the bubbles of friends at a café stand on the map (5.16, 9.5 to 9.10): beside its door, at the
// height of the street. Plain numbers and nothing that moves with the map or the sheet: which side they
// are on is settled by the columns and the names, so a sheet that gets taller never sends them across.
import { BUTTONS_WIDE } from './scroll';

/** One bubble, its middle at the door, from the point where the café stands. A second is behind it. */
export const BUBBLE = { width: 36, height: 44, side: 24, top: -32, next: 32 } as const;
/** Clear of the map's edge, of a name and of the two buttons. */
const EDGE = 8;
const CLEAR = 4;
const BUTTONS_CLEAR = 12;
/** So far up, a bubble ends over the top of the name in front of it. */
const RAISED = 24;

/** From where to where the name and the marks of the café in front reach across the map. */
export type Span = { from: number; to: number };

export type BubblePlace = {
  /** Where the bubbles begin across the map. */
  left: number;
  /** All of them together. */
  wide: number;
  /** On the left of the café: the first one is still the nearest to the door. */
  mirrored: boolean;
  /** How far up they are, over the name in front. */
  up: number;
  /** How far across they go while they pass the two buttons on the map; 0 for the most. */
  aside: number;
};

/**
 * To the right of the door, as the boards have them; to the left when that would leave the map or touch
 * the name in front of the café; and over that name when neither side is free.
 */
export function bubblePlace(
  x: number,
  width: number,
  count: 1 | 2,
  front: Span | null,
  buttons: boolean,
): BubblePlace {
  const wide = count === 2 ? BUBBLE.next + BUBBLE.width : BUBBLE.width;
  const right = x + BUBBLE.side;
  const left = x - BUBBLE.side - wide;
  const fits = (at: number) => at >= EDGE && at + wide <= width - EDGE;
  const free = (at: number) =>
    fits(at) && (!front || at + wide + CLEAR <= front.from || at >= front.to + CLEAR);
  const mirrored = free(right) ? false : free(left) ? true : !fits(right);
  const at = mirrored ? left : right;
  const under = at + wide - (width - BUTTONS_WIDE);
  const clear = -(under + BUTTONS_CLEAR);
  const aside =
    !buttons || mirrored || under <= 0 ? 0 : free(left) ? Math.min(left - right, clear) : clear;
  return { left: at, wide, mirrored, up: free(at) ? 0 : RAISED, aside };
}
