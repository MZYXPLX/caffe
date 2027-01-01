// A very small phone and the largest text: what gives way so that no line is cut and nothing is covered.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import TypeLinkCode from '../src/app/l/index';
import { BOX_CLOSE, fitBox, WHOLE, type BoxPart } from '../src/lib/map/boxFit';
import { besideShift } from '../src/components/map/ScrollMap';
import { LetSee } from '../src/components/cafe/BeingHere';
import { PartsText, Text } from '../src/components/ui';
import {
  columns,
  FRONT_HIGHEST_LARGE,
  frontRow,
  MARKS_ABOVE,
  MARKS_ROOM_SHORT,
  marksAt,
  marksFit,
  STEM,
} from '../src/lib/map/scroll';
import { UNSEEN } from '../src/theme';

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

describe('a community mark on a short phone touches the name of its own café (5.6, 5.15)', () => {
  const [, middle, last] = columns(360) as [number, number, number];
  const row = (marks: number, more = 0) => ({ marks: Array(marks).fill({}), more }) as never;
  const across = (marks: number) => marks * 32 + (marks - 1) * 4;
  /** Where the marks stand from the left, moved by `dx`, for a café `x` across. */
  const from = (x: number, marks: number, dx: number) =>
    Math.min(Math.max(x - across(marks) / 2, 8), 360 - 8 - across(marks)) + dx;
  /** The map of a phone of 360 by 640 with the line over it, and its usual boxes. */
  const front = (covered: number) => frontRow(349, covered, false);

  it('stands right on the name over the usual boxes: the map leaves it the room', () => {
    for (const covered of [160, 170, 178, 181]) {
      const ground = front(covered);
      expect(marksFit(ground, 0)).toBe(true);
      const { down, across: aside } = marksAt(ground, ground, 0, MARKS_ROOM_SHORT, 0);
      expect(aside).toBe(0);
      // Under the edge of the map, and with no more than its stem over the name.
      const top = ground - MARKS_ABOVE + down;
      expect(top).toBeGreaterThanOrEqual(MARKS_ROOM_SHORT);
      expect(ground - 104 - (top + 32)).toBeLessThanOrEqual(STEM);
    }
  });

  it('comes down for it with the largest text too, where the box leaves the room', () => {
    expect(marksFit(frontRow(333, 160, false, true), 0)).toBe(true);
    expect(frontRow(333, 202, false, true)).toBe(FRONT_HIGHEST_LARGE);
  });

  it('is beside the name, never half way, where the front row rests with no room for it', () => {
    for (let ground = FRONT_HIGHEST_LARGE; !marksFit(ground, 0); ground += 1) {
      const at = marksAt(ground, ground, 0, MARKS_ROOM_SHORT, 1);
      expect(at).toEqual({ down: STEM, across: 1, drop: 1 });
    }
  });

  it('touches the end of the name there', () => {
    const { dx } = besideShift(row(1), middle, 360, { width: 88, height: 40 }, true, true);
    // No room on the right, before the buttons: its right side is the left end of the name.
    expect(from(middle, 1, dx) + 32).toBe(middle - 44);
    const right = besideShift(row(1), 84, 360, { width: 88, height: 40 }, true, true);
    expect(from(84, 1, right.dx)).toBe(84 + 44);
  });

  it('touches the name as it is in focus, which is shorter and not where the longer one was', () => {
    const wide = { width: 148, height: 40 };
    const { dx, dy } = besideShift(row(1), middle, 360, wide, true, true, 90);
    // The longer name has moved both 10 to the left of the buttons.
    expect(from(middle, 1, dx) + 32).toBe(middle - 10 - 45);
    expect(dy).toBe(STEM + 32 + 20 - 16);
  });

  it.each([1, 2, 3])(
    'hangs %i on a name that slid off its café, not on the café further away',
    (marks) => {
      const label = { width: 126, height: 40 };
      const { dx, dy } = besideShift(row(marks), last, 360, label, true, true);
      const left = from(last, marks, dx);
      const end = 360 - 104 - 12;
      expect(left).toBeGreaterThanOrEqual(end - label.width - 10);
      // Clear of its own café, and right under the name.
      expect(left + across(marks)).toBeLessThanOrEqual(last - 40);
      expect(dy).toBe(STEM + 32 + label.height);
    },
  );

  it('keeps the gap as drawn on a usual phone (5.7)', () => {
    const { dx } = besideShift(row(1), 200, 390, { width: 120, height: 26 });
    expect(200 - 16 + dx).toBe(200 + 60 + 14);
  });
});

it('draws no dot where a line of parts breaks, and keeps its words (10.1)', async () => {
  await render(<PartsText variant="small">6 punches = 1 free drink · Gulberg III</PartsText>);
  const line = () => screen.getByLabelText('6 punches = 1 free drink · Gulberg III');
  const words = '6 punches = 1 free drink · Gulberg III';
  const said = () => screen.getByText(/Gulberg/);
  const breaks = (...lines: string[]) =>
    fireEvent(line(), 'textLayout', { nativeEvent: { lines: lines.map((text) => ({ text })) } });
  await breaks(words);
  expect(screen.queryByText('·')).toBeNull();
  await breaks('6 punches = 1 free drink ', '· Gulberg III');
  expect(StyleSheet.flatten(screen.getByText('·').props.style).color).toBe(UNSEEN);
  expect(said()).toHaveTextContent(words);
  await breaks(words);
  expect(screen.queryByText('·')).toBeNull();
});

it('draws no loose dot in any plain line of facts either (7.1)', async () => {
  const words = '1 min walk · Open until 6 pm';
  await render(<Text variant="small">{words}</Text>);
  const breaks = (...lines: string[]) =>
    fireEvent(screen.getByText(/Open until/), 'textLayout', {
      nativeEvent: { lines: lines.map((text) => ({ text })) },
    });
  await breaks(words);
  expect(screen.queryByText('·')).toBeNull();
  await breaks('1 min walk · ', 'Open until 6 pm');
  expect(StyleSheet.flatten(screen.getByText('·').props.style).color).toBe(UNSEEN);
  expect(screen.getByText(/Open until/)).toHaveTextContent(words);
  await breaks(words);
  expect(screen.queryByText('·')).toBeNull();
});

it('hides the dot before "Let friends see you" only where that goes under the words (7.1)', async () => {
  await render(<LetSee words="Friends don't see you" onLetSee={jest.fn()} />);
  const dot = () => StyleSheet.flatten(screen.getByText('·').props.style).color;
  const tall = (testID: string, height: number) =>
    fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { height } } });
  await tall('let-see-words', 20);
  await tall('let-see', 20);
  expect(dot()).not.toBe(UNSEEN);
  await tall('let-see-words', 40);
  await tall('let-see', 84);
  expect(dot()).toBe(UNSEEN);
});
