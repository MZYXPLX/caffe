// The line above the map and the list behind it (5.18 to 5.21, 21.29, 21.33, 21.34; docs/LAUNCH-FLOWS.md, flow 3),
// as the simulated city answers.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler, ScrollView, StyleSheet } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import ExploreScreen from '../src/app/(tabs)/explore';
import { cardMaxHeight } from '../src/components/explore/MapCard';
import { nearListMost } from '../src/components/explore/NearList';
import { accountData, dataSource, type NearLine } from '../src/data';
import { playSignedOut, setLocation } from '../src/data/sim/actions';
import { setConnection } from '../src/data/sim/connection';
import { updateWorld } from '../src/data/sim/store';
import { FRONT_HIGHEST_LARGE, FRONT_OVER_SHEET, frontRow } from '../src/lib/map/scroll';
import { nearText, nearTitle } from '../src/lib/nearWords';
import { openCafeOnMap } from '../src/lib/openCafeOnMap';
import { explore as size } from '../src/theme';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/explore',
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 390, height: 780, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mapHeight = 528;
  mockWindow = { width: 390, height: 780, scale: 3, fontScale: 1 };
});
afterEach(async () => {
  await setConnection('online');
  jest.restoreAllMocks();
});

const settle = () => act(async () => {});
let mapHeight = 528;
async function show(board: string, then: () => Promise<unknown> = async () => {}) {
  mockParams = (await openBoard(board)).params ?? {};
  await then();
  await render(<ExploreScreen />);
  await settle();
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { y: 120, width: mockWindow.width, height: mapHeight } },
  });
  await settle();
}
const line = () => screen.queryByTestId('near-line');
const list = () => screen.queryByTestId('near-list');
const title = () => within(list()!).getByTestId('near-list-title');
const rows = () => within(list()!).queryAllByRole('button', { name: /·/ });
const press = async (what: ReturnType<typeof line>) => {
  await fireEvent.press(what!);
  await settle();
};
async function swipe(dy: number, pan = 'near-list-pan') {
  const gesture = createGestureController(pan);
  await act(async () => {
    gesture.begin({ translationY: 0, velocityY: 0 });
    gesture.activate({ translationY: 0, velocityY: 0 });
    gesture.update({ translationY: dy, velocityY: 0 });
    gesture.end({ translationY: dy, velocityY: 0 });
  });
  await settle();
}
/** The parts of the list, measured as a phone would. */
async function measure(body: number) {
  await fireEvent(screen.getByTestId('near-list-rows'), 'contentSizeChange', 318, body);
  await settle();
}
const heightOf = () => StyleSheet.flatten(list()!.props.style).height;

const words = (
  how: Partial<Pick<NearLine, 'now' | 'week' | 'events' | 'group'>>,
  access: 'ok' | 'verify' = 'ok',
) => {
  const near = { now: 0, week: 0, events: 0, group: 'Gulberg', ...how };
  const rows = Array.from({ length: near.week + near.events }) as NearLine['rows'];
  const said = nearText({ ...near, rows }, { access, city: 'Lahore' });
  return said && [said.text, said.then].filter(Boolean).join(' ').replaceAll('\u00a0', ' ');
};

describe('the words of the line', () => {
  it('counts hangouts for somebody verified, and those on now before the week', () => {
    expect(words({ week: 3 })).toBe('3 hangouts near you this week.');
    expect(words({ week: 1 })).toBe('1 hangout near you this week.');
    expect(words({ week: 3, now: 1 })).toBe('1 hangout near you now.');
    expect(words({ week: 3, now: 2 })).toBe('2 hangouts near you now.');
  });

  it('counts events too for somebody who is not, and says what to do', () => {
    const say = (events: number, week: number) => words({ events, week }, 'verify');
    expect(say(2, 3)).toBe('2 events and 3 hangouts in Gulberg this week. Verify to join.');
    expect(say(1, 1)).toBe('1 event and 1 hangout in Gulberg this week. Verify to join.');
    expect(say(1, 0)).toBe('1 event in Gulberg this week. Verify to join.');
    expect(say(0, 2)).toBe('2 hangouts in Gulberg this week. Verify to join.');
  });

  it('is not there with nothing on, and names the city where the area is not known', () => {
    expect(words({})).toBeNull();
    expect(words({}, 'verify')).toBeNull();
    expect(words({ week: 2, group: null })).toBe('2 hangouts in Lahore this week.');
    expect(words({ week: 2, now: 1, group: null })).toBe('1 hangout in Lahore now.');
    const nowhere = { now: 1, week: 1, events: 0, group: null, rows: [{}] } as unknown as NearLine;
    expect(nearTitle(nowhere, 'ok', 'Lahore')).toBe('Hangouts in Lahore');
  });
});

describe('5.18 the list behind the line', () => {
  it('rises over the map with as many as the line says, and leads to each', async () => {
    await show('5.18 The line above the map');
    expect(line()).toHaveAccessibleName('3 hangouts near you this week.');
    expect(list()).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();

    await press(line());
    expect(title()).toHaveTextContent('This week near you');
    expect(rows()).toHaveLength(3);
    // The map is still there above it, and its box gives way.
    expect(screen.getByTestId('map')).toBeOnTheScreen();
    expect(screen.queryByTestId('map-card')).toBeNull();
    expect(rows()[0]).toHaveAccessibleName(
      /^Crosswords and flat whites, Tomorrow, 6\spm · Gulberg III, 3 places left · Started by Hira$/,
    );
    expect(rows()[1]).toHaveAccessibleName(/Women only/);
    expect(rows()[2]).toHaveAccessibleName(/1 place left · Started by Bilal/);
    // No café is named, and nothing asks to verify.
    expect(within(list()!).queryByText(/Fernhouse|Lantern|Grove/)).toBeNull();
    expect(screen.queryByTestId('near-list-verify')).toBeNull();

    await press(rows()[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/hangouts/near-crosswords');
  });

  it('plans a hangout through the shared checks, and opens the one planned already', async () => {
    await show('5.18 The list behind the line');
    await press(screen.getByTestId('near-list-plan'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/hangouts/start');
    await screen.unmount();

    await show('5.18 The list, with your own planned');
    // Their own is not counted.
    expect(line()).toHaveAccessibleName('3 hangouts near you this week.');
    expect(rows()).toHaveLength(3);
    await press(screen.getByTestId('near-list-plan'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/hangouts/hangout-mine?one=1');
  });

  it('goes with a swipe down, a tap on the map, the line, its handle or Back', async () => {
    const back = jest.spyOn(BackHandler, 'addEventListener');
    await show('5.18 The list behind the line');
    const ways: (() => Promise<void>)[] = [
      () => swipe(120),
      () => press(screen.getByRole('button', { name: 'Back to the map' })),
      () => press(line()),
      () => press(screen.getByRole('button', { name: 'Close the list' })),
      async () => {
        let handled: boolean | null | undefined;
        await act(async () => {
          handled = (back.mock.lastCall![1] as () => boolean)() ?? null;
        });
        expect(handled).toBe(true);
      },
    ];
    for (const way of ways) {
      expect(list()).toBeOnTheScreen();
      await way();
      expect(list()).toBeNull();
      expect(screen.getByTestId('map-card')).toBeOnTheScreen();
      await press(line());
    }
  });

  it('shows itself whole from its handle or a swipe up, and only then scrolls', async () => {
    await show('5.18 The list, a very long title');
    await measure(760);
    const scrolls = () => screen.getByTestId('near-list-rows').props.scrollEnabled;
    const handle = (name: string) => screen.getByRole('button', { name });
    expect(scrolls()).toBe(false);
    await press(handle('Show the whole list'));
    expect(scrolls()).toBe(true);
    await press(handle('Show less of the list'));
    expect(scrolls()).toBe(false);
    await swipe(-140);
    expect(scrolls()).toBe(true);
    // Whole, it moves from its head alone: down to its peek first, and then away.
    await swipe(200, 'near-list-head-pan');
    expect(scrolls()).toBe(false);
    expect(list()).toBeOnTheScreen();
    await swipe(120);
    expect(list()).toBeNull();
  });

  it('never stands past its end: not when rows go, and not back at its peek', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo');
    await show('5.18 The list behind the line');
    await measure(900);
    await press(screen.getByRole('button', { name: 'Show the whole list' }));
    const whole = heightOf();
    await fireEvent.scroll(screen.getByTestId('near-list-rows'), {
      nativeEvent: { contentOffset: { x: 0, y: 330 } },
    });
    // Some rows go: the last one ends where the list does.
    await measure(700);
    expect(heightOf()).toBe(whole);
    const [{ y }] = scrollTo.mock.lastCall as unknown as [{ y: number }];
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(330);
    // One more comes: it stays where it is.
    await measure(760);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    // All that is left fits, or it goes back to its peek: from the first row.
    await measure(200);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
  });

  it('says with a line over its foot that its rows go on, on a small phone', async () => {
    const lined = () =>
      StyleSheet.flatten(screen.getByTestId('near-list-foot').props.style).borderTopWidth;
    await show('5.18 The list behind the line');
    await measure(308);
    expect(lined()).toBeUndefined();
    await screen.unmount();

    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 1 };
    mapHeight = 349;
    await show('5.18 The list behind the line');
    await measure(308);
    expect(lined()).toBe(1);
    // Up, with all of it in view, there is nothing more to say.
    await measure(200);
    await press(screen.getByRole('button', { name: 'Show the whole list' }));
    expect(lined()).toBeUndefined();
    mapHeight = 528;
  });

  it('ends under a whole line with the largest text, with a bar that says it goes on (5.18)', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    mapHeight = 333;
    await show('5.18 The list behind the line');
    const most = nearListMost(333).peek;
    const [row] = within(screen.getByTestId('near-list-rows')).getAllByTestId(
      /^near-(hangout|event)-/,
    );
    const head = StyleSheet.flatten(screen.getByTestId('near-list').props.style)
      .paddingTop as number;
    await measure(640);
    // Two lines of 36 in its title, the second of which would be cut through its middle.
    await fireEvent(screen.getByTestId('near-row-0'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 60, width: 288, height: 150 } },
    });
    const title = within(row!).getAllByText(/./)[0]!;
    await fireEvent(title, 'textLayout', {
      nativeEvent: { lines: [0, 36].map((y) => ({ y, height: 36, text: 'words' })) },
    });
    const bar = () => StyleSheet.flatten(screen.getByTestId('near-list-more').props.style);
    const { top, height } = bar() as { top: number; height: number };
    const end = top + 60 + 6 + 36 + 6;
    expect(top).toBeGreaterThan(head);
    expect(end).toBeLessThanOrEqual(most);
    expect(end + 36).toBeGreaterThan(most);
    // As much of the bar's way as there is of the list in view.
    expect(height).toBeCloseTo((end - top) ** 2 / 640, 0);
    // Whole, it goes down with the rows; what stands at its foot on a taller phone needs none.
    await press(screen.getByRole('button', { name: 'Show the whole list' }));
    await fireEvent.scroll(screen.getByTestId('near-list-rows'), {
      nativeEvent: { contentOffset: { x: 0, y: 100 } },
    });
    expect(bar().top).toBeGreaterThan(top);
    await screen.unmount();
    mapHeight = 528;
    await show('5.18 The list behind the line');
    await measure(900);
    expect(screen.queryByTestId('near-list-more')).toBeNull();
  });

  it('is as tall as what is in it, and never hides the café in front', async () => {
    await show('5.18 The list behind the line');
    await measure(308);
    expect(heightOf()).toBe(10 + 66 + 308);
    for (const height of [528, 440, 390]) {
      const { peek, whole } = nearListMost(height);
      expect(frontRow(height, peek + size.sheetGap, true, true)).toBeLessThan(
        height - peek - size.sheetGap,
      );
      expect(whole).toBe(height - 16);
    }
  });

  it('is up on its board, also when a café was still picked on the board before', async () => {
    await show('5.18 The line above the map');
    await act(async () => openCafeOnMap(mockRouter as never, 'juniper'));
    await settle();
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    mockParams = (await openBoard('5.18 The list behind the line')).params ?? {};
    await screen.rerender(<ExploreScreen />);
    await settle();
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { y: 120, width: mockWindow.width, height: mapHeight } },
    });
    await settle();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(list()).toBeOnTheScreen();
  });

  it('gives way to a café whose sheet comes up', async () => {
    await show('5.18 The list behind the line');
    await act(async () => openCafeOnMap(mockRouter as never, 'juniper'));
    await settle();
    expect(list()).toBeNull();
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    // The line puts the sheet away in its turn.
    await press(line());
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(list()).toBeOnTheScreen();
  });
});

describe('5.19 to 5.21', () => {
  it('has events with their community, and the check once at the top', async () => {
    await show('5.19 The list, not verified');
    const said = line()!.props.accessibilityLabel.replaceAll('\u00a0', ' ') as string;
    const [, events, hangouts] = said.match(
      /^(\d+) events? and (\d+) hangouts in Gulberg this week\. Verify to join\.$/,
    )!;
    expect(title()).toHaveTextContent('This week in Gulberg');
    expect(rows()).toHaveLength(Number(events) + Number(hangouts));
    // The one for women is not there and not counted.
    expect(hangouts).toBe('2');
    expect(within(list()!).queryByText(/Sketching/)).toBeNull();
    expect(screen.getAllByText('Verify to join')).toHaveLength(1);
    // No time, no starter and no places for a hangout.
    const chess = screen.getByTestId('near-hangout-near-chess');
    expect(chess).toHaveAccessibleName(/^Chess, slowly, \w+ \d+ \w+ · Gulberg III$/);
    expect(within(list()!).queryByText(/\d\s[ap]m|Started by|places? left/)).toBeNull();
    expect(screen.queryByTestId('near-list-plan')).toBeNull();

    await press(chess);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/verify');
    mockRouter.push.mockClear();
    await press(screen.getByTestId('near-list-verify'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/verify');
    const event = within(list()!).getAllByRole('button', { name: /Event by/ })[0]!;
    await press(event);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/communities\/event\//),
    );
  });

  it('counts events alone where nothing else is on', async () => {
    await show('5.19 The line, only events');
    expect(line()!.props.accessibilityLabel).toMatch(/^\d events? in Gulberg this week\. Verify/);
  });

  it('asks nothing of somebody whose video is being looked at', async () => {
    await show('5.19 The list, your video is being checked');
    expect(line()!.props.accessibilityLabel).toMatch(/this week\.$/);
    expect(screen.getByTestId('near-list-checking')).toBeOnTheScreen();
    expect(screen.queryByTestId('near-list-verify')).toBeNull();
  });

  it('is up whole on 5.20, with the check still at the top', async () => {
    await show('5.20 The list, not verified, pulled up');
    await measure(560);
    expect(screen.getByTestId('near-list-rows').props.scrollEnabled).toBe(true);
    expect(screen.getByTestId('near-list-verify')).toBeOnTheScreen();
  });

  it('says so when the last one is cancelled while it is open, and the line goes', async () => {
    await show('5.18 The list behind the line');
    await act(async () => {
      updateWorld((world) => ({ hangouts: { ...world.hangouts, hangouts: [] } }));
    });
    await settle();
    expect(line()).toBeNull();
    expect(title()).toHaveTextContent('Nothing on this week yet');
    expect(rows()).toHaveLength(0);
    await press(screen.getByTestId('near-list-plan'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/hangouts/start');
    await swipe(120);
    expect(list()).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });
});

describe('21.33 and 21.34 one that is on now', () => {
  it('comes first, marked, with its area and never its café', async () => {
    await show('21.34 The list, one on now');
    expect(line()).toHaveAccessibleName('1 hangout near you now.');
    expect(title()).toHaveTextContent('Hangouts near you');
    expect(rows()).toHaveLength(4);
    expect(rows()[0]).toHaveAccessibleName(
      /^Best of three, Now, Until \d+(:\d+)?\s[ap]m · Gulberg( I+)?, 1 place left · Started by Bilal$/,
    );
    expect(within(list()!).queryByText(/Larkspur/)).toBeNull();
    expect(within(list()!).getAllByText('Now')).toHaveLength(1);
  });

  it("names the café of a friend's, and of no other", async () => {
    await show("21.34 The list, a friend's on now");
    expect(rows()[0]).toHaveAccessibleName(/^Coffee and bad films, Now, Until .+ · Fernhouse, /);
    expect(within(list()!).getAllByText(/Fernhouse/)).toHaveLength(1);
    await press(rows()[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/hangouts\/hangout-friend-now/),
    );
  });

  it("opens a friend's for somebody who is not verified, and the check for the rest", async () => {
    await show("21.34 The list, not verified, a friend's on now");
    const friends = within(list()!).getByRole('button', { name: /^Coffee and bad films/ });
    expect(friends).toHaveAccessibleName(/Fernhouse/);
    await press(friends);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/hangouts\/hangout-friend-now/),
    );
  });

  it('gives nothing away on the map itself', async () => {
    await show('21.33 What other people see on the map');
    expect(line()).toHaveAccessibleName('1 hangout near you now.');
    expect(screen.queryByLabelText(/Bilal/)).toBeNull();
  });

  it('has the dot before the line only while one is on, and never speaks it', async () => {
    await show('21.33 What other people see on the map');
    expect(within(line()!).getByTestId('now-dot')).toBeOnTheScreen();
    expect(line()).toHaveAccessibleName('1 hangout near you now.');
    await screen.unmount();
    await show('5.18 The line above the map');
    expect(line()).toHaveAccessibleName(/this week\.$/);
    expect(within(line()!).queryByTestId('now-dot')).toBeNull();
  });
});

describe('21.29 back on the map while your own is on', () => {
  it('has the box of your café, and does not count or list yours', async () => {
    await show('21.29 Your hangout is on, back on the map');
    const box = within(screen.getByTestId('map-card'));
    expect(box.getByText('Fernhouse')).toBeOnTheScreen();
    expect(box.getByText(/^Your hangout is on · until 4:30\s?pm$/)).toBeOnTheScreen();
    expect(screen.getByTestId('hut-fernhouse')).toHaveAccessibleName(/You're here/);
    await press(screen.getByTestId('map-card-cafe'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/hangouts/now?from=map');
    await press(line());
    expect(within(list()!).queryByText(/Started by Ayesha/)).toBeNull();
    expect(within(list()!).getAllByText('Now')).toHaveLength(
      Number(line()!.props.accessibilityLabel[0]),
    );
  });

  it('keeps you on your own map after "Not now" at check in', async () => {
    await show('21.27 Start a hangout now, after "Not now" at check in');
    expect(screen.getByTestId('bubbles-fernhouse', { includeHiddenElements: true })).not.toBeNull();
  });
});

describe('when there is no line', () => {
  it('has none signed out, with nothing on, or without internet', async () => {
    await show('5.18 The line above the map', async () => playSignedOut());
    expect(line()).toBeNull();
    await screen.unmount();
    await show('5.21 No line with nothing on');
    expect(line()).toBeNull();
    await screen.unmount();
    await show('5.18 No line without internet');
    expect(line()).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });

  it('closes the list as the internet goes', async () => {
    await show('5.18 The list behind the line');
    expect(list()).toBeOnTheScreen();
    await act(async () => setConnection('offline'));
    await settle();
    expect(line()).toBeNull();
    expect(list()).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });

  it('never tells the server where the phone is', async () => {
    const near = jest.spyOn(dataSource().hangouts, 'near');
    await show('5.18 The line above the map');
    expect(near.mock.calls.every((args) => args.length === 0)).toBe(true);
    expect(near).toHaveBeenCalled();
  });
});

describe('location off', () => {
  it('is about the home area, and about the city without one', async () => {
    await show('5.18 The line, location off');
    expect(line()).toHaveAccessibleName('3 hangouts near you this week.');
    await act(async () => accountData().setArea('Model Town'));
    await settle();
    expect(line()).toBeNull();
    await act(async () => accountData().setArea('Not chosen yet'));
    await settle();
    expect(line()).toHaveAccessibleName('3 hangouts in Lahore this week.');
  });

  it('leaves the banner out on a short map, so the café in front keeps its name', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    mapHeight = 342;
    await show('5.18 The line, location off');
    expect(line()).toBeOnTheScreen();
    expect(screen.queryByTestId('location-off')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Location is off. Turn on location' }),
    ).toBeOnTheScreen();
    // The line of the area says it instead, with the way to turn it on.
    const top = within(screen.getByTestId('explore-top'));
    expect(top.getByText('Location is off.')).toBeOnTheScreen();
    expect(top.getByRole('button', { name: 'Turn on location' })).toHaveTextContent('Turn on');
    await screen.unmount();
    // Where there is room for both, and where there is no line, it stays.
    mapHeight = 528;
    await show('5.18 The line, location off');
    expect(screen.getByTestId('location-off')).toBeOnTheScreen();
    expect(screen.queryByTestId('location-off-turn-on')).toBeNull();
    await screen.unmount();
    mapHeight = 390;
    await show('5.21 No line with nothing on', () => setLocation({ kind: 'off' }));
    expect(screen.getByTestId('location-off')).toBeOnTheScreen();
  });
});

describe('the smallest phone and the largest text', () => {
  it('says the first sentence in two lines at most, and speaks the rest', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    await show('5.19 The list, not verified');
    const said = within(line()!).getByText(/this week\.$/);
    expect(said.props.numberOfLines).toBe(2);
    expect(line()!.props.accessibilityLabel).toMatch(/Verify.to.join\.$/);
    // Everything in the list scrolls together: nothing that stands still takes the room of the rows.
    expect(
      within(screen.getByTestId('near-list-rows')).getByTestId('near-list-verify'),
    ).toBeOnTheScreen();
  });

  it('keeps the box of the café in front clear of it on a map a line shorter', () => {
    // 360 by 640, with the line: 368 px of map, and 342 with the largest text.
    const front = (height: number, large: boolean) =>
      frontRow(height, cardMaxHeight(height, large) + size.cardGap, false, large);
    expect(front(368, false)).toBeGreaterThanOrEqual(FRONT_HIGHEST_LARGE);
    // Its ring and the tip of its bubble are clear of the box too.
    expect(front(368, false)).toBeLessThanOrEqual(
      368 - cardMaxHeight(368) - size.cardGap - FRONT_OVER_SHEET,
    );
    expect(front(342, true)).toBeGreaterThanOrEqual(FRONT_HIGHEST_LARGE);
    expect(front(342, true)).toBeLessThanOrEqual(342 - cardMaxHeight(342, true) - size.cardGap);
  });
});
