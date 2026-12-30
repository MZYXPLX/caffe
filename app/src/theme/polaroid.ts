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
