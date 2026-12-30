// Where the photos of a pile lie (7.12, 7.34), and how the one in front goes to the back.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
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
/** A finger along `path`, let go at its last point. */
async function swipe(id: string, ...path: [x: number, y: number][]) {
  const pan = createGestureController(id);
  const at = ([translationX, translationY]: [number, number]) => ({
    translationX,
    translationY,
    velocityX: 0,
    velocityY: 0,
  });
  await act(async () => {
    pan.begin(at([0, 0]));
    pan.activate(at([0, 0]));
    for (const point of path) pan.update(at(point));
    pan.end(at(path.at(-1)!));
  });
  // The next frame: what moves is still on its way.
  await settle(20);
}
const inFront = () => screen.getByTestId('pile-Coffee').props.accessibilityLabel as string;
const count = () => screen.getByTestId('viewer-count');

describe.each([false, true])('a pile on the page, less motion: %s', (reduced) => {
  beforeEach(() => {
    mockReduced = reduced;
    jest.useFakeTimers();
    jest
      .requireActual<{ default: { measureInWindow: jest.Mock } }>(
        '@react-native/jest-preset/jest/MockNativeMethods',
      )
      .default.measureInWindow.mockImplementation((at: (...box: number[]) => void) =>
        at(120, 400, 240, 290),
      );
  });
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
