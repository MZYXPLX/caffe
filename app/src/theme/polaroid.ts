// The polaroids of a person's page (7.12 to 7.34): square corners, a white edge that is wider at the
// foot, and a little tilt. Only here and on the pages that belong to it. Everything is a share of the
// frame's width, so a small print and an opened one are the same thing.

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

/** The tilt of the big one at the top of a page, and of the small one on Edit your page. */
export const POLAROID_TILT = '-2.5deg';

/** The paper of the last print in a pile. The one in the middle is half way there from white. */
export const PAPER_BEHIND = '#C9D0D5';

/** The coffee that stands on the big polaroid, seen from above. A drawing: never a meaning. */
export const coffeeCup = {
  saucer: '#C9D0D5',
  well: '#DDE3E7',
  cup: '#F3F5F6',
  coffee: '#6B4630',
  milk: '#E9D8C3',
} as const;
