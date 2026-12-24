// S1 step 8 crash fix: the scroll-up map must stay calm while it moves. A focus change redraws no
// café's Skia canvas, the gestures are made once (Gesture Handler re-sends a changed config to the
// phone and rebuilds its UI-thread handler, which it did mid-drag before), and bursts of focus
// changes settle without a render loop.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, Profiler } from 'react';
import {
  createGestureController,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import ExploreScreen from '../src/app/(tabs)/explore';
import { ScrollMap, type MapRow, type ScrollMapHandle } from '../src/components/map/ScrollMap';
import { drawnStyle } from '../testing/screenJson';
import { openBoard } from '../testing/world';

const mockHuts = jest.fn();
jest.mock('../src/components/map/CafeIconCanvasLoader', () => ({
  CafeIconCanvasLoader: (props: { look: { building: string } }) => {
    mockHuts(props.look.building);
    return null;
  },
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
let mockReduceMotion = true;
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
const mockRouter = { navigate: jest.fn(), push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/explore',
    useLocalSearchParams: () => ({}),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 780, scale: 3, fontScale: 1 }),
}));

let commits = 0;
const counted = () => {
  commits += 1;
};

beforeEach(async () => {
  jest.clearAllMocks();
  commits = 0;
  mockReduceMotion = true;
  await openBoard('5.1 Explore, the map');
});

async function renderMap() {
  await render(
    <Profiler id="explore" onRender={counted}>
      <ExploreScreen />
    </Profiler>,
  );
  await act(async () => {});
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 560 } },
  });
  await act(async () => {});
}

async function drag(dy: number, velocityY = 0) {
  const pan = createGestureController('scroll-map-pan');
  await act(async () => {
    pan.begin({ translationY: 0, velocityY: 0 });
    pan.activate({ translationY: 0, velocityY: 0 });
    pan.update({ translationY: dy / 2, velocityY });
    pan.update({ translationY: dy, velocityY });
    pan.end({ translationY: dy, velocityY });
  });
  await act(async () => {});
}

const focused = () =>
  screen
    .getAllByRole('button', { selected: true })
    .find((element) => String(element.props.testID).startsWith('hut-'));

describe('the map while it moves', () => {
  it('draws each café once, and a focus change redraws none of them', async () => {
    await renderMap();
    // Eleven cafés, each drawn once.
    expect(mockHuts).toHaveBeenCalledTimes(11);
    mockHuts.mockClear();

    await drag(96);
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    await drag(192);
    await drag(96);
    expect(focused()).toHaveAccessibleName(/^Saltbox/);
    await fireEvent.press(screen.getByRole('button', { name: 'Previous café, nearer' }));
    expect(focused()).toHaveAccessibleName(/^Lantern/);
    expect(mockHuts).not.toHaveBeenCalled();
  });

  it('keeps the same pan and card swipe while the café in focus changes', async () => {
    await renderMap();
    const pan = getByGestureTestId('scroll-map-pan');
    const swipe = getByGestureTestId('map-card-pan');
    await drag(96);
    await drag(96);
    expect(getByGestureTestId('scroll-map-pan')).toBe(pan);
    expect(getByGestureTestId('map-card-pan')).toBe(swipe);
  });

  it('keeps the same pan with motion on, through springs and focus changes', async () => {
    jest.useFakeTimers();
    try {
      mockReduceMotion = false;
      await renderMap();
      const pan = getByGestureTestId('scroll-map-pan');
      await drag(60, 9000);
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      expect(focused()).toHaveAccessibleName(/^Juniper/);
      expect(getByGestureTestId('scroll-map-pan')).toBe(pan);
    } finally {
      jest.useRealTimers();
    }
  });

  it('settles after a burst of focus changes, with no render loop', async () => {
    await renderMap();
    const before = commits;
    for (let k = 0; k < 8; k++) {
      await drag(k % 2 === 0 ? 288 : -192, k % 2 === 0 ? 9000 : -9000);
    }
    const burst = commits - before;
    // A handful of commits per focus change at most, not one per frame or a loop.
    expect(burst).toBeLessThan(8 * 6);
    expect(focused()).toBeTruthy();

    // Quiet now: nothing renders on its own.
    const settled = commits;
    await act(async () => {});
    await act(async () => {});
    expect(commits).toBe(settled);
  });

  it('moves the front row only when the card grows, not with every café', async () => {
    await renderMap();
    const card = screen.getByTestId('map-card');
    const front = () => drawnStyle(screen.getByTestId('map-world')).transform;
    const before = JSON.stringify(front());
    await fireEvent(card, 'layout', { nativeEvent: { layout: { height: 180 } } });
    await act(async () => {});
    const tall = JSON.stringify(front());
    // A taller card lifts the front row clear of it.
    expect(tall).not.toBe(before);
    // A shorter card for the next café leaves the map where it is.
    await fireEvent(card, 'layout', { nativeEvent: { layout: { height: 160 } } });
    await act(async () => {});
    expect(JSON.stringify(front())).toBe(tall);
  });
});

describe('a long map', () => {
  const cafes = (count: number, shown: (k: number) => boolean = () => true): MapRow[] =>
    Array.from({ length: count }, (_, k) => ({
      id: `${k}`,
      label: `Café ${k}`,
      focusLabel: `Café ${k}`,
      look: { building: 'kiosk', paint: 'olive' },
      tone: 'white',
      closed: false,
      rewardReady: false,
      additions: [],
      diamond: false,
      spoken: `Café ${k}`,
      marks: [],
      more: 0,
      shown: shown(k),
    }));
  const map = createRef<ScrollMapHandle>();
  const nothing = () => {};
  const longMap = (rows: MapRow[]) => (
    <ScrollMap
      ref={map}
      rows={rows}
      width={390}
      height={560}
      front={304}
      startId={null}
      reduceMotion
      onFocus={nothing}
      onOpen={nothing}
      onMark={nothing}
      onMore={nothing}
    />
  );
  const there = () =>
    screen
      .getAllByTestId(/^row-/, { includeHiddenElements: true })
      .map((row) => Number(String(row.props.testID).slice(4)))
      .sort((a, b) => a - b);
  const from = (first: number, last: number) =>
    Array.from({ length: last - first + 1 }, (_, k) => first + k);
  const goTo = async (place: number) => {
    await act(async () => map.current!.goTo(place));
    await act(async () => {});
  };

  it('is whole while it is short', async () => {
    await render(longMap(cafes(16)));
    expect(there()).toEqual(from(0, 15));
  });

  it('holds the cafés around the front, and brings the next ones as it moves on', async () => {
    await render(longMap(cafes(60)));
    expect(there()).toEqual(from(0, 14));
    // Four swipes long the same cafés are there.
    await drag(96);
    await drag(96);
    await drag(96);
    expect(there()).toEqual(from(0, 14));
    await drag(96);
    expect(there()).toEqual(from(0, 18));
    await goTo(40);
    expect(there()).toEqual(from(35, 54));
    await goTo(59);
    expect(there()).toEqual(from(51, 59));
  });

  it('keeps what stood there until a filter has closed the cafés up', async () => {
    const view = await render(longMap(cafes(60)));
    await goTo(40);
    // Only from here: the map's own news of where it stands does not come on a clock that is still.
    jest.useFakeTimers();
    try {
      await view.rerender(longMap(cafes(60, (k) => k >= 36 && k < 48)));
      await act(async () => {});
      expect(there()).toEqual(from(35, 54));
      await act(async () => {
        jest.advanceTimersByTime(1600);
      });
      expect(there()).toEqual(from(36, 47));
    } finally {
      jest.useRealTimers();
    }
  });
});
