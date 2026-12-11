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

/** Pressed buttons scale to 98% (canvas). */
export const PRESSED_SCALE = 0.98;
