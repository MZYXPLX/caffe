// A very small phone and the largest text: what gives way so that no line is cut and nothing is covered.
import { render, screen } from '@testing-library/react-native';

import TypeLinkCode from '../src/app/l/index';
import { BOX_CLOSE, fitBox, WHOLE, type BoxPart } from '../src/lib/map/boxFit';
import { BUTTONS_TALL, MARKS_ABOVE, marksAt, marksCeiling, STEM } from '../src/lib/map/scroll';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), canGoBack: () => true }) }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

/** Grove's box at 200% on a phone of 360 by 640, as the phone measured it. */
const GROVE: BoxPart[] = [
  { key: 'name', tall: 54, rank: 0 },
  { key: 'walk', tall: 34, rank: 4 },
  { key: 'hours', tall: 34, rank: 3 },
  { key: 'reward', tall: 32, rank: 2 },
  { key: 'cups', tall: 18, rank: 6, inRow: true },
];
const FRIENDS: BoxPart = { key: 'friends', tall: 64, rank: 1 };

const out = (parts: BoxPart[], room: number) => [...fitBox(parts, room).out].sort();
const tall = (parts: BoxPart[], left: ReadonlySet<string>) => {
  const kept = parts.filter(({ key }) => !left.has(key));
  const rows = kept.filter(({ inRow }) => !inRow).length;
  return (
    BOX_CLOSE.top +
    kept.reduce((sum, part) => sum + (part.tall ?? 0), 0) +
    (rows - 1) * BOX_CLOSE.gap +
    BOX_CLOSE.bottom
  );
};

describe('the box over the map', () => {
  it('stays as drawn where all of it has room, and until its lines are measured', () => {
    expect(fitBox(GROVE, 230)).toEqual(WHOLE);
    expect(fitBox([...GROVE, { key: 'offer', tall: undefined, rank: 7 }], 100)).toEqual(WHOLE);
  });

  it('moves its lines closer first, and gives up the cups before any words', () => {
    expect(fitBox(GROVE, 196)).toEqual({ close: true, out: new Set() });
    expect(out(GROVE, 180)).toEqual(['cups']);
  });

  it('then leaves out whole lines: the walk, the hours, and never the name or the reward before them', () => {
    expect(out(GROVE, 150)).toEqual(['cups', 'walk']);
    expect(out(GROVE, 110)).toEqual(['cups', 'hours', 'walk']);
    expect(out([...GROVE, FRIENDS], 177)).toEqual(['cups', 'hours', 'walk']);
    expect(out(GROVE, 90)).toEqual(['cups', 'hours', 'reward', 'walk']);
    // Where a line has gone, the cups may have room again.
    expect(out(GROVE, 160)).toEqual(['walk']);
  });

  it('never needs more than it has, whatever the room', () => {
    for (let room = 70; room < 330; room += 1) {
      const fit = fitBox([...GROVE, FRIENDS], room);
      if (fit.close) expect(tall([...GROVE, FRIENDS], fit.out)).toBeLessThanOrEqual(room);
    }
  });
});

describe('a community mark near the top of the map', () => {
  it('keeps 8 clear of its edge while it stands over the name', () => {
    for (let ground = 250; ground >= MARKS_ABOVE + 8 - STEM; ground -= 1) {
      const { down, across } = marksAt(ground, ground, 0);
      expect(across).toBe(0);
      expect(ground - MARKS_ABOVE + down).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('the code of a one-time link (6.8)', () => {
  it.each([
    ['a usual phone', { width: 390, height: 844, fontScale: 1 }, true],
    ['a usual phone with the largest text', { width: 390, height: 844, fontScale: 2 }, false],
    ['a small phone', { width: 360, height: 640, fontScale: 1 }, false],
  ])('has the keyboard up at once only where the field stays in view: %s', async (_, phone, up) => {
    mockWindow = { ...phone, scale: 2 };
    await render(<TypeLinkCode />);
    expect(screen.getByLabelText('Code').props.autoFocus).toBe(up);
  });
});

it("keeps a community's mark clear of the buttons over it (8.16)", () => {
  // The search button from 36 to 84 px down, and a mark whose top would stand at 71.
  const end = 36 + BUTTONS_TALL;
  const ground = MARKS_ABOVE + end - 5;
  const under = marksCeiling(292, 360, 0, 36);
  const { down, across } = marksAt(ground, ground, under);
  expect(across).toBe(0);
  expect(down).toBeLessThan(STEM);
  expect(ground - MARKS_ABOVE + down).toBeGreaterThanOrEqual(end + 4);
  // Further left, and with no buttons, nothing is over it but the map's edge or "Location is off".
  expect(marksCeiling(200, 360, 60, 36)).toBe(60);
  expect(marksCeiling(292, 360, 0, -1)).toBe(0);
});
