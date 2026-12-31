// The scroll-up map's geometry and moves (D57, canvas Explore and the map guide): one café per
// row, rows 96px apart, the front row in focus, and how a swipe and the ends behave.
// Worklets, so the map can run them on the UI thread; plain numbers, so tests can run them too.
import { mapMotion, rubberBand } from '../../theme/motion';
import { stretch } from '../motion';

/** Rows are two grid steps apart; every hut is this wide (map guide, "One café per row"). */
export const ROW = mapMotion.rowStep;
/** Grid columns are this far apart. */
export const COLUMN = 96;
/** Four columns of cafés from this width, three below it (canvas 3f). */
export const FOUR_COLUMNS_FROM = 384;
/** Swiping up this far past the nearest café shows the wrong-way hint. */
export const WRONG_WAY = 0.15;
/** The hint stays until the map has moved this far up. */
export const HINT_GONE = 0.5;

/** The front row's ground at the least this far above the bottom of the map (5.1). */
export const FRONT_LOWEST = 226;
/** The front row's ground stays this far above the box over the map (5.14, 5.15). */
export const FRONT_OVER_CARD = 46;
/** With the sheet up, the front row's ground sits this far above it (canvas 4a). */
export const FRONT_OVER_SHEET = 30;
/** Room above the front row for its label and community marks. */
export const FRONT_HIGHEST = 160;

/** Each row steps across the columns; two rows next to each other never share one. */
const STEPS_FOUR = [1, 2, 0, 3, 1, 2, 3, 0, 2, 1];
const STEPS_THREE = [1, 2, 0, 2, 1, 2, 0, 1, 2, 1];

/** Where the columns stand across the map, centred: four from 384px wide, three below. */
export function columns(width: number): number[] {
  const count = width >= FOUR_COLUMNS_FROM ? 4 : 3;
  const left = Math.round((width - (count - 1) * COLUMN) / 2);
  return Array.from({ length: count }, (_, k) => left + k * COLUMN);
}

/**
 * The column a row's café stands in. The board's ten rows first; each further ten shift one
 * column over, so the last row of one ten and the first of the next never share a column.
 */
export function columnAt(row: number, cols: number[]): number {
  'worklet';
  const steps = cols.length === 4 ? STEPS_FOUR : STEPS_THREE;
  const lap = Math.floor(row / steps.length);
  return cols[(steps[row % steps.length]! + lap) % cols.length]!;
}

/** Where a row stands across while it moves between two places, as a filter closes the rows up. */
export function columnBetween(slot: number, cols: number[]): number {
  'worklet';
  const low = Math.floor(slot);
  const from = columnAt(Math.max(0, low), cols);
  const to = columnAt(Math.max(0, Math.ceil(slot)), cols);
  return from + (to - from) * (slot - low);
}

/**
 * With large text, and on a short map, the front row's ground may stand this high: room for its label only;
 * its marks move beside the label (5.11).
 */
export const FRONT_HIGHEST_LARGE = 112;

/** Where the box leaves the room, it comes down this far for its marks: they then stand right on the name. */
const FRONT_WITH_MARKS = 140;

/**
 * Where the front row stands: above the card, or just above the sheet while it is up. With large
 * text the card is taller, so the café sits just above it as it does over the sheet (5.11). On a short map
 * it goes up as far as it has to, so that what lies over the map does not cover it.
 */
export function frontRow(
  mapHeight: number,
  covered: number,
  sheetUp: boolean,
  largeText = false,
): number {
  const over = largeText ? FRONT_OVER_SHEET : FRONT_OVER_CARD;
  const front = sheetUp
    ? mapHeight - covered - FRONT_OVER_SHEET
    : mapHeight - Math.max(FRONT_LOWEST, covered + over);
  const clear = Math.round(mapHeight - covered - FRONT_OVER_SHEET);
  const highest = largeText
    ? FRONT_HIGHEST_LARGE
    : Math.max(FRONT_HIGHEST_LARGE, Math.min(FRONT_HIGHEST, clear));
  const marks = sheetUp ? 0 : Math.min(FRONT_WITH_MARKS, clear);
  return Math.max(highest, marks, Math.round(front));
}

/** The ground of the row in `slot` when the map is at `pos`: further rows sit higher. */
export function rowGround(front: number, slot: number, pos: number): number {
  'worklet';
  return front - (slot - pos) * ROW;
}

/**
 * How strongly a row's label shows: at full strength out of focus (only the building drops to
 * half), fading only as the row passes the front or nears the top edge.
 */
export function labelStrength(ground: number, slot: number, pos: number, height: number): number {
  'worklet';
  if (ground < -60 || ground > height - 14) return 0;
  const d = slot - pos;
  const passing = d < 0 ? Math.max(0, 1 + d * 1.4) : 1;
  const edge = ground < 70 ? Math.min(1, Math.max(0, (ground + 30) / 100)) : 1;
  return passing * edge;
}

/** A name's top, the stem of the marks over it and a mark, above the ground of a café (canvas Explore). */
export const LABEL_TOP = 104;
export const STEM = 12;
export const MARK = 32;
/** The marks' top stands this far above the ground, over the name and their stem. */
export const MARKS_ABOVE = LABEL_TOP + STEM + MARK;
/** Marks closer than this to the top of the map give way, and go beside the name over this many px. */
const MARKS_ROOM = 8;
/** On a short phone they stay over the name for as long as they fit there at all. */
export const MARKS_ROOM_SHORT = 2;
const BESIDE_OVER = 24;
/** They are all the way across by this much of it, and only then drop to the name's level. */
const ACROSS_BY = 0.25;

/**
 * Where a café's community marks stand near the top of the map, or the end of "Location is off". First
 * they come `down` their stem, in px, until it is gone. With no room over the name even then they go
 * `across`, 0 to 1, clear of its end, and `drop`, 0 to 1, to its level: so there is never a stem with
 * nothing on it.
 *
 * `side` is where the café stood as the sheet came up, and `ground` where it stands now: a sheet that
 * only gets taller or shorter does not send them to the other side (8.16).
 *
 * `room` is what they keep free over them. `beside` is 1 where those of the front row have no room over
 * their name (`marksFit`): then they are beside it wherever the front row rests, and never half way.
 */
export function marksAt(
  ground: number,
  side: number,
  banner: number,
  room = MARKS_ROOM,
  beside = 0,
): { down: number; across: number; drop: number } {
  'worklet';
  const amount = Math.min(
    1,
    Math.max(0, (room - STEM - (side - MARKS_ABOVE - banner)) / BESIDE_OVER + beside),
  );
  if (amount === 0) {
    const short = room - (ground - MARKS_ABOVE - banner);
    return { down: Math.min(STEM, Math.max(0, short)), across: 0, drop: 0 };
  }
  return {
    down: STEM,
    across: Math.min(1, amount / ACROSS_BY),
    drop: Math.max(0, (amount - ACROSS_BY) / (1 - ACROSS_BY)),
  };
}

/** Whether the marks of a café that stands at `ground` fit over its name on a short phone, right on it. */
export const marksFit = (ground: number, banner: number) =>
  ground - MARKS_ABOVE - banner + STEM >= MARKS_ROOM_SHORT;

/** A name fades out over this many px as it goes under "Location is off". */
const UNDER_BANNER = 12;

/**
 * How much of a name shows near the top: none of one that would be cut by the edge of the map, or that
 * is under "Location is off", which reaches `banner` px down it (5.9). 0 is no banner.
 */
export function clearOfBanner(top: number, banner: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (top - banner) / UNDER_BANNER + 1));
}

/** The two buttons on the map (5.1): how far in from its right edge, and how tall. */
export const BUTTONS_WIDE = 104;
export const BUTTONS_TALL = 48;
/** A name stands this clear of them, and slides aside over this many px on its way past. */
const BUTTONS_CLEAR = 12;
const SLIDE_OVER = 24;

/** From the middle of a café to the side of the widest building. */
export const CAFE_HALF = 40;

/** Whether a café that stands `x` px across the map passes behind the two buttons. */
export const passesButtons = (x: number, width: number) => x + CAFE_HALF > width - BUTTONS_WIDE;

/**
 * How much of a café that passes behind the buttons shows: nothing until its name does, so that no roof
 * without a name stands behind them (5.1).
 */
export function namedAmount(ground: number, banner: number): number {
  'worklet';
  return clearOfBanner(ground - LABEL_TOP, banner);
}

/** How far a name has slid aside for the buttons, 0 to 1. `buttons`: their top, -1 for none. */
export function asideAmount(top: number, tall: number, buttons: number): number {
  'worklet';
  if (buttons < 0) return 0;
  const apart = Math.max(buttons - (top + tall), top - (buttons + BUTTONS_TALL));
  return Math.min(1, Math.max(0, 1 - apart / SLIDE_OVER));
}

/** Where the room for a name ends beside the buttons. */
export const besideButtons = (width: number) => {
  'worklet';
  return width - BUTTONS_WIDE - BUTTONS_CLEAR;
};

/** How far left a name goes to stand clear of the buttons, never past the map's own edge. */
export function asideShift(left: number, wide: number, width: number, edge: number): number {
  'worklet';
  const over = left + wide - besideButtons(width);
  return over <= 0 ? 0 : -Math.max(0, Math.min(over, left - edge));
}

/** Where a name, or the marks over it, begins across the map: over its café, and inside the map's edges. */
export function nameLeft(x: number, wide: number, width: number, edge: number): number {
  'worklet';
  return Math.min(Math.max(x - wide / 2, edge), width - edge - wide);
}

/**
 * How far a name is from where it was drawn, over its café's new column `x`, while the café slides there and
 * stands at `here`: inside the map's edges all the way. With the new column's place from the start, the name
 * jumped away from its café as a filter went on.
 */
export function keptInside(
  here: number,
  x: number,
  wide: number,
  width: number,
  edge: number,
): number {
  'worklet';
  if (here === x) return 0;
  return nameLeft(here, wide, width, edge) - here - (nameLeft(x, wide, width, edge) - x);
}

/**
 * How strongly a row shows: the front row in full, the rest at half; a row passing the front
 * fades out under the card, and rows near the top edge fade in as they arrive.
 */
export function rowStrength(ground: number, slot: number, pos: number, height: number): number {
  'worklet';
  const d = slot - pos;
  return (1 - 0.5 * Math.min(1, Math.abs(d))) * labelStrength(ground, slot, pos, height);
}

/**
 * How strongly a row's community marks show: tonight's at full strength even out of focus (D67),
 * fading only as the row passes the front or nears the top edge; later ones as the row does.
 */
export function markStrength(
  ground: number,
  slot: number,
  pos: number,
  height: number,
  tonight: boolean,
): number {
  'worklet';
  return tonight
    ? labelStrength(ground, slot, pos, height)
    : rowStrength(ground, slot, pos, height);
}

/**
 * Where a finger has the map past an end: it stretches at 35% of the finger, at most half a row,
 * unless motion is reduced. Only a swipe the wrong way at an end moves the map with the finger.
 */
export function dragTo(start: number, dy: number, last: number, reduced: boolean): number {
  'worklet';
  const raw = start + dy / ROW;
  if (raw < 0) return reduced ? 0 : -stretch(-raw, rubberBand.map, rubberBand.mapMaxRows);
  if (raw > last) {
    return reduced ? last : last + stretch(raw - last, rubberBand.map, rubberBand.mapMaxRows);
  }
  return raw;
}

/** Where a stretch starts from, so that a map caught while it moves goes on from where it is: no jump. */
export function stretchFrom(pos: number, dy: number, last: number): number {
  'worklet';
  const { map } = rubberBand;
  const raw = pos < 0 ? pos / map : pos > last ? last + (pos - last) / map : pos;
  return raw - dy / ROW;
}

/** Swiping up at the nearest café: the map stretches and the hint shows. */
export function isWrongWay(start: number, dy: number): boolean {
  'worklet';
  return start + dy / ROW < -WRONG_WAY;
}

/** A swipe moves the map one café once the finger has gone this far (owner, 18 Dec 2026). */
export const SWIPE_STEP = 12;

/** Whether a swipe from `from` pushes past an end: up at the nearest café, down at the furthest. */
export function pastEnd(from: number, dy: number, last: number): boolean {
  'worklet';
  return (dy < 0 && from <= 0) || (dy > 0 && from >= last);
}

/**
 * The café a swipe takes the map to: exactly one on from `from` once the finger has gone 12px,
 * however long or fast the swipe, never past the ends. Until then, `from`.
 */
export function swipeTo(from: number, dy: number, last: number): number {
  'worklet';
  if (Math.abs(dy) < SWIPE_STEP) return from;
  return Math.min(last, Math.max(0, from + Math.sign(dy)));
}
