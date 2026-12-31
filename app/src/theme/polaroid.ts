// The polaroids of a person's page (7.12 to 7.34): square corners, a white edge that is wider at the
// foot, and a little tilt. Only here and on the pages that belong to it. Everything is a share of the
// frame's width, so a small print and an opened one are the same thing.
import { gutter } from './layout';

/** What is inside the frame, width over height. */
export const POLAROID_SHAPE = 14 / 15;

/** The parts of a frame this wide, in whole points. */
export function polaroid(width: number) {
  'worklet';
  const edge = Math.round(width * 0.059);
  const inside = width - edge * 2;
  const photo = Math.round(inside / POLAROID_SHAPE);
  const foot = Math.round(width * 0.2);
  return { width, edge, inside, photo, foot, height: edge + photo + foot };
}

/** What Add a photo (7.26) has above, under and around its print at normal text, without the phone's own edges. */
const AROUND_THE_PRINT = 364;

/**
 * How wide the print on Add a photo is. On a short phone it is smaller, so that which pile it goes in shows
 * without scrolling. With larger text the screen scrolls anyway, and the print keeps its size.
 */
export function printToAdd(
  screen: { width: number; height: number; fontScale: number },
  edges: { top: number; bottom: number },
) {
  const wide = Math.min(screen.width * 0.815, 420);
  if (screen.fontScale > 1.15) return Math.round(wide);
  const left = screen.height - edges.top - edges.bottom - AROUND_THE_PRINT;
  const fits = left / (polaroid(1000).height / 1000);
  return Math.floor(Math.min(wide, Math.max(fits, 180)));
}

/** The tilt of the small one on Edit your page. */
export const POLAROID_TILT = '-2.5deg';

/** The most the big one at the top of a page grows, on a wide screen. */
const BIG_PRINT_MOST = 400;

/**
 * The big one at the top of a page (7.12, at 360 wide 7.31, with large text 7.32). The name, the place and
 * the date stand on its white, so its height comes from them, and from `photo` where there is room for it.
 */
export function bigPrint(screenWidth: number, largeText: boolean) {
  const beside = largeText ? 30 : screenWidth <= gutter.narrowMaxWidth ? 38 : 42;
  const width = Math.min(screenWidth - beside, BIG_PRINT_MOST);
  const edge = largeText ? 15 : Math.round(width * 0.052);
  const inside = width - edge * 2;
  return {
    width,
    edge,
    inside,
    photo: Math.round(inside * (largeText ? 1.013 : 1.09)),
    tilt: largeText ? 1.2 : 2.2,
    /** Between the photo and the name, the name and the place, and under the place. */
    over: 12,
    between: largeText ? 16 : 10,
    foot: largeText ? 16 : 22,
  };
}

/** The paper of the last print in a pile. The one in the middle is half way there from white. */
export const PAPER_BEHIND = '#C9D0D5';

/**
 * The push pin that holds the big polaroid (board 2.1). A drawing: never a state, a button or text. That is
 * why its red is here and not with the colours that words and buttons can have.
 */
export const pushPin = {
  red: '#D93A38',
  light: '#EF6A60',
  glint: '#FFD2CB',
  dark: '#B2262B',
  darkest: '#861A21',
  needle: '#C9D0D5',
  needleDark: '#7E8890',
  shadow: '#0B0E11',
} as const;
