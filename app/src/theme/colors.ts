// Colour tokens. Source: CLAUDE.md "Design rules" and board 2.1 Colour
// (design/canvas/TokenColour.dc.html). Every colour in the app comes from here or from the café
// drawing colours in cafeIcon.ts; nothing else in src/ may write a colour literal.
//
// Each accent means one thing only (board 2.1, D64):
//   pink    punch cards, punches, rewards and the check-in pass timer
//   white   cafés, ratings, ranks, reviews
//   cyan    XP, leaderboard, challenges
//   action  burgundy: the one primary button and the staff mode band
// Punches and XP are separate currencies: never swap their colours. The old third accent is gone (D66).
export const colors = {
  /** Screens and the map. */
  bg: '#090C10',
  /** Scattered tiles on the old map grid. The new map (N2) draws its own streets. */
  mapTile: '#141E26',
  /** Cards, sheets, tab bar. */
  surface: '#161C22',
  /** Boxes inside cards, fields, chips, pressed fill of secondary buttons. */
  surfaceInner: '#242C31',
  /** Edges and dividers. */
  line: '#384048',

  /** Main text, icons, a chosen chip. 15.7:1 on surface. */
  text: '#F3F5F6',
  /** Second lines and tabs that are not active. 5.7:1 on surface, 4.7:1 on surface-inner. */
  textMuted: '#8B96A0',

  /** Punch cards, rewards and the check-in pass timer. Nothing else. 7.2:1 on surface. */
  pink: '#FF7ABF',
  /** Cafés, ratings, ranks and reviews. Nothing else. 13.3:1 on surface. */
  white: '#DDE3E7',
  /** XP, leaderboard and challenges. Nothing else. 11.4:1 on surface. */
  cyan: '#74E4DF',

  /** The coffee in a cup still to come on a punch card. Decorative fill. */
  coffee: '#5C6670',

  /** Burgundy. The one primary button on a screen and the staff mode band. Too dark for icons on surface (2.3:1), so the active tab icon uses `text`. */
  action: '#962D4F',
  /** Text and icons on `action`. 7.5:1. */
  onAction: '#FFFFFF',
  /** Text and icons on bright fills (pink, white, cyan) and on the chosen filter chip. */
  onNeon: '#090C10',

  /** Words and the tick written on the white of the big polaroid, and nowhere else (board 2.1). 14.7:1 on it. */
  ink: '#1B2228',
  /** The place and the date there. 6.9:1 on it. */
  inkMuted: '#4A5660',

  /** Closing soon, reward ending, waiting on someone. */
  caution: '#F2B66D',
  /** Errors, and buttons that delete or cancel. Always icon plus words. 7.8:1 on surface. */
  danger: '#FF8F8F',
  /** Text of the Open chip. */
  open: '#61B8B2',
  /** Fill of the Open chip. 5.5:1 with `open`. */
  openBg: '#29342D',

  /** bg at 72% behind dialogs in staff mode. */
  scrim: 'rgba(9, 12, 16, 0.72)',
  /** bg at 22% laid over a pressed primary button (board 3.1, Buttons). */
  pressedOverlay: 'rgba(9, 12, 16, 0.22)',
  /**
   * The warm light on the ground under a café that is open (board 2.1). Never on text, buttons or
   * edges. It has the value of the mustard paint and a name of its own: paint is only for buildings.
   */
  light: '#C2A038',
  /** Under a sheet over the map, black at 50% (see `sheetShadow` in layout.ts). */
  shadow: '#000000',
  /** Light modules of a QR code, so scanners read it (board 3.8). */
  qrLight: '#FFFFFF',
  /** Dark modules of a QR code: the bg colour (board 3.8). */
  qrDark: '#090C10',
} as const;

export type ColorToken = keyof typeof colors;

/**
 * For words that keep their place and are not seen. Not 'transparent': inside another text Android takes that
 * for no colour of its own, and draws them in the colour around them.
 */
export const UNSEEN = '#00000001';

/**
 * Building paints (board 2.1, "Café buildings"; D65). Only on a café's building: they never carry
 * a meaning and are never used for buttons, text or status.
 */
export const paints = {
  brick: '#C4583F',
  mustard: '#C2A038',
  olive: '#8C9452',
  bottle: '#3E8060',
  denim: '#5A7DB5',
  cream: '#DCCFB4',
} as const;

export type Paint = keyof typeof paints;

/** The six paints in the order the boards list them. */
export const PAINTS: readonly Paint[] = ['brick', 'mustard', 'olive', 'bottle', 'denim', 'cream'];

/** Spoken and written names of the paints (board 4.1). */
export const PAINT_NAME: Record<Paint, string> = {
  brick: 'Brick red',
  mustard: 'Mustard',
  olive: 'Olive',
  bottle: 'Bottle green',
  denim: 'Denim blue',
  cream: 'Cream',
};
