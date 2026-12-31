// Where the photos of a pile lie (7.12, 7.34), and how the one in front goes to the back.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PersonPageView, useTickLine } from '../src/components/people/PersonPageView';
import type { OpenPage } from '../src/data';
import { ease } from '../src/lib/motion';
import { FORWARD_MS, goesRound, nextFront, SWIPE } from '../src/lib/photoPile';
import { FLICK_SPEED, PAPER_BEHIND } from '../src/theme';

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
function Page({ page = PAGE }: { page?: OpenPage }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 24, right: 0, bottom: 0, left: 0 },
      }}
    >
      <PersonPageView page={page} tick={useTickLine()} onCommunity={jest.fn()} />
    </SafeAreaProvider>
  );
}

const settle = (ms = 1000) => act(async () => jest.advanceTimersByTimeAsync(ms));
type Point = [x: number, y: number];
/** A swipe starts once the finger has gone this far. The phone counts its translation from there, from 0. */
const SLOP = 8;
/** A finger that goes along `path`, from where it came down, and stays down. What it returns lets go. */
async function hold(id: string, wait: number, ...path: Point[]) {
  const pan = createGestureController(id);
  const [toX, toY] = path[0]!;
  const slop = SLOP / Math.hypot(toX, toY);
  const start: Point = [toX * slop, toY * slop];
  const at = ([x, y]: Point) => ({
    translationX: x - start[0],
    translationY: y - start[1],
    absoluteX: 200 + x,
    absoluteY: 400 + y,
    velocityX: 0,
    velocityY: 0,
  });
  await act(async () => {
    pan.begin({ ...at(start), absoluteX: 200, absoluteY: 400 });
    pan.activate(at(start));
    // As on a phone: the first one says that nothing has moved yet.
    pan.update(at(start));
    for (const point of path) pan.update(at(point));
  });
  await settle(wait);
  // The next frame: what moves is still on its way.
  return async (after = 20) => {
    await act(async () => pan.end(at(path.at(-1)!)));
    await settle(after);
  };
}
/** The same, let go at once. */
async function swipe(id: string, ...path: Point[]) {
  await (
    await hold(id, 20, ...path)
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
/** The paper of a photo of the small pile: white, 0, to grey, 1. */
function paper(photo: number): number {
  type Seen = { props: { style?: object }; children: (Seen | string)[] };
  const find = (view: Seen): Seen | undefined =>
    (StyleSheet.flatten(view.props.style) as { backgroundColor?: string } | undefined)
      ?.backgroundColor === PAPER_BEHIND
      ? view
      : view.children.reduce<Seen | undefined>(
          (found, child) => found ?? (typeof child === 'string' ? undefined : find(child)),
          undefined,
        );
  const card = screen.getAllByTestId(`pile-card-photo-${photo}`)[0] as unknown as Seen;
  return (drawn(find(card)) as unknown as { opacity: number }).opacity;
}
const FRAME = 16;
/** The most of its way that something on the out curve goes in one frame. */
const quickest = (ms: number) =>
  Math.max(
    ...Array.from(
      { length: ms },
      (_, t) => ease.out(Math.min(1, (t + FRAME) / ms)) - ease.out(t / ms),
    ),
  );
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
    const letGo = await hold('pile-pan-Coffee', 20, [-20, 0], [-60, 0]);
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

  // A new touch used to put the photo that was still leaving in its place at once: up to 230 points in one
  // frame. What is not in the hand has to go on as it went, in the small pile and in the opened one.
  it.each(['page', 'opened'] as const)(
    'takes the next photo while the last ones still glide, on the %s',
    async (where) => {
      await render(<Page />);
      if (where === 'opened') {
        await fireEvent.press(screen.getByTestId('pile-Coffee'));
        await settle();
      }
      const id = where === 'page' ? 'pile-pan-Coffee' : 'viewer-pan';
      const [front, second, third] = [lies(1, where), lies(2, where), lies(3, where)];
      const all = () => ([1, 2, 3] as const).map((photo) => lies(photo, where));
      const steps: { photo: number; far: number; turned: number }[] = [];
      /** On, frame by frame. */
      const watch = async (ms: number, held?: number) => {
        for (let past = 0; past < ms; past += FRAME) {
          const before = all();
          await settle(FRAME);
          all().forEach(({ x, y, turn }, i) => {
            const was = before[i]!;
            if (i + 1 !== held) {
              steps.push({
                photo: i + 1,
                far: Math.hypot(x - was.x, y - was.y),
                turned: Math.abs(turn - was.turn),
              });
            }
          });
        }
      };
      /** The next one in the hand: nothing else has moved when it comes, not even by a point. */
      const take = async (photo: 1 | 2 | 3) => {
        const before = all();
        const letGo = await hold(id, 0, [-20, 0], [-100, 0]);
        all().forEach((now, i) => {
          if (i + 1 === photo) expect(now.x).toBeCloseTo(front.x - 100);
          else
            expect([now.x, now.y, now.turn]).toEqual([before[i]!.x, before[i]!.y, before[i]!.turn]);
        });
        return letGo;
      };
      await (
        await take(1)
      )();
      // Out, and just behind the others: the finger is back.
      await watch(128);
      const letSecondGo = await take(2);
      await watch(48, 2);
      await letSecondGo(0);
      await watch(64);
      // The first two are still gliding.
      expect(lies(1, where).x).not.toBeCloseTo(third.x, 0);
      expect(lies(2, where).x).toBeLessThan(front.x - 60);
      const letThirdGo = await take(3);
      await watch(48, 3);
      await letThirdGo(0);
      await watch(600);

      // All three went round once.
      const { zIndex: _, ...place } = front;
      expect(lies(1, where)).toMatchObject(place);
      expect([lies(2, where), lies(3, where)]).toEqual([second, third]);
      // Going out is the quickest thing a photo does: its whole way in 120 ms.
      const width = where === 'page' ? 204 : 318;
      const share = quickest(120);
      for (const { far, turned } of steps) {
        expect(far).toBeLessThan(share * (width * 1.02 + 20));
        expect(turned).toBeLessThan(share * 20);
      }
    },
  );

  it('changes the colour of the paper in a straight line', async () => {
    await render(<Page />);
    expect([1, 2, 3].map((photo) => paper(photo))).toEqual([0, 0.5, 1]);
    await swipe('pile-pan-Coffee', [-20, 0], [-80, 0]);
    const from = paper(2);
    await settle(FORWARD_MS / 4);
    const quarter = paper(2);
    await settle(FORWARD_MS / 4);
    // As much in the second quarter as in the first, and as much on one paper as on the other.
    expect(paper(2) - quarter).toBeCloseTo(quarter - from, 1);
    expect(paper(3) - 0.5).toBeCloseTo(paper(2), 5);
    await settle();
    expect([2, 3, 1].map((photo) => paper(photo))).toEqual([0, 0.5, 1]);
  });

  it('springs back after a short swipe', async () => {
    await render(<Page />);
    const first = lies(1);
    const letGo = await hold('pile-pan-Coffee', 20, [-30, 0]);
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
    const letGo = await hold('viewer-pan', 20, [1, 20], [30, 80]);
    expect(down()).toBeCloseTo(80);
    // It was going down, so it does not go to the side any more.
    expect(lies(1, 'opened').x).toBeCloseTo(0);
    await letGo();
    await settle();
    expect(down()).toBeCloseTo(0, 1);
  });
});

describe.each([false, true])('a pile of real photos opens, less motion: %s', (reduced) => {
  beforeEach(() => start(reduced));
  afterEach(() => jest.useRealTimers());
  const photos = PAGE.photos.map((photo) => ({ ...photo, uri: `https://photos.test/${photo.id}` }));
  const seen = (view: { props: { style?: unknown } }) =>
    (StyleSheet.flatten(view.props.style as object) as { opacity?: number }).opacity ?? 1;
  const viewer = () => seen(screen.getByTestId('photo-viewer', { includeHiddenElements: true }));
  /** The page's own pile: its box is the one that goes. */
  const pile = () =>
    seen(screen.getByTestId('pile-Coffee', { includeHiddenElements: true }).parent as never);
  const open = async () => {
    await render(<Page page={{ ...PAGE, photos }} />);
    await fireEvent.press(screen.getByTestId('pile-Coffee'));
  };
  const show = (n: number) =>
    fireEvent(
      screen.getAllByTestId(`photo-photo-${n}`, { includeHiddenElements: true }).at(-1)!,
      'display',
    );

  it('keeps the small pile until every photo is drawn: before that there are empty boxes', async () => {
    await open();
    await show(1);
    await show(2);
    await settle(50);
    expect([pile(), viewer()]).toEqual([1, 0]);
    await show(3);
    expect([pile(), viewer()]).toEqual([0, 1]);
    await settle();
    expect(lies(1, 'opened')).toMatchObject({ x: 0, y: 0, turn: 0 });
  });

  it('is back in the small pile before the opened one goes: between the two there is no empty frame', async () => {
    await open();
    await settle();
    expect([pile(), viewer()]).toEqual([0, 1]);
    await fireEvent.press(screen.getByTestId('viewer-close'));
    const seenOnTheWay: string[] = [];
    // One timer at a time: the test's frames take no time at all.
    for (let i = 0; i < 200 && jest.getTimerCount(); i += 1) {
      await act(async () => jest.advanceTimersToNextTimerAsync());
      const viewer = screen.queryByTestId('photo-viewer', { includeHiddenElements: true });
      seenOnTheWay.push(`${pile() ? 'pile' : ''}${viewer ? 'viewer' : ''}`);
    }
    expect([...new Set(seenOnTheWay)]).toEqual(['pileviewer', 'pile']);
  });

  it('does not wait long for a photo that is slow', async () => {
    await open();
    expect([pile(), viewer()]).toEqual([1, 0]);
    await settle(200);
    expect([pile(), viewer()]).toEqual([0, 1]);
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

it('is let go into its place, or goes round after a long swipe or a flick', () => {
  const small = (dx: number, speed = 0) => goesRound(dx, speed, SWIPE.small, FLICK_SPEED);
  expect(small(20)).toBe(false);
  expect(small(-SWIPE.small - 1)).toBe(true);
  expect(small(20, 900)).toBe(true);
  expect([nextFront(0, 3), nextFront(2, 3), nextFront(0, 1)]).toEqual([1, 0, 0]);
});
