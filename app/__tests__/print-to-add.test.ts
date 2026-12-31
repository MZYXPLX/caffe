// Add a photo (7.26): on a short phone the print is smaller, so that the choice of pile shows.
import { polaroid, printToAdd } from '../src/theme/polaroid';

const EDGES = { top: 24, bottom: 24 };
/** The row with the two piles ends this far under the print: two gaps, the hint and the chips. */
const TO_THE_PILES = 100;
/** The two buttons and what is around them. */
const FOOT = 144;

const pilesEnd = (width: number, height: number) => {
  const print = polaroid(printToAdd({ width, height, fontScale: 1 }, EDGES));
  return EDGES.top + 64 + print.height + TO_THE_PILES;
};

it.each([
  [360, 640],
  [360, 720],
  [390, 844],
])('shows the piles above the buttons at %i by %i', (width, height) => {
  expect(pilesEnd(width, height)).toBeLessThanOrEqual(height - EDGES.bottom - FOOT);
});

it('keeps the board’s size on a tall phone and with larger text', () => {
  expect(printToAdd({ width: 390, height: 844, fontScale: 1 }, EDGES)).toBe(317);
  expect(printToAdd({ width: 360, height: 640, fontScale: 2 }, EDGES)).toBe(293);
});

it('never gets too small to place a photo in', () => {
  expect(printToAdd({ width: 320, height: 480, fontScale: 1 }, EDGES)).toBe(180);
});
