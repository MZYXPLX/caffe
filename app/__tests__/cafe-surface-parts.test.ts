// How the parts of the box, the sheet and the full page go along with the café's surface: two copies of one part
// lie on each other all the way, and one of them shows (lib/cafeSurface/parts.ts).
import {
  bubbleAt,
  cameraAt,
  endsShort,
  groundAt,
  partLook,
  type End,
  type Grounds,
  type Look,
  type Spot,
  type Spots,
} from '../src/lib/cafeSurface/parts';

const grounds: Grounds = {
  box: { top: 560, bottom: 740 },
  sheet: { top: 430, bottom: 742 },
  page: { top: 296, bottom: 750 },
  side: 16,
  width: 390,
  radius: 24,
};
const spots: Spots = {
  'box handle': { x: 177, y: 570, w: 36, h: 4 },
  'sheet handle': { x: 177, y: 440, w: 36, h: 4 },
  'box name': { x: 36, y: 584, w: 150, h: 30 },
  'sheet name': { x: 36, y: 454, w: 180, h: 36 },
  'sheet rating': { x: 36, y: 494, w: 200, h: 24 },
  'sheet main': { x: 36, y: 670, w: 160, h: 56 },
  'page name': { x: 20, y: 312, w: 300, h: 36 },
  'page rating': { x: 20, y: 352, w: 200, h: 24 },
  'page main': { x: 20, y: 680, w: 190, h: 56 },
};
const look = (end: End, name: string | undefined, place: number, wider = false, pairs = true) =>
  partLook({ end, name, wider }, place, place, place, spots, grounds, pairs);
/** Where it is drawn: its top left corner and its width. */
function drawn({ x, y, w }: Spot, { transform }: Look) {
  const [{ translateX }, { translateY }, { scaleX }] = transform;
  return { left: x + translateX + (w * (1 - scaleX)) / 2, top: y + translateY, w: w * scaleX };
}
const WAY = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];

describe('the lines that leave the sheet, on the way to the page and back', () => {
  // On a short phone the page begins lower than the sheet: its name goes down 70, its buttons only 14.
  const short: Spots = {
    ...spots,
    'sheet last': { x: 36, y: 550, w: 318, h: 110 },
    'page name': { x: 20, y: 454 + 70, w: 300, h: 36 },
    'page main': { x: 20, y: 670 + 14, w: 190, h: 56 },
  };
  /** `first`: the lines run ahead of the surface, on the way back too. */
  const line = (place: number, first = place, all = short) =>
    partLook({ end: 'sheet', name: 'last' }, place, first, place, all, grounds, true);
  const under = (place: number, { transform }: Look) =>
    short['sheet last']!.y + 110 + transform[1].translateY - (670 + 14 * (place - 1));

  it('are gone before a button reaches them', () => {
    const stays: Look = {
      opacity: 1,
      transform: [{ translateX: 0 }, { translateY: 21 }, { scaleX: 1 }],
    };
    expect(under(1.3, stays)).toBeGreaterThan(0);
    for (const first of [0, -0.2, 0.2]) {
      for (let on = 0.02; on < 1; on += 0.02) {
        const now = line(1 + on, Math.max(1, 1 + on + first));
        if (now.opacity > 0) expect(under(1 + on, now)).toBeLessThanOrEqual(0);
      }
    }
  });

  it('take half of the way where nothing comes near them', () => {
    expect(line(1.3, 1.3, { ...short, 'page name': spots['page name'] }).opacity).toBeGreaterThan(
      0.2,
    );
  });
});

describe('a part that is at two of the three', () => {
  it('has its two copies on each other all the way', () => {
    for (const on of WAY) {
      const handle = look('sheet', 'handle', on);
      expect(handle.opacity + look('box', 'handle', on).opacity).toBe(1);
      expect(drawn(spots['sheet handle']!, handle).top).toBeCloseTo(570 - 130 * on);
      for (const name of ['name', 'rating', 'main']) {
        const wider = name === 'main';
        const sheet = look('sheet', name, 1 + on, wider);
        const page = look('page', name, 1 + on, wider);
        // A copy that does not show has not been moved.
        const both = [sheet, page].filter(({ opacity }) => opacity > 0);
        for (const one of both) {
          const spot = spots[`${one === sheet ? 'sheet' : 'page'} ${name}`]!;
          const from = spots[`sheet ${name}`]!;
          const to = spots[`page ${name}`]!;
          const at = drawn(spot, one);
          expect(at.top).toBeCloseTo(from.y + (to.y - from.y) * on);
          expect(at.left).toBeCloseTo(from.x + (to.x - from.x) * on);
          if (wider) expect(at.w).toBeCloseTo(from.w + (to.w - from.w) * on);
        }
        expect(sheet.opacity + page.opacity).toBeCloseTo(1);
      }
    }
  });

  it('never takes a chip across the name: from under it to beside it, it goes and comes', () => {
    const under: Spots = {
      ...spots,
      'sheet chip': { x: 36, y: 494, w: 90, h: 24 },
      'page chip': { x: 280, y: 318, w: 90, h: 24 },
    };
    const chip = (end: End, place: number, all = under) =>
      partLook({ end, name: 'chip' }, place, place, place, all, grounds, true);
    for (const on of WAY) {
      const [sheet, page] = [chip('sheet', 1 + on), chip('page', 1 + on)];
      // Each stays on its own side: the one goes with the name, the other comes up with the rating.
      expect(sheet.transform[0].translateX).toBeLessThanOrEqual(0);
      expect(Math.abs(page.transform[0].translateX)).toBeLessThanOrEqual(16);
      expect(Math.min(sheet.opacity, page.opacity)).toBe(0);
    }
    expect([chip('sheet', 1).opacity, chip('page', 2).opacity]).toEqual([1, 1]);
    // Beside the name at both, it travels with it.
    const beside: Spots = { ...under, 'sheet chip': { x: 264, y: 460, w: 90, h: 24 } };
    expect(chip('page', 1.5, beside).transform[0].translateX).toBeCloseTo(-8);
  });

  it('shows one of them at each stop', () => {
    const shows = (place: number) =>
      (['box', 'sheet', 'page'] as const).map((end) => look(end, 'name', place).opacity);
    expect(shows(0)).toEqual([1, 0, 0]);
    expect(shows(1)).toEqual([0, 1, 0]);
    expect(shows(2)).toEqual([0, 0, 1]);
  });

  it('fades between a rating of two lines and one of one, and never jumps', () => {
    const two: Spots = { ...spots, 'sheet rating': { ...spots['sheet rating']!, h: 48 } };
    const at = (place: number) =>
      partLook({ end: 'sheet', name: 'rating' }, place, place, place, two, grounds, true).opacity;
    expect(at(1.05)).toBe(1);
    expect(at(1.3)).toBeGreaterThan(0.2);
    expect(at(1.3)).toBeLessThan(0.8);
    expect(at(1.6)).toBe(0);
  });

  it('keeps the second line of a rating on the page off the cups of the sheet', () => {
    const two: Spots = { ...spots, 'page rating': { ...spots['page rating']!, h: 48 } };
    for (const on of WAY) {
      const rating = partLook(
        { end: 'page', name: 'rating' },
        1 + on,
        1 + on,
        1 + on,
        two,
        grounds,
        true,
      );
      const cups = look('sheet', undefined, 1 + on);
      expect(rating.opacity * cups.opacity).toBeLessThan(0.1);
    }
  });
});

describe('a sheet that is not laid out yet as the surface goes', () => {
  const none: Spots = { 'box name': spots['box name']! };
  const at = (end: End, name: string | undefined, place: number, all: Spots, arrived: number) =>
    partLook({ end, name }, place, place, place, all, grounds, true, arrived);

  it('leaves the name there all the way, and nothing of its own to be seen', () => {
    // A spring swings a little past the sheet before it stands.
    for (const place of [...WAY, 1, 1.02]) {
      expect(at('box', 'name', place, none, 0).opacity).toBe(1);
      expect(at('sheet', 'name', place, none, 0).opacity).toBe(0);
      expect(at('sheet', undefined, place, none, 0).opacity).toBe(0);
    }
    // What only the box has leaves as ever.
    expect(at('box', undefined, 0.95, none, 0).opacity).toBe(0);
  });

  it('then takes the name over at once, and lets its own lines fade in', () => {
    for (const place of [0.8, 1, 1.02]) {
      const names = (['box', 'sheet', 'page'] as const).map((end) =>
        at(end, 'name', place, spots, 0.1),
      );
      expect(Math.max(...names.map((one) => one.opacity))).toBe(1);
    }
    expect(at('sheet', undefined, 1, spots, 0.1).opacity).toBeCloseTo(0.1);
    expect(at('sheet', undefined, 1.01, spots, 0.1).opacity).toBeLessThan(0.15);
    expect(at('sheet', undefined, 1, spots, 1).opacity).toBe(1);
  });
});

describe('a part that is at one of them', () => {
  it('leaves in the first half of the way and comes in the second, with the name', () => {
    expect(look('box', undefined, 0.3).opacity).toBeLessThan(0.3);
    expect(look('box', undefined, 0.3).transform[1].translateY).toBeCloseTo(-39);
    expect(look('box', undefined, 0.5).opacity).toBe(0);
    expect(look('sheet', undefined, 0.2).opacity).toBe(0);
    expect(look('sheet', undefined, 0.95).opacity).toBeGreaterThan(0.8);
  });

  it('does not pair the names of two cafés', () => {
    const box = look('box', 'name', 0.3, false, false);
    const sheet = look('sheet', 'name', 0.3, false, false);
    expect(box.opacity).toBeGreaterThan(0);
    expect(box.opacity).toBeLessThan(1);
    expect(sheet.opacity).toBe(0);
  });

  it('stands still before the phone has laid anything out', () => {
    const early = partLook({ end: 'sheet', name: 'name' }, 0.9, 0.9, 0.9, {}, grounds, true);
    expect(early.opacity).toBeGreaterThan(0);
    expect(early.transform[1].translateY).toBeGreaterThan(0);
  });
});

it('draws the surface from the box to the edges of the screen', () => {
  expect(groundAt(0, grounds)).toMatchObject({ top: 560, bottom: 740, wide: 358, radius: 24 });
  expect(groundAt(1, grounds)).toMatchObject({ top: 430, bottom: 742, wide: 358, night: 0 });
  expect(groundAt(2, grounds)).toMatchObject({ top: 296, bottom: 750, wide: 390, radius: 0 });
  expect(groundAt(2, grounds).night).toBe(1);
});

it('brings the café in front to where the page draws it, and leaves the map alone before that', () => {
  const camera = { from: { x: 120, y: 380 }, to: { x: 195, y: 250 }, zoom: 1.4 };
  const top = 128;
  for (const map of [0, 0.4, 1]) {
    expect(cameraAt(map, camera, top)).toEqual({ x: 0, y: 0, scale: 1 });
  }
  const { x, y, scale } = cameraAt(2, camera, top);
  expect(scale).toBeCloseTo(1.4);
  // What moves begins at the map's own top.
  expect(x + scale * camera.from.x).toBeCloseTo(195);
  expect(top + y + scale * (camera.from.y - top)).toBeCloseTo(250);
});

test('the bubbles go from the café on the map to the café in the picture, with the café', () => {
  const camera = { from: { x: 147, y: 380 }, to: { x: 195, y: 250 }, zoom: 1.4 };
  // 24 to the right of the café's middle, and 32 above where it stands.
  const bubble = { x: 171, y: -32 };
  const there = { left: 228, top: 205 };
  const onScreen = (map: number) => {
    const { x, y } = bubbleAt(map, bubble, camera, there);
    return { x: there.left + x, y: there.top + y };
  };
  expect(onScreen(1)).toEqual({ x: 171, y: 348 });
  expect(onScreen(1.5)).toEqual({ x: 199.5, y: 276.5 });
  expect(onScreen(2)).toEqual({ x: 228, y: 205 });
});

test('the picture comes sooner where the map would end inside the screen, and is always wide enough', () => {
  const at = (x: number) => ({ from: { x, y: 380 }, to: { x: 195, y: 250 }, zoom: 1.4 });
  expect(endsShort(at(147), 390)).toBe(false);
  expect([50, 335].map((x) => endsShort(at(x), 390))).toEqual([true, true]);
  for (const x of [50, 335])
    for (const on of [0, 0.25, 0.5, 0.75, 1]) {
      const map = cameraAt(1 + on, at(x), 0);
      const picture = cameraAt(1 + on, at(x), 0, 1.4);
      const ends = [map, picture].map((one) => [one.x, one.x + one.scale * 390] as const);
      expect(Math.min(...ends.map(([left]) => left))).toBeLessThanOrEqual(0.001);
      expect(Math.max(...ends.map(([, right]) => right))).toBeGreaterThanOrEqual(389.999);
    }
});
