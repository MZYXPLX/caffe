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

/** Icon sizes: 22 standalone, 20 inline with text (board 2.3: icons are 20 or 22). */
export const iconSize = {
  regular: 22,
  inline: 20,
  small: 16,
  /** The mark beside an error line (canvas sign-in "asked too soon"). */
  alert: 18,
  /** Beside a line of small text: hours, rating, address (canvas café sheet and page). */
  detail: 18,
  /** In the 72 tile over a counter screen's headline (canvas 18, 20a, 20b). */
  tile: 32,
} as const;

/**
 * The logo. The centred one is a square picture with empty space around it, and its sizes are shares
 * of that picture (boards 6.9 and 6.15: 349 wide on a 390 phone, 322 on a 360 one).
 */
export const logo = {
  /** The mark alone, beside "Explore cafés" (3.13), and the gap to the title. */
  mark: 24,
  markGap: 10,
  /** The picture's share of the screen's width: the name in it is two thirds of the screen. */
  share: 0.895,
  /** The name's share of the picture's width. */
  name: 760 / 1024,
  /** The empty space over and under the logo. */
  over: 75 / 349,
  under: 83 / 349,
  /** On 6.9 it shrinks to this for the words and the buttons; then the page scrolls. */
  least: 160,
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
  /** The PIN pad while that person is blocked (canvas 19b). */
  blocked: 0.35,
  /** A community mark for an event later this week (canvas CommunityMark, "dim"). */
  later: 0.5,
  /** An expired check-in code (canvas QR, "dim"). */
  expired: 0.12,
} as const;

/** bg at 80%: the flat band behind a name on a photo, so the name always passes 4.5 to 1 (7.12). */
export const photoBand = 'rgba(9, 12, 16, 0.8)';

/** The shadow of a sheet over the map, 0 -12 32, black at 50% (canvas tokens, Elevation). */
export const sheetShadow = '0px -12px 32px rgba(0, 0, 0, 0.5)';

/** Under a photo print, which lies on the screen like paper (boards 7.43 and 7.45). */
export const paperShadow = '0px 1px 5px rgba(0, 0, 0, 0.35), 0px 10px 24px rgba(0, 0, 0, 0.5)';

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
  /** On the counter, beside the event a guest is here for (17.2). */
  counter: 28,
  map: 32,
  list: 40,
  /** On Home, beside the next event. */
  card: 44,
  /** In the list behind the line above the map (5.19). */
  near: 36,
  /** Over a café on the street at the top of the Communities tab (12.1). */
  street: 48,
  /** The same behind a whole screen, and on the street without a café (12.22, 13.16). */
  scene: 56,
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
  /** Every café icon on the scroll-up map is this wide, whatever its row (D57). */
  hut: 96,
  /** Labels stop growing at this, so the map stays a map. */
  maxLabelScale: 1.5,
  /** The card over the map never takes more than this share of it. */
  cardMaxShare: 0.55,
  /** The café sheet sits this far above the tab bar (canvas 4a). */
  sheetGap: 8,
  /** About how tall a café's sheet is, and its line of who is there: only until it has been laid out. */
  usualSheet: 289,
  usualSheetHere: 30,
  /** With large text the sheet grows to this share of the map, then scrolls. */
  sheetMaxShare: 0.75,
  /** The card over the map sits this far above the tab bar (canvas 3a). */
  cardGap: 16,
  /** "Location is off" sits this far below the top of the map (canvas 3e). */
  bannerTop: 8,
  /** Search and the list on the map, top right (5.1): how far down it, and under the banner (5.9). */
  listTop: 8,
  buttonsUnderBanner: 6,
  listTile: 40,
} as const;

/** The list behind the line above the map (5.18 to 5.21), and how much of the map it takes. */
export const nearList = {
  /** The circle in front of a row. */
  mark: 36,
  paddingTop: 10,
  /** Whole, it stops this far under the top of the map, and covers the name of the café in front. */
  topGap: 8,
  /** At its peek: at most this share of the map, and on a short one at least this. */
  peekMost: 0.72,
  peekLeast: 0.6,
  /** A list this much taller than that shows all of itself. The front café has 30 to spare. */
  slack: 24,
  /** From this height on its title and its buttons stand still while the rows scroll, and with large text
   * the button at its foot. */
  staysFrom: 300,
  staysFromLarge: 420,
  /** Usual heights, until its parts are measured: a row, the head, the head with Verify, the foot. */
  row: 76,
  head: 66,
  headLocked: 158,
  foot: 80,
} as const;

/** The full café page (canvas 4e). */
export const cafePage = {
  /** Initials beside a review. */
  avatar: 40,
  /** The bars for coffee, atmosphere and service. */
  scoreBar: 6,
  scoreLabel: 90,
  scoreValue: 28,
} as const;
