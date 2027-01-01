// The café's surface: how it moves from the box on the map to the sheet and the full page, in numbers.
import {
  BOX,
  moveTo,
  type Move,
  comes,
  mapAhead,
  mapPlace,
  PAGE,
  pastEnds,
  placeOf,
  pointsOf,
  pulled,
  releaseTo,
  sendTo,
  SHEET,
  stepSurface,
  surfaceAt,
  type Stop,
  type Surface,
  speedOf,
} from '../src/lib/cafeSurface/move';

/** The gaps of a phone of 390 by 844. */
const gaps = { toSheet: 160, toPage: 94 };

/** Plays it to the end in frames of a phone, and says what was seen on the way. */
function play(start: Surface, frame = 1 / 60) {
  let now = start;
  let ms = 0;
  let most = now.x;
  let least = now.x;
  let arrived: number | null = null;
  while (now.busy && ms < 3000) {
    now = stepSurface(now, gaps, frame);
    ms += frame * 1000;
    most = Math.max(most, now.x);
    least = Math.min(least, now.x);
    if (now.target === null) arrived ??= ms;
  }
  return { now, ms, most, least, arrived };
}
const go = (from: Stop, to: Stop, v = 0) => play(sendTo(surfaceAt(from, gaps), to, gaps, v));
const at = (x: number, rest: Stop) => ({ ...surfaceAt(rest, gaps), x });

test('points and places', () => {
  expect([0, 80, 160, 207, 254].map((x) => placeOf(x, gaps))).toEqual([0, 0.5, 1, 1.5, 2]);
  expect([0, 0.5, 1, 1.5, 2].map((p) => pointsOf(p, gaps))).toEqual([0, 80, 160, 207, 254]);
  expect([placeOf(-20, gaps), placeOf(300, gaps)]).toEqual([0, 2]);
  expect([pastEnds(-20, gaps), pastEnds(100, gaps), pastEnds(264, gaps)]).toEqual([-20, 0, 10]);
});

test('to the sheet it bounces a point or two, and everything is still within 0.7 s', () => {
  const { now, ms, most, arrived } = go(BOX, SHEET);
  expect(now).toMatchObject({ x: 160, v: 0, rest: SHEET, target: null });
  expect(most - 160).toBeGreaterThan(0.8);
  expect(most - 160).toBeLessThan(2.2);
  expect(arrived).toBeLessThan(620);
  expect(ms).toBeLessThan(760);
  expect(now.lines).toEqual([160, 160, 160, 160, 160]);
});

test('the full page lands without a bounce, also from a hard flick', () => {
  expect(go(SHEET, PAGE).most).toBe(254);
  const flick = go(BOX, PAGE, 1500);
  expect(flick.most).toBe(254);
  expect(flick.arrived).toBeLessThan(330);
});

test('back to the sheet and to the box it bounces a little too', () => {
  expect(160 - go(PAGE, SHEET).least).toBeGreaterThan(0.3);
  expect(go(SHEET, BOX).least).toBeLessThan(0);
});

test('a slow phone draws fewer frames of the same movement', () => {
  const start = sendTo(surfaceAt(BOX, gaps), SHEET, gaps);
  const quick = play(start, 1 / 60);
  const slow = play(start, 1 / 20);
  expect(Math.abs(quick.most - slow.most)).toBeLessThan(1.5);
  expect(Math.abs(quick.ms - slow.ms)).toBeLessThan(120);
});

describe('how fast a finger was as it let go', () => {
  /** A finger that goes `by` points up, as the app hears of it at these times. */
  const went = (by: number, ...times: number[]) =>
    times.reduce<Move[]>((moves, at) => moveTo(moves, at, 600 - (by * at) / times.at(-1)!), []);
  const from = (v: number) => releaseTo(surfaceAt(BOX, gaps), BOX, v, gaps);

  it('is read over the last of its way, whatever came late', () => {
    const flick = went(90, 0, 8, 16, 45, 62);
    // One late touch, and the phone makes 331 of it.
    expect(speedOf(flick, 331, 70)).toBeCloseTo(1451.6, 1);
    // Where the phone says more, it knows better.
    expect(speedOf(flick, 1700, 70)).toBe(1700);
    // Only the last of the way counts: fast at first and then slow is slow.
    const slows = [0, 60, 120, 180].map((at, i) => ({ at, y: [600, 500, 498, 496][i]! }));
    expect(speedOf(slows, 20, 185)).toBeCloseTo(100 / 3);
  });

  it('is not lost by a short rest before the finger lifts, and is by a long one', () => {
    const flick = went(90, 0, 15, 30, 45, 60);
    expect(from(speedOf(flick, 1500, 60 + 80))).toBe(PAGE);
    expect(from(speedOf(flick, 1500, 60 + 95))).toBe(BOX);
  });

  it('is what the phone says where the app was busy', () => {
    // 70 ms of a finger took the app 290: it heard of it once, at the end.
    expect(from(speedOf(went(90, 0, 285), 1480, 290))).toBe(PAGE);
    // And all at once, the touch itself too: a flick, or a slow pull.
    expect(from(speedOf(went(90, 0, 2, 3), 1480, 4))).toBe(PAGE);
    expect(from(speedOf(went(90, 0, 2, 3), 240, 4))).toBe(BOX);
  });
});

test('the map runs ahead and is there at the same moment', () => {
  expect([0, 1, 2].map(mapAhead)).toEqual([0, 1, 2]);
  expect(mapAhead(0.5)).toBeCloseTo(0.811, 2);
  expect(mapAhead(1.5)).toBeCloseTo(1.811, 2);
});

test('the map does not bounce with the sheet, but follows a finger past it', () => {
  const past = { ...sendTo(surfaceAt(BOX, gaps), SHEET, gaps), x: 162 };
  expect(mapPlace(past, gaps)).toBe(1);
  expect(mapPlace({ ...past, held: true, target: null }, gaps)).toBeGreaterThan(1);
});

test('the lines come after it, one group after another', () => {
  let now = sendTo(surfaceAt(BOX, gaps), SHEET, gaps);
  for (let i = 0; i < 12; i++) now = stepSurface(now, gaps, 1 / 60);
  expect([...now.lines].sort((a, b) => b - a)).toEqual(now.lines);
  expect(now.lines[0]).toBeLessThan(now.x);
});

test('a fade eases in and out over its share of the way', () => {
  expect([0.2, 0.45, 0.7, 0.95, 1].map((p) => comes(p, [0.45, 0.95]))).toEqual([
    0,
    0,
    expect.closeTo(0.5),
    1,
    1,
  ]);
});

describe('a finger', () => {
  test('takes it along one to one, and at 30% past either end', () => {
    const rest = surfaceAt(SHEET, gaps);
    expect(pulled(rest, 160, 30, gaps).x).toBe(190);
    expect(pulled(rest, 160, -100, gaps).x).toBe(60);
    expect(pulled(rest, 160, 114, gaps).x).toBeCloseTo(260);
    expect(pulled(rest, 0, -20, gaps).x).toBeCloseTo(-6);
  });

  test.each([
    ['the sheet', SHEET, 160 + 37, SHEET],
    ['the sheet', SHEET, 160 + 38, PAGE],
    ['the sheet, down', SHEET, 160 - 63, SHEET],
    ['the sheet, down', SHEET, 160 - 65, BOX],
    ['the page, down', PAGE, 254 - 37, PAGE],
    ['the page, down', PAGE, 254 - 38, SHEET],
    ['the box', BOX, 101, BOX],
    ['the box', BOX, 102, PAGE],
  ] as const)('let go slowly from %s (%i) at %i goes to %i', (_, from, x, to) => {
    expect(releaseTo(at(x, from), from, 0, gaps)).toBe(to);
  });

  test('a flick goes one stop on, and from the box to the page', () => {
    expect(releaseTo(at(20, BOX), BOX, 600, gaps)).toBe(PAGE);
    expect(releaseTo(at(220, BOX), BOX, -600, gaps)).toBe(BOX);
    expect(releaseTo(at(165, SHEET), SHEET, 600, gaps)).toBe(PAGE);
    expect(releaseTo(at(150, SHEET), SHEET, -600, gaps)).toBe(BOX);
    expect(releaseTo(at(250, PAGE), PAGE, -600, gaps)).toBe(SHEET);
  });

  test('caught on its way it stops there, and goes on by where it came from', () => {
    expect(releaseTo(at(70, BOX), null, 0, gaps)).toBe(SHEET);
    expect(releaseTo(at(60, BOX), null, 0, gaps)).toBe(BOX);
    expect(releaseTo(at(90, SHEET), null, 0, gaps)).toBe(BOX);
    expect(releaseTo(at(100, SHEET), null, 0, gaps)).toBe(SHEET);
  });

  test('no more than 2,000 points a second are carried on', () => {
    expect(sendTo(surfaceAt(BOX, gaps), PAGE, gaps, 5000).v).toBe(2000);
  });
});
