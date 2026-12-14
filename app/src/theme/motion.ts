// Motion tokens (D56). Source: CLAUDE.md "Motion" and the canvas board "Motion"
// (design/canvas/Motion.dc.html). Every movement in the app uses a token from here; new screens
// pick one, they do not invent timings. Only position, scale and opacity animate.

/** Durations in milliseconds. */
export const duration = {
  /** Press feedback: shown in the first frame after the touch. */
  instant: 0,
  /** Fades, release, small changes, and every reduced-motion fade. */
  fast: 120,
  /** Most changes on screen: dimming, rows, one punch cup. */
  standard: 240,
  /** The route drawing, XP counting up. */
  slow: 400,
  /** Gap between the starts of items that move one after another, such as cups and marks. */
  stagger: 80,
} as const;

/** Cubic bezier control points (x1, y1, x2, y2). */
export type Curve = readonly [number, number, number, number];

/** Easing curves. Linear is for time only (the pass timer), never for movement. */
export const curve = {
  /** Things arriving: sheets, rows, labels, the route. */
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
  /** The café sheet between peek, half and full, and banners. */
  sheet: { response: 0.38, dampingRatio: 0.9 },
  /** Moving along the street, reordering, the street lifting above the sheet. */
  street: { response: 0.42, dampingRatio: 0.86 },
  /** The map easing to a hut, zoom stops, locate. */
  camera: { response: 0.5, dampingRatio: 1 },
  /** Pages forward and back, card to page, staff scan result, check-in success. */
  page: { response: 0.36, dampingRatio: 1 },
  /** Show all: the street becoming the map and back. */
  morph: { response: 0.6, dampingRatio: 1 },
  /** Small controls: toggles, segmented switches, pull to refresh returning. */
  snap: { response: 0.26, dampingRatio: 0.92 },
} as const satisfies Record<string, SpringToken>;

export type SpringName = keyof typeof springs;

/** What `Animated.spring` takes. */
export type SpringPhysics = { stiffness: number; damping: number; mass: number };

/**
 * Response and damping ratio to stiffness and damping, for a mass of 1:
 * stiffness = (2π / response)², damping = 4π × ratio / response.
 * The sheet spring (0.38 s, 0.9) comes out at about 273 and 29.8, as the Motion board lists.
 */
export function springPhysics({ response, dampingRatio }: SpringToken, mass = 1): SpringPhysics {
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

/** Map momentum after a pan: the speed kept each millisecond. */
export const MAP_DECAY = 0.997;

/** Share of finger movement past an end. The map stretches at most `mapMax` points. */
export const rubberBand = {
  sheet: 0.3,
  street: 0.35,
  map: 0.55,
  mapMax: 64,
} as const;

/** The set moments (canvas Motion, "Punch moments" and "XP"). */
export const moments = {
  /** The walking route draws in, ease out. */
  routeMs: duration.slow,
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
} as const;
