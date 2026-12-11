// Colour tokens. Source: CLAUDE.md "Design rules" and the canvas board "Design tokens"
// (design/canvas/Main.dc.html). Every colour in the app comes from here; nothing else in
// src/ may write a colour literal.
//
// Each accent means one thing only:
//   pink  punch cards, punches, rewards, the route to a café
//   cyan  cafés, ratings, ranks, reviews
//   lime  XP, leaderboard, challenges
// Punches and XP are separate currencies: never swap their colours.
export const colors = {
  /** Screens and the map. */
  bg: '#090C10',
  /** Scattered tiles on the map grid (canvas "map-tile"). */
  mapTile: '#141E26',
  /** Cards, sheets, tab bar. */
  surface: '#161C22',
  /** Boxes inside cards, inputs, pressed fill of secondary buttons. */
  surfaceInner: '#242C31',
  /** Map grid, dividers, input edges. */
  line: '#384048',

  /** Main text. 15.7:1 on surface. */
  text: '#F3F5F6',
  /** Secondary text. 5.7:1 on surface, 4.8:1 on surface-inner. */
  textMuted: '#8B96A0',

  /** Punch cards, punches, rewards, the route to a café. Nothing else. */
  pink: '#FF7ABF',
  /** Cafés, ratings, ranks, reviews. Nothing else. */
  cyan: '#74E4DF',
  /** XP, leaderboard, challenges. Nothing else. */
  lime: '#DAF77F',

  /** The one primary button on a screen and the active tab. */
  action: '#BD4B2D',
  /** Text and icons on `action`. 5.0:1. */
  onAction: '#FFFFFF',
  /** Text and icons on neon fills (pink, cyan, lime) and on the selected filter chip. */
  onNeon: '#090C10',

  /** Closing soon, reward expiring. */
  caution: '#F2B66D',
  /** Fill behind `caution` text in the Closing soon chip (canvas "closing", added). 7.4:1. */
  cautionBg: '#3A2E1F',
  /** Errors and destructive actions. Always icon plus words. */
  danger: '#FF8F8F',
  /** Text of the Open chip. */
  open: '#61B8B2',
  /** Fill of the Open chip. 5.6:1 with `open`. */
  openBg: '#29342D',

  /** bg at 72% behind dialogs in staff mode (canvas "scrim", added). */
  scrim: 'rgba(9, 12, 16, 0.72)',
  /** bg at 22% laid over a pressed primary button (canvas Components, "Pressed"). */
  pressedOverlay: 'rgba(9, 12, 16, 0.22)',
  /** The one shadow: a sheet over the map, black at 50% (used from M1b). */
  shadow: '#000000',
} as const;

export type ColorToken = keyof typeof colors;
