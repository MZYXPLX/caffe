// How the café's surface moves: the box on the map, the sheet and the full page are one surface that a finger
// takes from one to the next. The surface is on a spring, the map runs ahead of it and the lines come after it,
// one group after another. Worklets, so the phone runs them between two frames; plain numbers, so tests can too.
// A worklet keeps what it calls from the moment it is made: each stands under the ones it uses.
import { cafeSurface as motion, FLICK_SPEED, rubberBand, SHEET_GO_ON } from '../../theme/motion';
import type { SpringToken } from '../../theme/motion';

/** Where it rests: the box on the map, the sheet, the full page. A place between two is a share of the way. */
export const BOX = 0;
export const SHEET = 1;
export const PAGE = 2;
export type Stop = typeof BOX | typeof SHEET | typeof PAGE;

/** How far a finger goes from the box to the sheet, and from there to the full page, in points. */
export type Gaps = {
  toSheet: number;
  toPage: number;
  /** The start of a hangout stands on the sheet: there is no page of it to go on to. */
  noPage?: boolean;
};

/** What moves: `x` is how far up it is in points, from the box; `v` its speed in points a second. */
export type Surface = {
  x: number;
  v: number;
  /** The groups of lines, which chase it. */
  lines: number[];
  speeds: number[];
  /** Where it is going; null under a finger and at rest. */
  target: Stop | null;
  /** Whether it goes up. */
  up: boolean;
  held: boolean;
  /** The stop it rested at last. */
  rest: Stop;
  /** Something of it still moves. */
  busy: boolean;
};

const clamp = (x: number, most: number) => {
  'worklet';
  return x < 0 ? 0 : x > most ? most : x;
};

const whole = ({ toSheet, toPage }: Gaps) => {
  'worklet';
  return toSheet + toPage;
};

/** Points up from the box as a place: 0 the box, 1 the sheet, 2 the page. Never past either end. */
export function placeOf(x: number, gaps: Gaps): number {
  'worklet';
  const at = clamp(x, whole(gaps));
  return at <= gaps.toSheet ? at / gaps.toSheet : 1 + (at - gaps.toSheet) / gaps.toPage;
}

/** A place as points up from the box. */
export function pointsOf(place: number, gaps: Gaps): number {
  'worklet';
  return place <= 1 ? place * gaps.toSheet : gaps.toSheet + (place - 1) * gaps.toPage;
}

export function surfaceAt(stop: Stop, gaps: Gaps): Surface {
  'worklet';
  const x = pointsOf(stop, gaps);
  return {
    x,
    v: 0,
    lines: motion.lines.map(() => x),
    speeds: motion.lines.map(() => 0),
    target: null,
    up: true,
    held: false,
    rest: stop,
    busy: false,
  };
}

/** How far it is pulled past the box (below 0) or past the full page. */
export function pastEnds(x: number, gaps: Gaps): number {
  'worklet';
  return x - clamp(x, whole(gaps));
}

/** Where the map is while the surface is at `place`: ahead of it, and there at the same moment. */
export function mapAhead(place: number): number {
  'worklet';
  if (place >= 2) return 2;
  const leg = place >= 1 ? 1 : 0;
  return leg + 1 - Math.pow(1 - (place - leg), motion.mapLead);
}

/** The map's place: going up it never passes where the surface goes, though that bounces a little. */
export function mapPlace(surface: Surface, gaps: Gaps): number {
  'worklet';
  const place = placeOf(surface.x, gaps);
  const { target, up, held } = surface;
  return mapAhead(!held && target !== null && up && place > target ? target : place);
}

/** Between two numbers. */
export function mix(from: number, to: number, share: number): number {
  'worklet';
  return from + (to - from) * share;
}

/** How much of something has come by `share` of the way: from nothing to all of it, easing in and out. */
export function comes(share: number, [from, to]: readonly [number, number]): number {
  'worklet';
  const t = share <= from ? 0 : share >= to ? 1 : (share - from) / (to - from);
  return t * t * (3 - 2 * t);
}

/** Small steps, as the movement was made and approved with: a longer one bounces a little less. */
const STEP = 0.004;

function spring(
  x: number,
  v: number,
  to: number,
  { response, dampingRatio }: SpringToken,
  dt: number,
) {
  'worklet';
  const pull = Math.pow((2 * Math.PI) / response, 2);
  const drag = (4 * Math.PI * dampingRatio) / response;
  const count = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / count;
  for (let i = 0; i < count; i++) {
    v += (-pull * (x - to) - drag * v) * h;
    x += v * h;
  }
  return { x, v };
}

const settled = (x: number, v: number, to: number) => {
  'worklet';
  return Math.abs(x - to) < 0.25 && Math.abs(v) < 8;
};

/** The surface `dt` seconds later. It has arrived once `target` is null again and it is not held. */
export function stepSurface(before: Surface, gaps: Gaps, dt: number): Surface {
  'worklet';
  const { held, up } = before;
  let { x, v, target, rest } = before;
  let busy = false;
  if (!held && target !== null) {
    const to = pointsOf(target, gaps);
    ({ x, v } = spring(x, v, to, motion.spring, dt));
    // The full page has no bounce: it lands.
    if (settled(x, v, to) || (target === PAGE && x >= to)) {
      x = to;
      v = 0;
      rest = target;
      target = null;
    } else busy = true;
  }
  const leads = held || busy;
  const lines: number[] = [];
  const speeds: number[] = [];
  for (let i = 0; i < before.lines.length; i++) {
    const next = spring(before.lines[i]!, before.speeds[i]!, x, motion.lines[i]!, dt);
    const there = !leads && settled(next.x, next.v, x);
    if (!there) busy = true;
    lines.push(there ? x : next.x);
    speeds.push(there ? 0 : next.v);
  }
  return { x, v, lines, speeds, target, up, held, rest, busy };
}

/** Sent on its way to a stop, at a speed in points a second (up is above 0). */
export function sendTo(surface: Surface, stop: Stop, gaps: Gaps, v = surface.v): Surface {
  'worklet';
  return {
    ...surface,
    v: Math.max(-motion.topSpeed, Math.min(motion.topSpeed, v)),
    target: stop,
    up: pointsOf(stop, gaps) >= surface.x,
    held: false,
    busy: true,
  };
}

/** Under a finger that has moved `by` points up since it took hold of it at `from`: 30% past either end. */
export function pulled(surface: Surface, from: number, by: number, gaps: Gaps): Surface {
  'worklet';
  const to = from + by;
  const most = gaps.noPage ? gaps.toSheet : whole(gaps);
  const x = to < 0 ? to * rubberBand.sheet : to > most ? most + (to - most) * rubberBand.sheet : to;
  return { ...surface, x, v: 0, target: null, held: true, busy: true };
}

/** The phone tells of a moving finger once a frame, and of all that it missed at once: a frame, in ms. */
const TOLD_EVERY = 1000 / 60;
/** Slower than this the finger had all but stopped, in points a second: the phone says 0 for one that holds still. */
const STOPPED = FLICK_SPEED / 4;

/**
 * How fast a finger was as it let go. `v` is what the phone makes of it, which takes one late touch in a quick
 * flick for a finger that slows down. So a touch as short as a flick is at least as fast as all of its `way` in
 * `over` ms. That is the app's own time: where it was busy, a flick of 70 ms took it 380. `told`: how often the
 * phone told of the finger meanwhile, so the touch itself was no longer than that many frames.
 */
export function speedOf(v: number, way: number, over: number, told: number): number {
  'worklet';
  const most = (told + 1) * TOLD_EVERY;
  const long = over > motion.flickOver && Math.abs(v) >= STOPPED ? Math.min(over, most) : over;
  if (long > motion.flickOver) return v;
  const all = (way / Math.max(long, 1)) * 1000;
  return way * v >= 0 && Math.abs(all) > Math.abs(v) ? all : v;
}

function wayOn(surface: Surface, from: Stop | null, v: number, gaps: Gaps): Stop {
  'worklet';
  const place = placeOf(surface.x, gaps);
  if (from === BOX) {
    if (Math.abs(v) > FLICK_SPEED) return v > 0 ? PAGE : BOX;
    return clamp(surface.x, whole(gaps)) / whole(gaps) >= SHEET_GO_ON ? PAGE : BOX;
  }
  const near = 1e-6;
  if (Math.abs(v) > FLICK_SPEED) {
    const next = v > 0 ? Math.floor(place + near) + 1 : Math.ceil(place - near) - 1;
    return Math.min(PAGE, Math.max(BOX, next)) as Stop;
  }
  if (place >= PAGE) return PAGE;
  const under = Math.floor(place);
  const share = place - under;
  const goesOn = surface.rest <= under ? share >= SHEET_GO_ON : 1 - share < SHEET_GO_ON;
  return (goesOn ? under + 1 : under) as Stop;
}

/**
 * Where it goes as the finger lets go. A flick goes one stop on; slower, it goes on once it is past 40% of the
 * gap. From the box a pull is meant for the full page, so it ends there or at the box again, never at the sheet.
 * `from` is the stop the finger took it from, or null where it was caught on its way.
 */
export function releaseTo(surface: Surface, from: Stop | null, v: number, gaps: Gaps): Stop {
  'worklet';
  const to = wayOn(surface, from, v, gaps);
  return gaps.noPage && to === PAGE ? SHEET : to;
}

/** The same place on a phone whose gaps have changed: the box, the sheet or the text got another size. */
export function regapped(surface: Surface, was: Gaps, now: Gaps): Surface {
  'worklet';
  const again = (x: number) => pointsOf(placeOf(x, was), now);
  return { ...surface, x: again(surface.x), lines: surface.lines.map(again) };
}
