// S1 step 8 crash fix: the scroll-up map must stay calm while it moves. A focus change redraws no
// hut's Skia canvas, the gestures are made once (Gesture Handler re-sends a changed config to the
// phone and rebuilds its UI-thread handler, which it did mid-drag before), and bursts of focus
// changes settle without a render loop.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Profiler } from 'react';
import {
  createGestureController,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import ExploreScreen from '../src/app/(tabs)/explore';
import { POSITION } from '../src/data/invented/explore';
import { drawnStyle } from '../testing/screenJson';

const mockHuts = jest.fn();
jest.mock('../src/components/map/HutCanvasLoader', () => ({
  HutCanvasLoader: (props: { look: { glass: string } }) => {
    mockHuts(props.look.glass);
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

beforeEach(() => {
  jest.clearAllMocks();
  commits = 0;
  mockReduceMotion = true;
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true } as never);
  jest
    .mocked(Location.getLastKnownPositionAsync)
    .mockResolvedValue({ coords: { latitude: POSITION.lat, longitude: POSITION.lon } } as never);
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
  it('draws each hut once, and a focus change redraws none of them', async () => {
    await renderMap();
    // Eleven cafés, each hut drawn once.
    expect(mockHuts).toHaveBeenCalledTimes(11);
    mockHuts.mockClear();

    await drag(96);
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    await drag(192);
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
      expect(focused()).toHaveAccessibleName(/^Saltbox/);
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
    const front = () => drawnStyle(screen.getByTestId('row-grove-coffee')).transform;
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
