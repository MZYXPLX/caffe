// Where the photos of a pile lie (7.12, 7.34), and how the one in front goes to the back.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PersonPageView, useTickLine } from '../src/components/people/PersonPageView';
import type { OpenPage } from '../src/data';
import { cardAt, goesRound, MOVE_MS, nextFront, SWIPE } from '../src/lib/photoPile';
import { FLICK_SPEED } from '../src/theme';

let mockReduced = false;
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));

const PAGE: OpenPage = {
  state: 'open',
  you: false,
  name: 'Omar Farooq',
  initials: 'OF',
  scanned: true,
  picture: { uri: null },
  area: 'Gulberg',
  city: 'Lahore',
  since: '2026-06',
  coffee: { visits: 71, cafes: 11, newThisMonth: 4 },
  activities: { events: 14, eventsHosted: 6, hangouts: 9, hangoutsHosted: 7 },
  photos: [1, 2, 3].map((n) => ({ id: `photo-${n}`, uri: null, pile: 'coffee' as const })),
  prompts: [],
  communities: [],
  shared: [],
};
function Page() {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 24, right: 0, bottom: 0, left: 0 },
      }}
    >
      <PersonPageView page={PAGE} tick={useTickLine()} onCommunity={jest.fn()} />
    </SafeAreaProvider>
  );
}

const settle = (ms = 1000) => act(async () => jest.advanceTimersByTimeAsync(ms));
type Point = [x: number, y: number];
/** Before a swipe starts, the finger has gone this far. The phone counts on from there, from 0. */
const SLOP = 8;
/** A finger that goes along `path` and stays down. What it returns lets go, at the last point. */
async function hold(id: string, ...path: Point[]) {
  const pan = createGestureController(id);
  const [toX, toY] = path[0]!;
  const slop = SLOP / Math.hypot(toX, toY);
  const at = ([translationX, translationY]: Point) => ({
    translationX,
    translationY,
    absoluteX: 200 + toX * slop + translationX,
    absoluteY: 400 + toY * slop + translationY,
    velocityX: 0,
    velocityY: 0,
  });
  await act(async () => {
    pan.begin({ ...at([0, 0]), absoluteX: 200, absoluteY: 400 });
    pan.activate(at([0, 0]));
    // As on a phone: the first one says that nothing has moved yet.
    pan.update(at([0, 0]));
    for (const point of path) pan.update(at(point));
  });
  await settle(20);
  return async () => {
    await act(async () => pan.end(at(path.at(-1)!)));
    // The next frame: what moves is still on its way.
    await settle(20);
  };
}
/** The same, let go at once. */
async function swipe(id: string, ...path: Point[]) {
  await (
    await hold(id, ...path)
  )();
}
const drawn = getAnimatedStyle as unknown as (view: unknown) => {
  transform: Record<string, number | string>[];
  zIndex: number;
};
/** Where a photo is drawn now: from the middle of its pile, its turn, and its place in the depth. */
function lies(photo: 1 | 2 | 3, where: 'page' | 'opened' = 'page') {
  const { transform, zIndex } = drawn(
    screen
      .getAllByTestId(`pile-card-photo-${photo}`, { includeHiddenElements: true })
      .at(where === 'page' ? 0 : -1),
  );
  const { translateX, translateY, rotate } = Object.assign({}, ...transform);
  return { x: translateX as number, y: translateY as number, turn: parseFloat(rotate), zIndex };
}
const inFront = () => screen.getByTestId('pile-Coffee').props.accessibilityLabel as string;
const count = () => screen.getByTestId('viewer-count');

function start(reduced: boolean) {
  mockReduced = reduced;
  jest.useFakeTimers();
  jest
    .requireActual<{ default: { measureInWindow: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    )
    .default.measureInWindow.mockImplementation((at: (...box: number[]) => void) =>
      at(120, 400, 240, 290),
    );
}

// What is drawn, not only which one is in front: the page is not drawn again while a photo moves.
describe('how the photos move (19.1, Photo piles)', () => {
  beforeEach(() => start(false));
  afterEach(() => jest.useRealTimers());

  it('follows the finger, slides out and goes behind, and the next one takes its place', async () => {
    await render(<Page />);
    const [first, second, third] = [lies(1), lies(2), lies(3)];
    const letGo = await hold('pile-pan-Coffee', [-20, 0], [-60, 0]);
    expect(lies(1).x).toBeCloseTo(first.x - 60);
    expect(lies(1).turn).toBeCloseTo(first.turn - 2.4);
    expect(lies(2)).toEqual(second);

    await letGo();
    await settle(60);
    // On its way out, still on top.
    expect(lies(1).x).toBeLessThan(first.x - 100);
    expect(lies(1).zIndex).toBeGreaterThan(lies(2).zIndex);
    expect(lies(2).x).toBeLessThan(second.x);
    await settle(60);
    // Behind the others, on its way back.
    expect(lies(1).zIndex).toBeLessThan(lies(3).zIndex);

    await settle();
    expect([lies(2), lies(3), lies(1)]).toEqual([first, second, third]);
  });

  it('springs back after a short swipe', async () => {
    await render(<Page />);
    const first = lies(1);
    const letGo = await hold('pile-pan-Coffee', [-30, 0]);
    expect(lies(1).x).toBeCloseTo(first.x - 30);
    await letGo();
    expect(lies(1).x).toBeLessThan(first.x);
    await settle();
    expect(lies(1).x).toBeCloseTo(first.x, 1);
  });

  it('opens straight and in the middle, and follows the finger down', async () => {
    await render(<Page />);
    await fireEvent.press(screen.getByTestId('pile-Coffee'));
    await settle();
    expect(lies(1, 'opened')).toMatchObject({ x: 0, y: 0, turn: 0 });
    const down = () => {
      const { transform } = drawn(screen.getByTestId('viewer-print'));
      return Object.assign({}, ...transform).translateY as number;
    };
    expect(down()).toBeCloseTo(0);
    const letGo = await hold('viewer-pan', [1, 20], [30, 80]);
    expect(down()).toBeCloseTo(80);
    // It was going down, so it does not go to the side any more.
    expect(lies(1, 'opened').x).toBeCloseTo(0);
    await letGo();
    await settle();
    expect(down()).toBeCloseTo(0, 1);
  });
});

describe.each([false, true])('a pile on the page, less motion: %s', (reduced) => {
  beforeEach(() => start(reduced));
  afterEach(() => jest.useRealTimers());

  it('goes round, also when the next swipe does not wait for the last', async () => {
    await render(<Page />);
    await swipe('pile-pan-Coffee', [-80, 0]);
    expect(inFront()).toMatch(/2 of 3/);
    await swipe('pile-pan-Coffee', [90, 0]);
    expect(inFront()).toMatch(/3 of 3/);
    await swipe('pile-pan-Coffee', [-80, 0]);
    await settle();
    expect(inFront()).toMatch(/1 of 3/);
    await swipe('pile-pan-Coffee', [-30, 0]);
    await settle();
    expect(inFront()).toMatch(/1 of 3/);
  });

  it('opens at the photo in front and goes back into its pile', async () => {
    await render(<Page />);
    await swipe('pile-pan-Coffee', [-80, 0]);
    await settle();
    await fireEvent.press(screen.getByTestId('pile-Coffee'));
    await settle();
    expect(count()).toHaveTextContent('2 of 3');
    await swipe('viewer-pan', [12, 3], [140, 60]);
    await settle();
    expect(count()).toHaveTextContent('3 of 3');
    // A little down: it stays.
    await swipe('viewer-pan', [2, 12], [4, 60]);
    await settle();
    expect(count()).toBeOnTheScreen();
    await swipe('viewer-pan', [2, 12], [4, 160]);
    await settle();
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(inFront()).toMatch(/3 of 3/);
  });
});

it('sends the photo in front to the back of its pile, whatever moment it is stopped at', () => {
  const look = { side: 1, width: 204, opened: 0 } as const;
  const still = { front: 0, drag: 0, leaving: 0, from: 0, clock: 0 } as const;
  const lie = (front: number) => [0, 1, 2].map((at) => cardAt(at, 3, { ...still, front }, look));
  const ended = [0, 1, 2].map((at) =>
    cardAt(at, 3, { ...still, leaving: -1, clock: MOVE_MS }, look),
  );
  // Where the move ends is where the next order lies: nothing jumps.
  lie(1).forEach((place, at) => {
    for (const key of ['x', 'y', 'turn', 'shade'] as const)
      expect(ended[at]![key]).toBeCloseTo(place[key], 5);
  });
  expect(lie(1).map(({ depth }) => depth)).toEqual([1, 3, 2]);
});

it('is let go into its place, or goes round after a long swipe or a flick', () => {
  const small = (dx: number, speed = 0) => goesRound(dx, speed, SWIPE.small, FLICK_SPEED);
  expect(small(20)).toBe(false);
  expect(small(-SWIPE.small - 1)).toBe(true);
  expect(small(20, 900)).toBe(true);
  expect([nextFront(0, 3), nextFront(2, 3), nextFront(0, 1)]).toEqual([1, 0, 0]);
});
