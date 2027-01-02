// S1 step 8 crash fix: the scroll-up map must stay calm while it moves. A focus change redraws no
// café's Skia canvas, the gestures are made once (Gesture Handler re-sends a changed config to the
// phone and rebuilds its UI-thread handler, which it did mid-drag before), and bursts of focus
// changes settle without a render loop.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, Profiler } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import {
  createGestureController,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import ExploreScreen from '../src/app/(tabs)/explore';
import {
  ScrollMap,
  type MapPlace,
  type MapRow,
  type ScrollMapHandle,
} from '../src/components/map/ScrollMap';
import { ROW } from '../src/lib/map/scroll';
import { BAND, BAND_ABOVE, bandsOnScreen } from '../src/lib/map/streets';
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
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    useIsFocused: () => true,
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
    nativeEvent: { layout: { y: 120, width: 390, height: 560 } },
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
    expect(focused()).toHaveAccessibleName(/^Fernhouse/);
    await drag(192);
    await drag(96);
    await drag(96);
    expect(focused()).toHaveAccessibleName(/^Saltbox/);
    await fireEvent.press(screen.getByRole('button', { name: 'Previous café, nearer' }));
    expect(focused()).toHaveAccessibleName(/^Lantern/);
    expect(mockHuts).not.toHaveBeenCalled();
  });

  it('keeps the same pan and card swipe while the café in focus changes', async () => {
    await renderMap();
    const pan = getByGestureTestId('scroll-map-pan');
    const swipe = getByGestureTestId('cafe-surface-pan');
    await drag(96);
    await drag(96);
    expect(getByGestureTestId('scroll-map-pan')).toBe(pan);
    expect(getByGestureTestId('cafe-surface-pan')).toBe(swipe);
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
      expect(focused()).toHaveAccessibleName(/^Fernhouse/);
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

/**
 * A clock that is still, with a frame every 16 ms as on a phone. Reanimated's own stand-in for a frame
 * takes no time at all, so a second of a moving map was a thousand frames of every café on it.
 */
function stillClock() {
  jest.useFakeTimers();
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation((frame) => Number(setTimeout(() => frame(performance.now()), 16)));
}
function clockGoesOn() {
  jest.mocked(globalThis.requestAnimationFrame).mockRestore();
  jest.useRealTimers();
}

describe('a long map', () => {
  const asked: string[] = [];
  const row = (id: string): MapRow => ({
    id,
    label: `Café ${id}`,
    focusLabel: `Café ${id}`,
    look: { building: 'kiosk', paint: 'olive' },
    tone: 'white',
    closed: false,
    rewardReady: false,
    additions: [],
    diamond: false,
    spoken: `Café ${id}`,
    marks: [],
    more: 0,
  });
  /** As the screen makes them: each café's row once, when the map asks for it. */
  const rows = () => {
    const made = new Map<string, MapRow>();
    return (id: string) => {
      if (!made.has(id)) {
        asked.push(id);
        made.set(id, row(id));
      }
      return made.get(id)!;
    };
  };
  const cafes = (count: number, shown: (k: number) => boolean = () => true): MapPlace[] =>
    Array.from({ length: count }, (_, k) => ({ id: `${k}`, shown: shown(k) }));
  const map = createRef<ScrollMapHandle>();
  const nothing = () => {};
  const onFocus = jest.fn();
  const longMap = (
    places: MapPlace[],
    rowOf = rows(),
    still = true,
    startId: string | null = null,
  ) => (
    <ScrollMap
      ref={map}
      cafes={places}
      rowOf={rowOf}
      width={390}
      height={560}
      front={304}
      startId={startId}
      reduceMotion={still}
      onFocus={onFocus}
      onOpen={nothing}
      onMark={nothing}
      onMore={nothing}
    />
  );
  const there = () =>
    screen
      .getAllByTestId(/^row-/, { includeHiddenElements: true })
      .map((one) => Number(String(one.props.testID).slice(4)))
      .sort((a, b) => a - b);
  const from = (first: number, last: number) =>
    Array.from({ length: last - first + 1 }, (_, k) => first + k);
  const goTo = async (place: number) => {
    await act(async () => map.current!.goTo(place));
    await act(async () => {});
  };

  beforeEach(() => {
    asked.length = 0;
  });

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

  it('draws as much for 1,200 cafés as for 60', async () => {
    const drawn = async (count: number) => {
      asked.length = 0;
      mockHuts.mockClear();
      const view = await render(longMap(cafes(count)));
      await goTo(30);
      const work = { there: there(), asked: [...asked], huts: mockHuts.mock.calls.length };
      await view.unmount();
      return work;
    };
    const short = await drawn(60);
    const long = await drawn(1200);
    expect(long).toEqual(short);
    expect(long.there.length).toBeLessThanOrEqual(20);
    // Only what it has shown: the first cafés and the ones round the 31st.
    expect(long.asked.length).toBeLessThanOrEqual(35);
  });

  it('swipes to the 500th café, one at a time, and Next café goes on from there', async () => {
    await render(longMap(cafes(1200)));
    let most = 0;
    for (let k = 1; k < 500; k++) {
      await drag(96);
      if (k % 10 === 0) most = Math.max(most, there().length);
    }
    expect(focused()).toHaveAccessibleName('Café 499');
    expect(onFocus).toHaveBeenLastCalledWith('499');
    // It never held more than the cafés around the front, and drew each one once.
    expect(most).toBeLessThanOrEqual(20);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked.length).toBeLessThan(520);
    expect(mockHuts.mock.calls.length).toBe(asked.length);

    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await fireEvent.press(screen.getByRole('button', { name: 'Next café, further up the map' }));
    expect(focused()).toHaveAccessibleName('Café 500');
    expect(announce).toHaveBeenLastCalledWith('Café 500');
    await fireEvent.press(screen.getByRole('button', { name: 'Previous café, nearer' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Previous café, nearer' }));
    expect(focused()).toHaveAccessibleName('Café 498');
  }, 60_000);

  it('steps with the café’s own actions for a screen reader', async () => {
    await render(longMap(cafes(1200)));
    const step = (actionName: string) =>
      fireEvent(focused()!, 'accessibilityAction', { nativeEvent: { actionName } });
    expect(focused()!.props.accessibilityActions).toEqual(
      expect.arrayContaining([
        { name: 'next', label: 'Next café' },
        { name: 'previous', label: 'Previous café' },
      ]),
    );
    await step('next');
    expect(focused()).toHaveAccessibleName('Café 1');
    await step('previous');
    expect(focused()).toHaveAccessibleName('Café 0');
    // The first and the last café end the map.
    await step('previous');
    expect(focused()).toHaveAccessibleName('Café 0');
    await goTo(5000);
    expect(focused()).toHaveAccessibleName('Café 1199');
    await step('next');
    expect(focused()).toHaveAccessibleName('Café 1199');
  });

  it('goes far without drawing the way there, with motion on too', async () => {
    stillClock();
    try {
      await render(longMap(cafes(1200), rows(), false));
      await act(async () => map.current!.goTo(900));
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(focused()).toHaveAccessibleName('Café 900');
      expect(there()).toEqual(from(895, 914));
      expect(asked.length).toBeLessThanOrEqual(35);
      // Back to the nearest, as the locate button asks.
      await act(async () => map.current!.goTo(0));
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(focused()).toHaveAccessibleName('Café 0');
    } finally {
      clockGoesOn();
    }
  });

  it('keeps what stood there until a filter has closed the cafés up', async () => {
    const view = await render(longMap(cafes(60)));
    await goTo(40);
    // Only from here: the map's own news of where it stands does not come on a clock that is still.
    stillClock();
    try {
      await view.rerender(longMap(cafes(60, (k) => k >= 36 && k < 48)));
      await act(async () => {});
      expect(there()).toEqual(from(35, 54));
      await act(async () => {
        jest.advanceTimersByTime(1600);
      });
      expect(there()).toEqual(from(36, 47));
      expect(focused()).toHaveAccessibleName('Café 40');
    } finally {
      clockGoesOn();
    }
  });

  it('keeps the café in front when the cafés stand in a new order', async () => {
    const view = await render(longMap(cafes(100)));
    await goTo(3);
    const walked = cafes(100);
    // The first two change places, and one from further away is now second.
    [walked[0], walked[1]] = [walked[1]!, walked[0]!];
    walked.splice(1, 0, ...walked.splice(20, 1));
    await view.rerender(longMap(walked));
    await act(async () => {});
    expect(focused()).toHaveAccessibleName('Café 3');
    // It is the fifth now: one further on is the café that followed it.
    await drag(96);
    expect(focused()).toHaveAccessibleName('Café 4');
  });

  it('stays at the front, at whichever café is the nearest now', async () => {
    // The saved copy holds the first ones; the fresh answer has them all and one nearer by.
    const view = await render(longMap(cafes(80)));
    expect(focused()).toHaveAccessibleName('Café 0');
    await view.rerender(longMap([{ id: '2000', shown: true }, ...cafes(1200)]));
    await act(async () => {});
    expect(focused()).toHaveAccessibleName('Café 2000');
    // A filter is another matter: the café in focus stays while the filter keeps it.
    await view.rerender(longMap([{ id: '2000', shown: false }, ...cafes(1200)]));
    await view.rerender(longMap([{ id: '2000', shown: true }, ...cafes(1200)]));
    await act(async () => {});
    expect(focused()).toHaveAccessibleName('Café 0');
  });

  // The first start after an install: what is on screen comes first (5.13).
  describe('its streets while it opens', () => {
    /** The bands of streets drawn now, the nearest first. */
    const streets = () => {
      const layer = screen.getByTestId('map-streets-world', { includeHiddenElements: true });
      const world = -Number(StyleSheet.flatten(layer.props.style).top);
      return layer.children
        .map((band) => {
          if (typeof band === 'string') return NaN;
          const top = Number(StyleSheet.flatten(band.props.style).top) - world;
          return 0 - (top + BAND / 2 + BAND_ABOVE) / BAND;
        })
        .sort((a, b) => a - b);
    };
    const bandsAt = (front: number) => {
      const [near, far] = bandsOnScreen(front, 560);
      return from(near, far);
    };
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('are the ones on screen, and the next ones once it has opened', async () => {
      await render(longMap(cafes(28)));
      expect(streets()).toEqual(bandsAt(304));
      await act(async () => jest.advanceTimersByTime(1000));
      expect(streets()).toEqual(from(-2, 3));
    });

    it('reach as far as one move goes, wherever the card or the sheet puts the front', async () => {
      for (let place = 0; place < 9; place += 1) {
        const view = await render(longMap(cafes(28), rows(), true, `${place}`));
        for (const front of [200, 224, 304, 334]) {
          for (const at of [place - 1, place, place + 1]) {
            if (at >= 0)
              expect(streets()).toEqual(expect.arrayContaining(bandsAt(front + at * ROW)));
          }
        }
        await view.unmount();
      }
    });

    it('are all there at once when a finger comes down or the map is sent somewhere', async () => {
      const first = await render(longMap(cafes(28)));
      const pan = createGestureController('scroll-map-pan');
      await act(async () => pan.begin({ translationY: 0 }));
      await act(async () => jest.advanceTimersByTime(16));
      expect(streets()).toEqual(from(-2, 3));
      await first.unmount();
      await render(longMap(cafes(28)));
      await goTo(2);
      expect(streets()).toEqual(from(-2, 3));
    });
  });
});
