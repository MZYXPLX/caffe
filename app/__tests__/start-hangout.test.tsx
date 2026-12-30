// "Start a hangout" where a person is checked in, and their own hangout while it is on (docs/LAUNCH-FLOWS.md,
// flows 5, 7, 9, 11 and 20; boards 21.27 to 21.31, 21.44, 21.45 and 7.37), through the real router.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AppState, StyleSheet, Text } from 'react-native';

import ExploreScreen from '../src/app/(tabs)/explore';
import CafeScreen from '../src/app/(tabs)/explore/cafe/[id]';
import HomeScreen from '../src/app/(tabs)/home';
import HangoutNowScreen from '../src/app/hangouts/now';
import { ExploreStateProvider } from '../src/components/explore/selection';
import { sceneAt, sceneOn } from '../src/components/home/HomeScene';
import { SimBanner } from '../src/components/SimBanner';
import { dataSource, type StartNow } from '../src/data';
import { AYESHA, HIRA_PAGE, OMAR_PAGE } from '../src/data/invented';
import { setTimeOfDay } from '../src/data/sim/actions';
import { MINE_NOW, mineNow } from '../src/data/sim/boards/hangouts';
import { setConnection } from '../src/data/sim/connection';
import { worldNow } from '../src/data/sim/counter';
import { tell } from '../src/data/sim/rules/hangouts';
import { NOT_STARTED } from '../src/data/sim/seed/verification';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import type { SimHangout } from '../src/data/sim/types';
import { cafeButtons } from '../src/lib/cafe';
import { comingText } from '../src/lib/hangouts';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', userId: 'ayesha' }),
  useAuthIfAny: () => ({ status: 'signedIn' }),
}));
const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

jest.setTimeout(60_000);

function Stub() {
  const { why } = useGlobalSearchParams<{ why?: string }>();
  return <Text>{`At ${usePathname()} for ${why ?? ''}`}</Text>;
}
const app = {
  _layout: () => (
    <ExploreStateProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
    </ExploreStateProvider>
  ),
  index: Stub,
  '(tabs)/explore/cafe/[id]': CafeScreen,
  '(tabs)/explore/index': ExploreScreen,
  '(tabs)/home': HomeScreen,
  'hangouts/now': HangoutNowScreen,
  'chats/[id]': Stub,
  'person/[id]': Stub,
  verify: Stub,
};

const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function layOutMap() {
  for (const map of screen.getAllByTestId('map-area')) {
    await fireEvent(map, 'layout', { nativeEvent: { layout: { width: 390, height: 620 } } });
  }
  await settle();
}
async function show(url: string) {
  const view = await renderRouter(app, { initialUrl: url });
  await settle();
  if (url.startsWith('/explore?')) await layOutMap();
  return view;
}
async function board(label: string) {
  const { pathname, params } = await openBoard(label);
  return show(`${pathname}?${new URLSearchParams(params as Record<string, string>)}`);
}
async function tap(testID: string) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
const own = () => currentWorld()!.hangouts.hangouts.filter((h) => h.by === AYESHA.id && h.now);
const stillOn = () =>
  own().filter((h) => Date.parse(h.now!.until) > worldNow(currentWorld()!) && !h.cancelledAt);
const change = (how: (h: SimHangout) => Partial<SimHangout>) =>
  act(async () => {
    updateWorld(({ hangouts }) => ({
      hangouts: {
        ...hangouts,
        hangouts: hangouts.hangouts.map((h) => (h.id === MINE_NOW ? { ...h, ...how(h) } : h)),
      },
    }));
    await jest.advanceTimersByTimeAsync(600);
  });
const checkIns = () =>
  currentWorld()!.checkIns.checkIns.filter((c) => c.userId === AYESHA.id && c.leftAt === null);

beforeEach(() => {
  mockPhone.fontScale = 1;
});

describe('the buttons of a café (flow 5)', () => {
  const cafe = { lat: 31.52, lon: 74.35, slots: 6 };
  it('opens their hangout in place of starting another', () => {
    expect(cafeButtons(null, cafe, true, false)).toEqual(['showCard', 'start']);
    expect(cafeButtons(null, cafe, true, true)).toEqual(['showCard', 'openHangout']);
    expect(cafeButtons(null, { ...cafe, slots: null }, true, true)).toEqual(['openHangout']);
    // Checked in somewhere else: this café has the buttons it always has.
    expect(cafeButtons(cafe, cafe, false, false)).toEqual(['showCard', 'checkIn']);
  });
});

describe('Start a hangout (21.27)', () => {
  it('takes one tap from the sheet, with everything chosen', async () => {
    const view = await board('21.27 Start a hangout now');
    expect(screen.getByText('Coffee and a chat')).toBeOnTheScreen();
    expect(screen.getByText('Up to 3 people')).toBeOnTheScreen();
    expect(screen.getByTestId('start-everyone')).toBeChecked();
    expect(screen.getByTestId('start-told')).toHaveTextContent(
      /^Your friends get a notification with the café\. Others see only .+ until you accept them\.$/,
    );
    await tap('start-now');
    expect(view.getPathname()).toBe('/hangouts/now');
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
    expect(screen.getByText('Coffee and a chat · until 4:30 pm')).toBeOnTheScreen();
    expect(own()).toHaveLength(1);

    // Back is the map, with the café in focus and its box the way to the hangout (21.29).
    await tap('hangout-now-close');
    expect(view.getPathname()).toBe('/explore');
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    const box = within(screen.getByTestId('map-card'));
    expect(box.getByText('Fernhouse')).toBeOnTheScreen();
    expect(box.getByText('Your hangout is on · until 4:30 pm')).toBeOnTheScreen();
    await tap('map-card-cafe');
    expect(view.getPathname()).toBe('/hangouts/now');
  });

  it('opens from the button of the café, after the terms the first time ever', async () => {
    const view = await board('9.7 The sheet opened again');
    await tap('cafe-main-action');
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/explore');
    expect(screen.queryByTestId('photo-nudge')).toBeNull();
    expect(screen.getByTestId('start-now')).toBeEnabled();
    // The handle leads back to the café.
    await tap('cafe-sheet-handle');
    expect(screen.queryByTestId('start-now')).toBeNull();
    expect(screen.getByTestId('cafe-main-action')).toHaveTextContent('Start a hangout');
  });

  it('keeps what was chosen, from 2 to 8 people', async () => {
    await board('21.27 Start a hangout now');
    await tap('start-fewer');
    expect(screen.getByText('Up to 2 people')).toBeOnTheScreen();
    expect(screen.getByTestId('start-fewer')).toBeDisabled();
    for (let i = 0; i < 6; i++) await tap('start-more');
    expect(screen.getByText('Up to 8 people')).toBeOnTheScreen();
    expect(screen.getByTestId('start-more')).toBeDisabled();
    await tap('start-women');
    expect(screen.getByTestId('start-told')).toHaveTextContent(/^Friends who are verified women/);
    await tap('start-title');
    await fireEvent.changeText(screen.getByTestId('start-title-field'), '  Chess, anyone?  ');
    await tap('start-title-done');
    expect(screen.getByText('Chess, anyone?')).toBeOnTheScreen();
    await tap('start-now');
    expect(own()).toMatchObject([{ title: 'Chess, anyone?', people: 8, womenOnly: true }]);
    expect(screen.getByText(/verified women/)).toBeOnTheScreen();
  });

  it('says why a title is refused, beside it', async () => {
    const view = await board('21.27 Start a hangout now');
    await tap('start-title');
    await fireEvent.changeText(screen.getByTestId('start-title-field'), 'Call 0300 1234567');
    await tap('start-title-done');
    await tap('start-now');
    expect(view.getPathname()).toBe('/explore');
    expect(screen.getByTestId('start-title-error')).toHaveTextContent(/phone number/);
    expect(own()).toHaveLength(0);
  });

  it('keeps everything without internet, and never starts two', async () => {
    const view = await board('21.27 Start a hangout now');
    await tap('start-more');
    await act(async () => setConnection('offline'));
    await tap('start-now');
    expect(screen.getByTestId('start-error')).toHaveTextContent(/No internet/);
    expect(screen.getByText('Up to 4 people')).toBeOnTheScreen();
    await act(async () => setConnection('online'));
    await settle();
    // It got there, and the answer was lost: the second try is the same one.
    const { hangouts } = dataSource();
    const { startNow } = hangouts;
    const ids: string[] = [];
    const spy = jest.spyOn(hangouts, 'startNow').mockImplementation(async (what) => {
      ids.push(what.id);
      const done = await startNow(what);
      if (ids.length === 1) throw new Error('The answer was lost');
      return done;
    });
    await tap('start-now');
    spy.mockRestore();
    expect(ids).toHaveLength(1);
    expect(view.getPathname()).toBe('/hangouts/now');
    expect(own()).toHaveLength(1);
  });

  describe('when the answer is lost', () => {
    /**
     * A server that tells nothing by itself, as the real one: `starts` got there, no answer came, and only
     * reading the check-in says that one is on.
     */
    let restore = () => {};
    afterEach(() => restore());
    function silent({ arrives = true } = {}) {
      const { hangouts, checkIn } = dataSource();
      const { mine } = checkIn;
      const server = { starts: [] as StartNow[], reading: async () => {} };
      const spies = [
        jest.spyOn(hangouts, 'startNow').mockImplementation(async (what) => {
          server.starts.push(what);
          throw new Error('The answer was lost');
        }),
        jest.spyOn(checkIn, 'mine').mockImplementation(async () => {
          await server.reading();
          const is = await mine();
          const [first] = server.starts;
          if (!is || !first || !arrives) return is;
          return { ...is, hangout: { id: first.id, title: first.title, waiting: 0 } };
        }),
      ];
      restore = () => spies.forEach((spy) => spy.mockRestore());
      return server;
    }

    it('asks at once whether it is on, and opens it', async () => {
      const view = await board('21.27 Start a hangout now');
      const server = silent();
      await tap('start-now');
      expect(server.starts).toHaveLength(1);
      expect(view.getPathname()).toBe('/hangouts/now');
      expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
    });

    it('lets nothing else be tapped until it knows', async () => {
      const view = await board('21.27 Start a hangout now');
      const server = silent({ arrives: false });
      let know = () => {};
      server.reading = () => new Promise<void>((resolve) => (know = resolve));
      await tap('start-now');
      for (const id of ['start-now', 'start-title', 'start-more', 'start-fewer', 'start-women'])
        expect(screen.getByTestId(id)).toBeDisabled();
      server.reading = async () => {};
      await act(async () => know());
      await settle();
      expect(screen.getByTestId('start-now')).toBeEnabled();
      expect(view.getPathname()).toBe('/explore');
    });

    it('keeps everything when it did not get there', async () => {
      const view = await board('21.27 Start a hangout now');
      const server = silent({ arrives: false });
      await tap('start-more');
      await tap('start-women');
      await tap('start-now');
      expect(view.getPathname()).toBe('/explore');
      expect(screen.getByTestId('start-error')).toHaveTextContent('Could not start it. Try again.');
      expect(screen.getByText('Up to 4 people')).toBeOnTheScreen();
      expect(screen.getByTestId('start-women')).toBeChecked();
      await tap('start-now');
      expect(server.starts).toHaveLength(2);
      expect(server.starts[1]).toEqual(server.starts[0]);
    });

    it('asks before it sends another choice, and opens the one that is on', async () => {
      const view = await board('21.27 Start a hangout now');
      const server = silent();
      server.reading = async () => {
        throw new Error('No answer either');
      };
      await tap('start-now');
      expect(view.getPathname()).toBe('/explore');
      expect(screen.getByTestId('start-error')).toBeOnTheScreen();
      await tap('start-women');
      server.reading = async () => {};
      await tap('start-now');
      expect(server.starts).toMatchObject([{ womenOnly: false }]);
      expect(view.getPathname()).toBe('/hangouts/now');
    });
  });

  it('says that the check-in is over, and offers to check in again', async () => {
    await board('21.27 Start a hangout now, your check-in is over');
    expect(screen.getByTestId('start-not-here')).toHaveTextContent(/Your check-in here is over/);
    await tap('start-check-in');
    expect(checkIns()).toHaveLength(1);
    await tap('start-now');
    expect(own()).toHaveLength(1);
  });

  it('goes over while the sheet is open', async () => {
    await board('21.27 Start a hangout now');
    await act(async () => setTimeOfDay(16 * 60 + 40));
    await settle();
    expect(screen.queryByTestId('start-now')).toBeNull();
    expect(screen.getByTestId('start-check-in')).toBeEnabled();
  });

  it('opens the one that is on already', async () => {
    const view = await board('21.27 Start a hangout now');
    const spy = jest.spyOn(dataSource().hangouts, 'startNow').mockImplementation(async () => {
      // Started on another phone, of which this one has not heard.
      await mineNow({ title: 'Started on my other phone' }, 'fernhouse')();
      return { ok: false, reason: 'hangout_on', hangoutId: MINE_NOW };
    });
    await tap('start-now');
    spy.mockRestore();
    expect(view.getPathname()).toBe('/hangouts/now');
    expect(screen.getByText(/Started on my other phone/)).toBeOnTheScreen();
    expect(own()).toHaveLength(1);
  });

  it('asks somebody who is not verified for that first, and leaves them checked in', async () => {
    await openBoard('9.7 The sheet opened again');
    updateWorld(({ verification }) => ({
      verification: {
        ...verification,
        people: { ...verification.people, [AYESHA.id]: { ...NOT_STARTED } },
      },
    }));
    const view = await show('/explore?preview=selected&focus=fernhouse&at=1');
    await tap('cafe-main-action');
    expect(view.getPathname()).toBe('/verify');
    expect(screen.getByText('At /verify for hangout')).toBeOnTheScreen();
    expect(checkIns()).toHaveLength(1);
  });

  it('opens over the map from the page of the café', async () => {
    await openBoard('9.7 The sheet opened again');
    const view = await show('/explore/cafe/fernhouse');
    await tap('cafe-main-action');
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    await layOutMap();
    expect(view.getPathname()).toBe('/explore');
    expect(screen.getByTestId('start-now')).toBeEnabled();
  });

  it('starts with the name of the café, with the largest text (21.45)', async () => {
    mockPhone.fontScale = 2;
    await board('21.27 Start a hangout now');
    expect(screen.getByText('At Fernhouse')).toBeOnTheScreen();
    expect(screen.getByText('Up to 3')).toBeOnTheScreen();
    expect(screen.getByTestId('start-now')).toBeEnabled();
  });

  it('has all of it in view on a short phone, and the café over it', async () => {
    const lay = async (testID: string, height: number) => {
      await fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
        nativeEvent: { layout: { width: 288, height } },
      });
      await settle();
    };
    const mostOf = () =>
      StyleSheet.flatten(screen.getByTestId('cafe-sheet').props.style).maxHeight as number;
    const top = () => screen.getByTestId('explore-top', { includeHiddenElements: true });
    await board('21.27 Start a hangout now');
    // On a usual phone what stands over the map stays.
    await lay('start-details', 230);
    await lay('start-foot', 56);
    expect(top()).toHaveStyle({ display: 'flex' });

    // 360 by 640: the map has 350 of it, and all of the screen once its top makes room.
    await lay('map-area', 350);
    expect(top()).toHaveStyle({ display: 'none' });
    await lay('map-area', 530);
    expect(top()).toHaveStyle({ display: 'none' });
    expect(mostOf()).toBeGreaterThanOrEqual(230 + 56 + 56);
    expect(screen.getByTestId('start-now')).toBeEnabled();

    // Back to the café the map is as it was.
    await tap('cafe-sheet-handle');
    expect(top()).toHaveStyle({ display: 'flex' });
  });
});

describe('Your hangout is on (21.28 to 21.31)', () => {
  it('has the first who asked, then the next, and opens the chat', async () => {
    const view = await board('21.30 Three people ask to join');
    expect(screen.getByText('Hira')).toBeOnTheScreen();
    expect(screen.getByText('would like to join you')).toBeOnTheScreen();
    expect(screen.getByTestId('ask-count')).toHaveTextContent('1 of 3');
    await tap('ask-accept');
    expect(screen.getByText('Omar')).toBeOnTheScreen();
    expect(screen.getByTestId('ask-count')).toHaveTextContent('1 of 2');
    await tap('ask-decline');
    expect(screen.queryByTestId('ask-count')).toBeNull();
    await tap('ask-decline');
    expect(screen.getByText('Hira is coming')).toBeOnTheScreen();
    expect(screen.getByText("Hira can see now that you're at Fernhouse.")).toBeOnTheScreen();
    await tap('hangout-now-chat');
    expect(view.getPathname()).toMatch(/^\/chats\//);
  });

  it('opens the page of whoever asks', async () => {
    const view = await board('21.30 Somebody asks to join');
    await tap('ask-person');
    expect(view.getPathname()).toBe(`/person/${HIRA_PAGE}`);
  });

  it('lets the answer wait, and says that somebody waits', async () => {
    await board('21.30 Somebody asks to join');
    await tap('ask-later');
    expect(screen.queryByTestId('hangout-now-ask')).toBeNull();
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
    await tap('hangout-now-waiting');
    expect(screen.getByTestId('ask-accept')).toBeEnabled();
  });

  it('says so when they took it back while Accept was tapped', async () => {
    await board('21.30 Somebody asks to join');
    const spy = jest
      .spyOn(dataSource().hangouts, 'answer')
      .mockImplementation(async () => ({ ok: false, reason: 'not_found' }));
    await tap('ask-accept');
    spy.mockRestore();
    await change(() => ({ waiting: [] }));
    expect(screen.queryByTestId('hangout-now-ask')).toBeNull();
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
  });

  it('puts the card away with the answer, before anything is read again', async () => {
    await board('21.30 Somebody asks to join');
    const { hangouts } = dataSource();
    const spy = jest.spyOn(hangouts, 'answer').mockImplementation(async (id, personId) => {
      const is = (await hangouts.requests(id))!;
      const [asks, waiting] = [
        is.waiting.filter((one) => one.id === personId),
        is.waiting.filter((one) => one.id !== personId),
      ];
      return { ok: true, data: { ...is, waiting, guests: [...is.guests, ...asks] } };
    });
    await tap('ask-accept');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    expect(screen.queryByTestId('hangout-now-ask')).toBeNull();
    expect(screen.getByText(/ is coming$/)).toBeOnTheScreen();
  });

  it('has nobody to let in once every place is taken', async () => {
    await board('21.31 Everybody you wanted is coming, and one more asks');
    expect(screen.getByText('Hira and 1 other are coming')).toBeOnTheScreen();
    await tap('hangout-now-waiting');
    expect(screen.getByText('Every place is taken.')).toBeOnTheScreen();
    expect(screen.getByTestId('ask-accept')).toBeDisabled();
    await tap('ask-decline');
    expect(screen.getByText('Hira and 1 other are coming')).toBeOnTheScreen();
  });

  it("ends with I've left, without a question", async () => {
    const view = await board('21.31 You accepted them');
    await tap('hangout-now-left');
    expect(view.getPathname()).toBe('/explore');
    expect(checkIns()).toHaveLength(0);
    expect(stillOn()).toHaveLength(0);
  });

  it("keeps I've left grey until the check-in is known, and says when it cannot be read", async () => {
    Object.assign(AppState, { currentState: 'active' });
    await openBoard('21.31 You accepted them');
    let fail = (_: Error) => {};
    const spy = jest
      .spyOn(dataSource().checkIn, 'mine')
      .mockImplementation(() => new Promise((_, reject) => (fail = reject)));
    await show(`/hangouts/now?id=${MINE_NOW}`);
    expect(screen.getByText('Hira is coming')).toBeOnTheScreen();
    expect(screen.getByTestId('hangout-now-left')).toBeDisabled();
    expect(screen.queryByTestId('check-in-error')).toBeNull();
    await act(async () => fail(new Error('No answer')));
    await settle();
    expect(screen.getByTestId('hangout-now-left')).toBeDisabled();
    expect(screen.getByTestId('check-in-error')).toHaveTextContent(
      'Could not read your check-in. Trying again.',
    );
    spy.mockRestore();
    // Asked again while the screen shows.
    await settle(21_000);
    expect(screen.getByTestId('hangout-now-left')).toBeEnabled();
    expect(screen.queryByTestId('check-in-error')).toBeNull();
  });

  it('says that friends were told only to somebody who has friends', async () => {
    const view = await board('21.28 Your hangout is on');
    expect(screen.getByTestId('hangout-now-lines')).toHaveTextContent(/^We've told your friends\./);
    await view.unmount();
    const spy = jest.spyOn(dataSource().friends, 'list').mockResolvedValue([]);
    await board('21.28 Your hangout is on');
    expect(screen.getByTestId('hangout-now-lines')).toHaveTextContent(
      /^We'll tell you when someone asks\.$/,
    );
    spy.mockRestore();
  });

  it('says that it is over when it ends while the screen is open', async () => {
    const view = await board('21.31 You accepted them');
    await act(async () => setTimeOfDay(16 * 60 + 31));
    await settle();
    expect(screen.getByText('Your hangout is over')).toBeOnTheScreen();
    expect(screen.queryByTestId('hangout-now-left')).toBeNull();
    expect(screen.getByTestId('hangout-now-chat')).toBeEnabled();
    await tap('hangout-now-to-map');
    expect(view.getPathname()).toBe('/explore');
  });

  it('does not say it is over when nobody could be asked', async () => {
    const spy = jest
      .spyOn(dataSource().checkIn, 'mine')
      .mockRejectedValue(new Error('No internet'));
    await board('21.28 Your hangout is on, no internet');
    expect(screen.getByText(/^Your hangout needs the internet/)).toBeOnTheScreen();
    expect(screen.queryByText('Your hangout is over')).toBeNull();
    spy.mockRestore();
    await act(async () => setConnection('online'));
    await settle(3000);
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
  });

  it('stays without internet, and says so when they leave', async () => {
    await board('21.28 Your hangout is on, no internet');
    expect(screen.queryByText('Your hangout is over')).toBeNull();
    await act(async () => setConnection('online'));
    // Read again while the screen shows.
    await settle(21_000);
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
    await act(async () => setConnection('offline'));
    await settle();
    // The invented world's check-ins do not know of the connection.
    const spy = jest
      .spyOn(dataSource().checkIn, 'leave')
      .mockRejectedValue(new Error('No internet'));
    await tap('hangout-now-left');
    spy.mockRestore();
    expect(screen.getByText('No connection, so your hangout is still on.')).toBeOnTheScreen();
    expect(screen.getByText('Your hangout is on')).toBeOnTheScreen();
  });

  it('names them', () => {
    expect(comingText(['Hira'])).toBe('Hira is coming');
    expect(comingText(['Hira', 'Bilal'])).toBe('Hira and 1 other are coming');
    expect(comingText(['Hira', 'Bilal', 'Omar'])).toBe('Hira and 2 others are coming');
    // Somebody the starter hid is coming too, and has no name.
    expect(comingText([], 2)).toBe('2 people are coming');
  });
});

describe('while it is on, elsewhere', () => {
  it('is on the sheet of its café, with one line and one button', async () => {
    const view = await board('21.29 The café while your hangout is on');
    const sheet = within(screen.getByTestId('cafe-sheet'));
    expect(sheet.getByText('Your hangout is on · until 4:30 pm')).toBeOnTheScreen();
    expect(screen.queryByText('Start a hangout')).toBeNull();
    await fireEvent.press(sheet.getByText('Open your hangout'));
    await settle();
    expect(view.getPathname()).toBe('/hangouts/now');
  });

  it('asks before checking in at another café ends it', async () => {
    await board('21.29 Another café while your hangout is on');
    const checkIn = async () => {
      await fireEvent.press(within(screen.getByTestId('cafe-sheet')).getByText('Check in'));
      await settle();
    };
    await checkIn();
    expect(screen.getByText('Check in at Fernhouse?')).toBeOnTheScreen();
    await tap('end-hangout-no');
    expect(checkIns()).toMatchObject([{ cafeId: 'juniper' }]);
    await checkIn();
    await tap('end-hangout-yes');
    expect(checkIns()).toMatchObject([{ cafeId: 'fernhouse' }]);
    expect(stillOn()).toHaveLength(0);
  });

  it('is first on Home (7.37)', async () => {
    const view = await board('7.37 Home, your own hangout is on');
    expect(screen.getByText('Grove Coffee')).toBeOnTheScreen();
    expect(screen.getByText('Your hangout is on · until 4:30 pm')).toBeOnTheScreen();
    expect(screen.getByText('Show my card')).toBeOnTheScreen();
    await change(() => ({ waiting: [OMAR_PAGE] }));
    expect(screen.getByText('1 person is waiting for your answer')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Open your hangout'));
    await settle();
    expect(view.getPathname()).toBe('/hangouts/now');
  });
});

describe('the banner of somebody who asks', () => {
  const withBanner = {
    ...app,
    _layout: () => (
      <>
        {app._layout()}
        <SimBanner />
      </>
    ),
  };
  const open = async (label: string) => {
    const { pathname, params } = await openBoard(label);
    const query = new URLSearchParams(params as Record<string, string>);
    const view = await renderRouter(withBanner, { initialUrl: `${pathname}?${query}` });
    await settle();
    return view;
  };
  const somebodyAsks = () =>
    act(async () => {
      const told = { title: 'Someone asks to join your hangout', path: '/requests' };
      updateWorld((world) => ({
        inbox: tell(world.inbox, own()[0]!, [AYESHA.id], told, worldNow(world)),
      }));
      await jest.advanceTimersByTimeAsync(600);
    });

  // The question comes up there by itself, and a banner would lie over the way back to the map.
  it('is not over the hangout they ask to join, nor on the map after it', async () => {
    const view = await open('21.28 Your hangout is on');
    await somebodyAsks();
    expect(screen.queryByTestId('sim-banner')).toBeNull();
    await tap('hangout-now-close');
    expect(view.getPathname()).toBe('/explore');
    expect(screen.queryByTestId('sim-banner')).toBeNull();
  });

  it('leads to the hangout from any other screen, and is gone there', async () => {
    const view = await open('7.37 Home, your own hangout is on');
    await somebodyAsks();
    await tap('sim-banner');
    expect(view.getPathname()).toBe('/hangouts/now');
    await somebodyAsks();
    expect(screen.queryByTestId('sim-banner')).toBeNull();
  });
});

describe('Home on a short phone', () => {
  it('draws the scene lower where the buttons would stand under the tabs', () => {
    expect(sceneOn(844, 'here')).toBe('here');
    expect(sceneOn(640, 'out')).toBe('out');
    for (const size of ['here', 'first'] as const) {
      const [whole, short] = [sceneAt(360, size), sceneAt(360, sceneOn(640, size))];
      expect(whole.height - short.height).toBeGreaterThan(70);
      // The café still stands whole under the top of the scene.
      expect(short.icon.top).toBeGreaterThan(8);
    }
  });
});
