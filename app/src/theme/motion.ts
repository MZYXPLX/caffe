// Motion tokens (D56). Source: CLAUDE.md "Motion" and the canvas board "Motion"
// (design/canvas/Motion.dc.html). Every movement in the app uses a token from here; new screens
// pick one, they do not invent timings. Only position, scale and opacity animate.

/** Durations in milliseconds. */
export const duration = {
  /** Press feedback: shown in the first frame after the touch. */
  instant: 0,
  /** Fades, release, small changes, and every reduced-motion fade. */
  fast: 120,
  /** Most changes on screen: dimming, rows, one punch cup, the wrong-way hint. */
  standard: 240,
  /** XP counting up, the full café page opening its content. */
  slow: 400,
  /** Gap between the starts of items that move one after another, such as cups and marks. */
  stagger: 80,
} as const;

/** Cubic bezier control points (x1, y1, x2, y2). */
export type Curve = readonly [number, number, number, number];

/** Easing curves. Linear is for time only (the pass timer), never for movement. */
export const curve = {
  /** Things arriving: sheets, rows, labels, community marks. */
  out: [0.2, 0, 0, 1],
  /** Things moving from one place on screen to another. */
  inOut: [0.4, 0, 0.2, 1],
  /** Things leaving for good: dismissed banners, removed rows. */
  in: [0.4, 0, 1, 1],
} as const satisfies Record<string, Curve>;

/** A spring as designers give it: how long it takes to settle, and how much it overshoots. */
export type SpringToken = {
  /** Seconds for one undamped swing. */
  response: number;
  /** 1 settles with no overshoot; below 1 overshoots a little. */
  dampingRatio: number;
};

/** The named springs, as response and damping ratio (canvas Motion, "Springs"). */
export const springs = {
  /** The café sheet between peek and the full page, and banners. */
  sheet: { response: 0.38, dampingRatio: 0.9 },
  /** The map settling on a café, a tapped café coming to the front, locate. */
  camera: { response: 0.5, dampingRatio: 1 },
  /** Pages forward and back, card to page, staff scan result, check-in success. */
  page: { response: 0.36, dampingRatio: 1 },
  /** Small controls: toggles, segmented switches, pull to refresh returning. */
  snap: { response: 0.26, dampingRatio: 0.92 },
} as const satisfies Record<string, SpringToken>;

export type SpringName = keyof typeof springs;

/** A spring as physics: what Reanimated's `withSpring` takes. */
export type SpringPhysics = { stiffness: number; damping: number; mass: number };

/**
 * Response and damping ratio to stiffness and damping, for a mass of 1:
 * stiffness = (2π / response)², damping = 4π × ratio / response.
 * The sheet spring (0.38 s, 0.9) comes out at about 273 and 29.8, as the Motion board lists.
 */
export function springPhysics({ response, dampingRatio }: SpringToken, mass = 1): SpringPhysics {
  'worklet';
  const angular = (2 * Math.PI) / response;
  return {
    stiffness: angular * angular * mass,
    damping: 2 * dampingRatio * angular * mass,
    mass,
  };
}

/** Press feedback on every tappable thing (canvas Motion, "Press"). */
export const press = {
  scale: 0.97,
  opacity: 0.88,
  /** A press that moves this far, in points, becomes a drag: the press is cancelled. */
  cancelDistance: 8,
} as const;

/** A flick faster than this, in points a second, moves the sheet one stop. */
export const FLICK_SPEED = 500;

/** Share of finger movement past an end (canvas Motion, "Press, flick and stretch"). */
export const rubberBand = {
  sheet: 0.3,
  map: 0.35,
  /** The map stretches at most this share of a row. */
  mapMaxRows: 0.5,
} as const;

/** The scroll-up map (D57, canvas Motion "Map"). */
export const mapMotion = {
  /** Rows on the map are this far apart; a swipe moves the map one row. */
  rowStep: 96,
} as const;

/** The café sheet: past this share of the gap a slow release goes on to the next stop. */
export const SHEET_GO_ON = 0.4;

/**
 * The box on the map, the café sheet and the full page as one surface (the owner's choice of 31 Dec 2026). In
 * this one flow these numbers stand in for the sheet, page and camera springs. Shares are of the way between
 * two stops, and a fade eases in and out over its share.
 */
export const cafeSurface = {
  /** The surface itself. It lands on the full page without a bounce. */
  spring: { response: 0.44, dampingRatio: 0.82 },
  /** The lines come after it, one group after another. The first group is the lines that leave. */
  lines: [
    { response: 0.28, dampingRatio: 0.9 },
    { response: 0.34, dampingRatio: 0.9 },
    { response: 0.4, dampingRatio: 0.9 },
    { response: 0.46, dampingRatio: 0.9 },
    { response: 0.52, dampingRatio: 0.9 },
  ],
  /** The map runs ahead: 1 - (1 - share) to this power. */
  mapLead: 2.4,
  /** The map stands this much larger behind the full page, as its picture draws it. */
  zoom: 1.4,
  /** A line rises this far, in points, as it comes. */
  lineRise: 12,
  /** A finger moves this far, in points, before it pulls. */
  slop: 6,
  /** A finger's speed is read over the last of its way, in ms; held still for longer than this, it has none. */
  readOver: 60,
  heldStill: 90,
  /** A touch shorter than this, in ms, that goes nowhere is a tap. */
  tap: 450,
  /** The most speed that is carried on, in points a second. */
  topSpeed: 2000,
  /** On a phone where the full page begins lower than the sheet, a pull to it is still this long. */
  leastPull: 94,
  toSheet: {
    boxOut: [0, 0.45],
    linesIn: [0.45, 0.95],
  },
  toPage: {
    handleOut: [0, 0.35],
    mapButtonsOut: [0, 0.3],
    namesOut: [0.06, 0.3],
    headerOut: [0.08, 0.35],
    linesOut: [0.05, 0.5],
    pictureIn: [0.3, 0.75],
    /** For a café at one side: the map's streets end inside the screen as it comes to the middle. */
    pictureSooner: [0, 0.3],
    toNight: [0.4, 1],
    linesIn: [0.55, 1],
    topBarIn: [0.65, 1],
    footLineIn: [0.85, 1],
  },
} as const;

/** The set moments (canvas Motion, "Punch moments" and "XP"). */
export const moments = {
  /** A punch lands: each cup turns from coffee to empty pink. */
  punchCupMs: duration.standard,
  /** Gap between the starts of two landing cups. */
  punchStaggerMs: duration.stagger,
  /** XP counts up from the old total to the new one. */
  xpCountMs: duration.slow,
  /** Check-in success settles from this size to full, on the page spring. */
  successFromScale: 0.96,
  /** The reward sparkle grows from this size to full, once. */
  sparkleFromScale: 0.8,
  /** Community marks rise this far on their stems as they appear. */
  markRise: 8,
} as const;
