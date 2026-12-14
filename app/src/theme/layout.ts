// Spacing, radii, sizes and the focus ring. Source: CLAUDE.md "Shape and space" and the canvas
// boards "Design tokens" and "Components".

/** The 4px grid. Use these steps for padding, margins and gaps. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  14: 56,
} as const;

/** Screen gutter: 20, and 16 on screens 360 wide or narrower (canvas). */
export const gutter = {
  regular: 20,
  narrow: 16,
  /** Screens this wide or narrower use the narrow gutter. */
  narrowMaxWidth: 360,
} as const;

export function screenGutter(windowWidth: number): number {
  return windowWidth <= gutter.narrowMaxWidth ? gutter.narrow : gutter.regular;
}

/** Corner radii. Nothing is pill-shaped: 24 is the largest radius in the app. */
export const radii = {
  /** Cards and sheets. */
  card: 24,
  /** Boxes inside cards, inputs and photos. */
  inner: 16,
  /** Buttons. */
  button: 16,
  /** Chips and map labels. */
  chip: 10,
  /** Toggles. */
  toggle: 14,
  /** The segment inside a switch. */
  switchSegment: 13,
  /** Icon tiles. */
  iconTile: 12,
  /** Progress bars and the sheet handle: 2 to 4 on the canvas, by the bar's thickness. */
  bar: 4,
  barThin: 2,
} as const;

export const MAX_RADIUS = radii.card;

/** Minimum tap target sizes. */
export const tapTarget = {
  regular: 48,
  staff: 56,
} as const;

/** Button heights from the canvas. All meet the tap target minimums. */
export const buttonHeight = {
  /** Secondary actions in lists, and quiet buttons. */
  compact: 48,
  /** Default. */
  regular: 56,
  /** Staff mode. */
  staff: 64,
} as const;

/** Icon sizes: 24 standalone, 20 inline with text. */
export const iconSize = {
  regular: 24,
  inline: 20,
  small: 16,
  /** The mark beside an error line (canvas sign-in "asked too soon"). */
  alert: 18,
  /** Beside a line of small text: hours, rating, address (canvas café sheet and page). */
  detail: 18,
} as const;

/** Icon stroke: a 1.5px outline set, Lucide style. */
export const ICON_STROKE = 1.5;

export const borderWidth = {
  hairline: 1,
  strong: 2,
} as const;

/**
 * Keyboard focus: a 2px ring drawn on the edge with no gap (canvas Components, 12 Dec 2026).
 * On a bordered control it sits over the 1px border; on a borderless one it starts at the edge.
 * Text colour, except on destructive buttons, where it is danger (canvas drawing, owner confirmed).
 */
export const focusRing = {
  width: 2,
  offset: 0,
  /** Over a 1px border. */
  onBorderOffset: -1,
  color: 'text',
} as const;

/**
 * Staff pads (PIN pad, stepper, counter rows) scale to 98% when pressed (canvas Components). The
 * shared button and pressable use the Motion board's press instead (`press` in motion.ts).
 */
export const PRESSED_SCALE = 0.98;

/**
 * Round parts (community marks, toggle thumbs) are circles, not pills: a circle's radius is half
 * its size. Use this rather than a radius literal.
 */
export function circle(size: number): number {
  return size / 2;
}

/** Opacity steps used on the canvas. */
export const opacity = {
  /** A disabled stepper button (canvas Components, Stepper). */
  disabled: 0.4,
  /** A community mark for an event later this week (canvas CommunityMark, "dim"). */
  later: 0.5,
  /** An expired check-in code (canvas QR, "dim"). */
  expired: 0.12,
} as const;

/** The one shadow: a sheet over the map, 0 -12 32, black at 50% (canvas tokens, Elevation). */
export const sheetShadow = '0px -12px 32px rgba(0, 0, 0, 0.5)';

/** Bottom sheet sizes from the canvas (CafeSheet, MapKit). */
export const sheet = {
  /** The peek shows about 40% of the screen with the map still visible above it. */
  peekFraction: 0.4,
  /** Gap kept above the sheet when it is fully open. */
  fullTopGap: 8,
  handleWidth: 36,
  handleHeight: 4,
  /** Visible area around the handle (canvas 64 by 20); the touch area is extended to 48. */
  handleAreaWidth: 64,
  handleAreaHeight: 20,
  /**
   * Snap animation, 280 ms ease out (canvas tokens). The Motion board (D56) moves the sheet to the
   * sheet spring; the street redesign changes it.
   */
  snapMs: 280,
} as const;

/** Coffee cups on punch cards (canvas PunchCups, MiniPunchRow). */
export const punchCup = {
  /** At most six cups to a row, so a 12-slot card shows as 6 and 6. */
  perRow: 6,
  /** The mini row: 14 cups, 3 apart (canvas MiniPunchRow). */
  mini: 14,
  miniGap: 3,
  /** Cup size in tiles of 56 and up, of 40 and up, and under 40. */
  large: 30,
  medium: 24,
  small: 18,
  /** Gap between tiles under 48 tall; taller tiles are 8 apart. */
  smallTileGap: 6,
} as const;

/** Community mark sizes on the canvas: 32 floating on the map, 40 in lists, 72 on a page. */
export const communityMarkSize = {
  map: 32,
  list: 40,
  /** On Home, beside the next event. */
  card: 44,
  page: 72,
} as const;

/** Tab bar: tabs at least 56 tall (canvas TabBar). */
export const tabBar = {
  tabMinHeight: 56,
  paddingTop: 6,
  /**
   * Labels stay at 12 at every system font size, as iOS and Android tab bars do: five words
   * like "Communities" only just fit in 72 per tab on a 360 screen. The icon and the tab's
   * spoken name carry the meaning.
   */
  maxLabelScale: 1,
  /** A hair tighter, so "Communities" at 600 (72.8 wide) fits a 72 tab at 360. */
  labelLetterSpacing: -0.1,
} as const;

/** Staff band: 56 tall under the status bar (canvas Components, Navigation). */
export const STAFF_BAND_HEIGHT = 56;

/** Check-in pass timer bar: 6 tall, radius 3 (canvas CheckInPass). */
export const timerBar = {
  height: 6,
  radius: 3,
} as const;

/** Glass hut: drawn at 96 wide by default, height 118/112 of the width (canvas Hut). */
export const hut = {
  defaultWidth: 96,
  aspect: 118 / 112,
} as const;

/**
 * Lora headlines (34) and café names (30) stop growing at 150% of their size. A single word cannot wrap at a word
 * boundary, so at 200% a long word in a 34px headline is wider than a 360 screen and would
 * break mid-word. Section titles and body text still scale fully.
 */
export const HEADING_MAX_FONT_SCALE = 1.5;

/** Home (canvas 2 and 2b). */
export const home = {
  /** Initials circle and the tile behind the reward icon. */
  avatar: 40,
  /** A punch card tile in the row of cards. It widens with large text, up to 150%. */
  cardTileWidth: 176,
  cardTileMinHeight: 132,
  cardTileHut: 48,
  maxTileScale: 1.5,
  progressHeight: 8,
  /** The narrowest a column of words gets before it takes its own line. */
  textColumn: 160,
  /** The same beside an XP chip: wider, so long words are not cut in two. */
  titleColumn: 200,
  /** The dot on the bell: 8 across inside a 2 ring of bg. */
  bellDot: 12,
  diamond: 9,
} as const;

/** The Explore map (canvas 3a to 3e, "Map scene" and "How the map behaves"). */
export const explore = {
  /** How far the drawing runs past the view, so a drag shows map and not empty screen. */
  overdraw: 200,
  /** Hut widths: on the street, a cluster, and a single café zoomed right out. */
  hutStreet: 96,
  hutCluster: 72,
  hutFar: 48,
  /** A label hangs this far above its hut's roof. */
  labelGap: 6,
  /** "You are here": a flat ring on the ground with a dot in it. */
  youWidth: 28,
  youHeight: 16,
  youDot: 8,
  routeWidth: 2,
  routeDash: [3, 6],
  /** Easing to a café, and the route drawing itself (canvas motion). */
  cameraMs: 320,
  routeMs: 400,
  /** A finger that moves further than this is dragging, not tapping. */
  tapSlop: 6,
  doubleTapMs: 300,
  /** Labels stop growing at this, so the map stays a map. */
  maxLabelScale: 1.5,
  /** From this text size the headline gives its room to the map. */
  headlineMaxScale: 1.5,
  cardMaxShare: 0.55,
  /** The café sheet sits this far above the tab bar (canvas 4a). */
  sheetGap: 8,
  /** With large text the sheet grows to this share of the map, then scrolls. */
  sheetMaxShare: 0.75,
  /** The card over the map, and the route card (3b), sit this far above the tab bar. */
  cardGap: 16,
} as const;

/** The full café page (canvas 4e). */
export const cafePage = {
  /** Photo placeholders, side by side; the next one peeks in from the right. */
  photoWidth: 300,
  photoHeight: 210,
  /** Initials beside a review. */
  avatar: 40,
  /** The bars for coffee, atmosphere and service. */
  scoreBar: 6,
  scoreLabel: 90,
  scoreValue: 28,
} as const;
