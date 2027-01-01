// How each part of the box, the sheet and the full page goes along with the café's surface. A part that is at
// two of them (the name, the rating, a button) is drawn at both and travels between its two places, and one of
// the two shows. A part that is at one of them rides with the name and fades: out in the first half of the way,
// in during the second, a little lower than it ends. Every place is what the phone laid out, on the screen.
import { cafeSurface as motion } from '../../theme/motion';
import { comes, mix } from './move';

export type End = 'box' | 'sheet' | 'page';
export type Spot = { x: number; y: number; w: number; h: number };
/** By what holds it and its name: "sheet name". What is not laid out yet is not here. */
export type Spots = Readonly<Record<string, Spot | undefined>>;

/** The edges of the surface at each of the three, and what it leaves at the sides of the map. */
export type Grounds = {
  box: { top: number; bottom: number };
  sheet: { top: number; bottom: number };
  page: { top: number; bottom: number };
  side: number;
  width: number;
  radius: number;
};

export type Look = {
  opacity: number;
  transform: [{ translateX: number }, { translateY: number }, { scaleX: number }];
};

/** One object while nothing moves, so nothing is sent. */
const STILL: Look['transform'] = [{ translateX: 0 }, { translateY: 0 }, { scaleX: 1 }];
export const RESTS: Look = { opacity: 1, transform: STILL };
export const GONE: Look = { opacity: 0, transform: STILL };

/** The surface itself at a place between the three. */
export function groundAt(place: number, { box, sheet, page, side, width, radius }: Grounds) {
  'worklet';
  if (place <= 1) {
    return {
      top: mix(box.top, sheet.top, place),
      bottom: mix(box.bottom, sheet.bottom, place),
      wide: width - 2 * side,
      radius,
      night: 0,
    };
  }
  const on = place - 1;
  return {
    top: mix(sheet.top, page.top, on),
    bottom: mix(sheet.bottom, page.bottom, on),
    wide: mix(width - 2 * side, width, on),
    radius: radius * (1 - on),
    night: comes(on, motion.toPage.toNight),
  };
}

const moved = (opacity: number, x: number, y: number, scaleX = 1): Look => {
  'worklet';
  if (opacity <= 0) return GONE;
  return { opacity, transform: [{ translateX: x }, { translateY: y }, { scaleX }] };
};

/**
 * How much of the upper copy shows. Two that look the same change places as they leave the lower one, where no eye
 * can tell: what scrolls would cut the lower copy as it goes up. A button, which is not as wide at both, changes
 * half way; and two of another height, such as a rating that takes two lines on one of them, fade. The second line
 * of an upper one waits until what stood there is going.
 */
function handsOver(share: number, one: Spot, other: Spot, wider: boolean): number {
  'worklet';
  if (Math.abs(one.h - other.h) >= 1)
    return comes(share, other.h > one.h ? [0.35, 0.65] : [0.1, 0.5]);
  return share > (wider ? 0.5 : 0) ? 1 : 0;
}

/** Whether a part is beside the name at one end and under it at the other: it would cross the name on its way. */
function crosses(one: Spot, other: Spot, name?: Spot, otherName?: Spot): boolean {
  'worklet';
  return !!name && !!otherName && one.y < name.y + name.h !== other.y < otherName.y + otherName.h;
}

/** A line that leaves in less of the way than this is not seen leaving: it jumps. */
const SOONEST = 0.08;

/**
 * How far on the way to the page the lowest line of the sheet would meet the buttons under it: on a short phone the
 * page begins lower, and the lines ride down further than the buttons do. 1 where they never meet.
 */
function meetsButtons(spots: Spots, down: number): number {
  'worklet';
  const line = spots['sheet last'];
  const button = spots['sheet main'];
  const onPage = spots['page main'];
  if (!line || !button || !onPage) return 1;
  const nearer = down - (onPage.y - button.y);
  if (nearer <= 0) return 1;
  return Math.min(1, Math.max(SOONEST, (button.y - line.y - line.h) / nearer));
}
/** From its own place towards the other one. `wider`: it takes on the other's width too. */
function towards(mine: Spot, other: Spot, share: number, opacity: number, wider: boolean): Look {
  'worklet';
  const y = (other.y - mine.y) * share;
  if (!wider) return moved(opacity, (other.x - mine.x) * share, y);
  const x = (other.x + other.w / 2 - mine.x - mine.w / 2) * share;
  return moved(opacity, x, y, mix(mine.w, other.w, share) / mine.w);
}

export type PartOf = {
  end: End;
  /** What it is called at the other end, for a part that is at both. */
  name?: string;
  /** Its two copies differ in width: a button. */
  wider?: boolean;
};

/** A spring swings a little past the sheet: until it is laid out, what comes from the box stays for that too. */
const PAST_STOP = 1.05;

/**
 * A part at a place. `first` is the place of the lines that leave, `own` that of its own group. `pairs`: the box
 * and the sheet are of one café, else their names are two. `arrived`: 0 until the sheet is laid out, then up to 1. A
 * tap does not wait for it: what both have stays from the box until then, and the lines only the sheet has fade in.
 */
export function partLook(
  { end, name, wider = false }: PartOf,
  place: number,
  first: number,
  own: number,
  spots: Spots,
  grounds: Grounds,
  pairs: boolean,
  arrived = 1,
): Look {
  'worklet';
  const there = (which: End) => (name === undefined ? undefined : spots[which + ' ' + name]);
  const names = {
    box: pairs ? spots['box name'] : undefined,
    sheet: spots['sheet name'],
    page: spots['page name'],
  };
  const rides = names.box && names.sheet;
  const toSheet = rides ? names.sheet!.y - names.box!.y : grounds.sheet.top - grounds.box.top;
  const across = rides ? names.sheet!.x - names.box!.x : 0;

  if (end === 'box') {
    if (place <= 0) return RESTS;
    if (arrived === 0 && pairs && name !== undefined && place <= PAST_STOP) {
      return moved(1, across * place, toSheet * place);
    }
    if (place >= 1) return GONE;
    const mine = there('box');
    const other = pairs || name === 'handle' ? there('sheet') : undefined;
    if (mine && other) {
      return towards(mine, other, place, 1 - handsOver(place, mine, other, wider), wider);
    }
    return moved(1 - comes(first, motion.toSheet.boxOut), across * place, toSheet * place);
  }

  if (end === 'sheet') {
    if (place <= 0) return GONE;
    if (arrived === 0 && place <= PAST_STOP) return GONE;
    if (place === 1 && own === 1 && arrived === 1) return RESTS;
    const mine = there('sheet');
    if (place <= 1) {
      const other = pairs || name === 'handle' ? there('box') : undefined;
      if (mine && other) {
        return towards(mine, other, 1 - place, handsOver(place, other, mine, wider), wider);
      }
      const come = comes(own, motion.toSheet.linesIn);
      const lower = motion.lineRise * (1 - come);
      return moved(come * arrived, across * (place - 1), toSheet * (place - 1) + lower);
    }
    const on = place - 1;
    if (name === 'handle') {
      const up = groundAt(place, grounds).top - grounds.sheet.top;
      return moved(1 - comes(on, motion.toPage.handleOut), 0, up);
    }
    const other = there('page');
    if (mine && other && !crosses(mine, other, names.sheet, names.page)) {
      return towards(mine, other, on, on >= 1 ? 0 : 1 - handsOver(on, mine, other, wider), wider);
    }
    const goes = names.sheet && names.page;
    const x = goes ? names.page!.x - names.sheet!.x : 0;
    const y = goes ? names.page!.y - names.sheet!.y : grounds.page.top - grounds.sheet.top;
    const left = Math.min(
      1 - comes(first - 1, motion.toPage.linesOut),
      1 - comes(on, [0, meetsButtons(spots, y)]),
    );
    return moved(on >= 1 ? 0 : left * arrived, x * on, y * on);
  }

  if (place <= 1) return GONE;
  if (place >= 2 && own >= 2) return RESTS;
  const on = place - 1;
  const mine = there('page');
  const other = there('sheet');
  if (mine && other && !crosses(mine, other, names.page, names.sheet)) {
    return towards(mine, other, 1 - on, on >= 1 ? 1 : handsOver(on, other, mine, wider), wider);
  }
  // The new lines come up with the rating, never across it.
  const by = spots['page rating'] && spots['sheet rating'] ? 'rating' : 'name';
  const from = spots['sheet ' + by];
  const to = spots['page ' + by];
  const x = from && to ? from.x - to.x : 0;
  const y = from && to ? from.y - to.y : grounds.sheet.top - grounds.page.top;
  const come = comes(own - 1, motion.toPage.linesIn);
  const lower = motion.lineRise * (1 - come);
  return moved(come, x * (1 - on), y * (1 - on) + lower);
}

/**
 * The map as a picture that is moved and enlarged round the café in front, until it stands as the full page
 * draws it. `from` is where the café stands over the sheet, `to` where it stands on the page, both on the
 * screen; `left` and `top` are where what moves begins.
 */
export type Camera = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  zoom: number;
};

/**
 * Whether the map's streets would end inside the screen on the way: those of a café that stands at one side, as it
 * comes to the middle. The page's picture is wide enough from the start, and comes sooner then.
 */
export function endsShort({ from, to, zoom }: Camera, width: number): boolean {
  'worklet';
  return to.x - zoom * from.x > 1 || to.x + zoom * (width - from.x) < width - 1;
}

/**
 * How far the bubbles of who is there are from their place on the page. On the map they begin at `bubble`: across
 * the screen, and down from where the café stands.
 */
export function bubbleAt(
  map: number,
  bubble: { x: number; y: number },
  { from }: Camera,
  there: { left: number; top: number },
) {
  'worklet';
  const on = Math.max(0, map - 1);
  return {
    x: mix(bubble.x - there.left, 0, on),
    y: mix(from.y + bubble.y - there.top, 0, on),
  };
}

export function cameraAt(map: number, { from, to, zoom }: Camera, top: number, drawnAt = 1) {
  'worklet';
  const on = Math.max(0, map - 1);
  const scale = mix(1, zoom, on) / drawnAt;
  const at = drawnAt === 1 ? from : to;
  const x = mix(from.x, to.x, on) - scale * at.x;
  const y = mix(from.y, to.y, on) - top - scale * (at.y - top);
  return { x, y, scale };
}
