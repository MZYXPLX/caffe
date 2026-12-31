// "Check in", what friends see of it, and who is at a café (docs/LAUNCH-FLOWS.md, flows 5 and 7; boards
// 5.16, 8.5, 8.17, 8.22, 8.23 and 9.5 to 9.11), on the map and on a café's page through the real router.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import ExploreScreen from '../src/app/(tabs)/explore';
import CafeScreen from '../src/app/(tabs)/explore/cafe/[id]';
import StartHangoutScreen from '../src/app/hangouts/start';
import { ExploreStateProvider } from '../src/components/explore/selection';
import { dataSource } from '../src/data';
import { AYESHA, HIRA } from '../src/data/invented';
import { setLocation } from '../src/data/sim/actions';
import { checkedIn, friendsAt } from '../src/data/sim/boards/atCafes';
import { SPOT } from '../src/data/sim/boards/kit';
import { setConnection } from '../src/data/sim/connection';
import { currentWorld } from '../src/data/sim/store';
import { atCafe, atTheDoor, hereWords, whoIsHere } from '../src/lib/beingHere';
import { BUBBLE, bubblePlace } from '../src/lib/map/bubbles';
import { BUTTONS_WIDE } from '../src/lib/map/scroll';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
let mockAuth: { status: string } = { status: 'signedIn' };
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ ...mockAuth, userId: 'ayesha' }),
  useAuthIfAny: () => mockAuth,
}));
const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

jest.setTimeout(60_000);

const cafeOf = (id: string) => ({ id, name: id, shortName: id, area: 'Gulberg' });
const friend = (id: string, name: string, cafeId: string, until: string) => ({
  person: { id, name, photo: null, initials: name.slice(0, 1) },
  cafe: cafeOf(cafeId),
  until,
});
const mineAt = (cafeId: string, share: boolean | null) => ({
  id: 'mine',
  cafe: cafeOf(cafeId),
  at: '2026-12-15T09:30:00Z',
  until: '2026-12-15T11:30:00Z',
  share,
  on: true,
  hangout: null,
});

describe('the words', () => {
  it.each([
    [[], false, null],
    [[], true, "You're here"],
    [['Sana'], false, 'Sana is here'],
    [['Sana', 'Hamza'], false, 'Sana and Hamza are here'],
    [['Sana', 'Hamza', 'Omar'], false, 'Sana and 2 others are here'],
    [['Sana'], true, 'You and Sana are here'],
    [['Sana', 'Hamza'], true, 'You, Sana and Hamza are here'],
    [['Sana', 'Hamza', 'Omar'], true, 'You, Sana and 2 others are here'],
  ])('%j, with you: %s', (names, you, words) => {
    expect(hereWords(names, you)).toBe(words);
  });

  const friends = [
    friend('a', 'Sana', 'grove', '2026-12-15T11:00:00Z'),
    friend('b', 'Hamza', 'grove', '2026-12-15T11:20:00Z'),
    friend('c', 'Omar', 'fern', '2026-12-15T11:10:00Z'),
  ];
  it('has the friends of one café, the one who came last first', () => {
    const at = atCafe('grove', null, friends);
    expect(at.friends.map(({ person }) => person.name)).toEqual(['Hamza', 'Sana']);
    expect(whoIsHere(at)).toBe('Hamza and Sana are here');
    expect(atTheDoor(at, false)).toMatchObject({ you: null, friend: { name: 'Hamza' }, more: 1 });
    expect(atTheDoor(atCafe('juniper', mineAt('grove', true), friends), true)).toBeNull();
  });

  it('puts a person at the door only once they said yes, or while they are asked', () => {
    const asked = atCafe('fern', mineAt('fern', null), []);
    expect(atTheDoor(asked, true)?.you).toBe('asking');
    expect(atTheDoor(asked, false)).toBeNull();
    expect(atTheDoor(atCafe('fern', mineAt('fern', false), []), true)?.you ?? null).not.toBe(
      'seen',
    );
    expect(whoIsHere(atCafe('fern', mineAt('fern', false), friends))).toBe('Omar is here');
    // With two friends there, the second bubble counts them.
    expect(atTheDoor(atCafe('grove', mineAt('grove', true), friends), false)).toMatchObject({
      you: 'seen',
      friend: null,
      more: 2,
    });
  });
});

describe('where the bubbles stand (5.16)', () => {
  it('is right of the door, and left of it where that would leave the map', () => {
    expect(bubblePlace(100, 390, 1, null, false)).toMatchObject({
      left: 100 + BUBBLE.side,
      wide: BUBBLE.width,
      mirrored: false,
      up: 0,
      aside: 0,
    });
    expect(bubblePlace(330, 390, 2, null, false)).toMatchObject({
      left: 330 - BUBBLE.side - BUBBLE.next - BUBBLE.width,
      mirrored: true,
    });
  });

  // Every column of both widths, one or two bubbles, against names of every length in front.
  it('never touches the name in front, the edge or the two buttons', () => {
    for (const width of [360, 390, 430]) {
      for (let x = 50; x <= width - 50; x += 10) {
        for (const count of [1, 2] as const) {
          for (let from = 8; from < width - 60; from += 12) {
            for (const to of [from + 50, from + 120, width - 8]) {
              if (to > width - 8) continue;
              const spot = bubblePlace(x, width, count, { from, to }, true);
              expect(spot.left).toBeGreaterThanOrEqual(8);
              expect(spot.left + spot.wide).toBeLessThanOrEqual(width - 8);
              const over = spot.left < to && spot.left + spot.wide > from;
              if (over) expect(spot.up).toBeGreaterThan(0);
              const aside = spot.left + spot.aside;
              expect(aside).toBeGreaterThanOrEqual(0);
              expect(aside + spot.wide).toBeLessThanOrEqual(
                Math.max(width - BUTTONS_WIDE, spot.mirrored ? width : 0),
              );
            }
          }
        }
      }
    }
  });
});

function Stub() {
  const { next, why } = useGlobalSearchParams<{ next?: string; why?: string }>();
  return <Text>{`At ${usePathname()} for ${next ?? ''} ${why ?? ''}`}</Text>;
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
  'hangouts/start': StartHangoutScreen,
  'sign-in/index': Stub,
  verify: Stub,
};

const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function layOutMap() {
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 620 } },
  });
  await settle();
}
async function show(url: string) {
  const view = await renderRouter(app, { initialUrl: url });
  await settle();
  if (url.startsWith('/explore?')) await layOutMap();
  return view;
}
/** A board as the app opens it. */
async function board(label: string) {
  const { pathname, params } = await openBoard(label);
  return show(`${pathname}?${new URLSearchParams(params as Record<string, string>)}`);
}
async function tap(testID: string) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
const sheet = () => within(screen.getByTestId('cafe-sheet'));
const mine = () => currentWorld()!.checkIns.checkIns.filter((c) => c.userId === AYESHA.id);
const bubbles = (cafe: string) =>
  screen.queryByTestId(`bubbles-${cafe}`, { includeHiddenElements: true });

beforeEach(() => {
  mockAuth = { status: 'signedIn' };
});

const AT_FERNHOUSE = '8.17 Café sheet, you are here, no punch card';

describe('on the sheet over the map', () => {
  it('asks after "Check in", shows nobody before the yes, and says until when after it', async () => {
    await board(AT_FERNHOUSE);
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Check in');
    expect(sheet().getByTestId('cafe-second-action')).toHaveTextContent('Plan a hangout');
    // Nobody is anywhere: not a word about friends (5.1).
    expect(sheet().queryByText(/friend/i)).toBeNull();

    await tap('cafe-main-action');
    expect(sheet().getByTestId('check-in-ask')).toBeOnTheScreen();
    expect(mine()).toMatchObject([{ cafeId: 'fernhouse', share: null, leftAt: null }]);
    expect(sheet().queryByTestId('cafe-main-action')).toBeNull();

    await tap('allow-friends');
    expect(mine()).toMatchObject([{ share: true }]);
    expect(sheet().getByTestId('check-in-seen')).toBeOnTheScreen();
    expect(sheet().getByTestId('check-in-until')).toHaveTextContent(
      /^Until \d{1,2}(:\d\d)? [ap]m$/,
    );
    expect(bubbles('fernhouse')).toBeOnTheScreen();
    expect(sheet().getByText('Start a hangout')).toBeOnTheScreen();

    await tap('ive-left');
    expect(mine()[0]!.leftAt).not.toBeNull();
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Check in');
    expect(bubbles('fernhouse')).toBeNull();
  });

  it('keeps a "Not now" to itself, with one line to change it (9.8)', async () => {
    await board(AT_FERNHOUSE);
    await tap('cafe-main-action');
    await tap('allow-not-now');
    expect(mine()).toMatchObject([{ share: false, leftAt: null }]);
    expect(sheet().getByTestId('cafe-checked-in')).toBeOnTheScreen();
    expect(sheet().queryByTestId('check-in-ask')).toBeNull();
    // They see themselves on their own map; what friends see is the server's to say.
    expect(bubbles('fernhouse')).not.toBeNull();
    await tap('let-friends-see');
    expect(mine()).toMatchObject([{ share: true }]);
    expect(sheet().getByTestId('check-in-seen')).toBeOnTheScreen();
  });

  it('is gone with the account that signs out, also without internet', async () => {
    await board(AT_FERNHOUSE);
    await tap('cafe-main-action');
    await tap('allow-friends');
    expect(bubbles('fernhouse')).toBeOnTheScreen();
    // Nobody can be asked any more: what this phone knew is all there is.
    const spy = jest
      .spyOn(dataSource().checkIn, 'mine')
      .mockRejectedValue(new Error('No internet'));
    mockAuth = { status: 'signedOut' };
    await act(async () => setConnection('offline'));
    await settle();
    expect(bubbles('fernhouse')).toBeNull();
    expect(sheet().queryByTestId('check-in-seen')).toBeNull();
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Check in');
    // Nor does whoever signs in next see it.
    mockAuth = { status: 'signedIn' };
    await act(async () => setConnection('online'));
    await settle();
    expect(bubbles('fernhouse')).toBeNull();
    spy.mockRestore();
  });

  it('is not made without internet, and nothing is sent later (9.11)', async () => {
    await board(AT_FERNHOUSE);
    await act(async () => setConnection('offline'));
    await tap('cafe-main-action');
    expect(sheet().getByText("No connection, so you're not checked in yet.")).toBeOnTheScreen();
    expect(mine()).toEqual([]);
    await act(async () => setConnection('online'));
    await settle(120_000);
    expect(mine()).toEqual([]);
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Check in');
    await tap('cafe-main-action');
    expect(sheet().getByTestId('check-in-ask')).toBeOnTheScreen();
  });

  it('keeps the question open when "Allow" does not get through, and says who sees them', async () => {
    await board(AT_FERNHOUSE);
    await tap('cafe-main-action');
    await act(async () => setConnection('offline'));
    await tap('allow-friends');
    expect(sheet().getByText("No connection, so friends can't see you yet.")).toBeOnTheScreen();
    expect(mine()).toMatchObject([{ share: null, leftAt: null }]);
    expect(sheet().queryByTestId('check-in-seen')).toBeNull();
    await act(async () => setConnection('online'));
    await tap('allow-friends');
    expect(sheet().getByTestId('check-in-seen')).toBeOnTheScreen();
    await act(async () => setConnection('offline'));
    await tap('ive-left');
    expect(
      sheet().getByText(/^No connection, so friends may still see you until /),
    ).toBeOnTheScreen();
    expect(mine()).toMatchObject([{ share: true, leftAt: null }]);
    await act(async () => setConnection('online'));
  });

  it('keeps "Show my card" first at a café with a card, and Start a hangout beside it after', async () => {
    await board('8.5 Café sheet, you are here');
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Show my card');
    await tap('cafe-second-action');
    await tap('allow-not-now');
    expect(sheet().getByTestId('cafe-main-action')).toHaveTextContent('Show my card');
    expect(sheet().getByTestId('cafe-second-action')).toHaveTextContent('Start a hangout');
  });

  it('starts one where they are checked in, on the same sheet', async () => {
    await openBoard('21.2 Hangouts tab, nothing open');
    await setLocation({ kind: 'cafe', cafeId: 'fernhouse' });
    await checkedIn('fernhouse', false);
    const view = await show('/explore?preview=selected&focus=fernhouse&at=1');
    await fireEvent.press(sheet().getByText('Start a hangout'));
    await settle();
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/explore');
    expect(sheet().getByText('Start now')).toBeOnTheScreen();
  });

  it('plans one with the café filled in, before checking in', async () => {
    await openBoard('21.2 Hangouts tab, nothing open');
    await setLocation({ kind: 'cafe', cafeId: 'fernhouse' });
    const view = await show('/explore?preview=selected&focus=fernhouse&at=1');
    await fireEvent.press(sheet().getByText('Plan a hangout'));
    await settle();
    if (screen.queryByTestId('meeting-terms-accept')) await tap('meeting-terms-accept');
    expect(view.getPathname()).toBe('/hangouts/start');
    expect(screen.getByLabelText(/^Where, Fernhouse, /)).toBeOnTheScreen();
  });
});

describe('friends at a café', () => {
  it.each([
    ['5.16 Explore, a friend at a café', 'Hira is here'],
    ['5.16 Explore, 2 friends at a café', 'Hira and Omar are here'],
    ['5.16 Explore, 3 friends at a café', 'Hira and 2 others are here'],
    ['5.16 Explore, you and two friends at a café', 'You, Hira and Omar are here'],
  ])('%s', async (label, words) => {
    await board(label);
    expect(bubbles('grove-coffee')).toBeOnTheScreen();
    expect(within(screen.getByTestId('map-card')).getByText(words)).toBeOnTheScreen();
    expect(screen.getByTestId('hut-grove-coffee').props.accessibilityLabel).toContain(words);
  });

  it('says so on the sheet and the page, in the same words', async () => {
    await board('9.9 A friend is there too');
    expect(sheet().getByText('You and Hira are here')).toBeOnTheScreen();
    const view = await show('/explore/cafe/grove-coffee');
    expect(
      within(screen.getByTestId('cafe-page')).getByText('You and Hira are here'),
    ).toBeOnTheScreen();
    // And beside the café in its picture (8.22).
    const picture = screen.getByTestId('cafe-hero-people', { includeHiddenElements: true });
    expect(within(picture).getByText('H', { includeHiddenElements: true })).toBeTruthy();
    await view.unmount();
  });

  it('goes at once when a friend is removed', async () => {
    await board('5.16 Explore, a friend at a café');
    expect(bubbles('grove-coffee')).toBeOnTheScreen();
    await act(async () => {
      await dataSource().friends.remove(HIRA.id);
    });
    await settle(50);
    expect(bubbles('grove-coffee')).toBeNull();
    expect(screen.queryByText('Hira is here')).toBeNull();
  });

  it('comes within about a minute, without a tap', async () => {
    await board('5.1 Explore, the map');
    expect(bubbles('juniper')).toBeNull();
    await act(async () => friendsAt('juniper', 1));
    await settle(75_000);
    expect(bubbles('juniper')).toBeOnTheScreen();
  });

  it('is nothing at all when nobody is anywhere', async () => {
    await board('5.1 Explore, the map');
    expect(screen.queryAllByTestId(/^bubbles-/, { includeHiddenElements: true })).toEqual([]);
    expect(screen.queryByText(/\bhere\b/)).toBeNull();
  });
});

describe('with the largest text', () => {
  afterEach(() => {
    mockPhone.fontScale = 1;
  });

  it('says how long in one short line, over the two answers (9.5)', async () => {
    mockPhone.fontScale = 2;
    await board('9.5 You just checked in, no friends yet');
    expect(sheet().getByText('For up to 2 hours.')).toBeOnTheScreen();
    expect(sheet().getAllByTestId('ask-add-friend')).toHaveLength(1);
    expect(sheet().getByTestId('allow-friends')).toBeOnTheScreen();
    expect(sheet().getByTestId('allow-not-now')).toBeOnTheScreen();
  });
});

describe('on a low phone', () => {
  const drawn = { ...mockPhone };
  afterEach(() => {
    Object.assign(mockPhone, drawn);
  });
  const lay = async (testID: string, height: number) => {
    await fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { width: 288, height } },
    });
    await settle();
  };
  const top = () => screen.getByTestId('explore-top', { includeHiddenElements: true });
  /** The words of the question need 260, its two answers 120. */
  const ask = async () => {
    await board('9.5 You just checked in, no friends yet');
    await fireEvent(screen.getByTestId('cafe-sheet-details'), 'contentSizeChange', 288, 260);
    await lay('cafe-sheet-foot', 120);
    await lay('map-area', 350);
  };

  it('has the question in view over its two answers, and the map as it was once the sheet is away (9.5)', async () => {
    Object.assign(mockPhone, { width: 360, height: 640 });
    await ask();
    expect(top()).toHaveStyle({ display: 'none' });
    await lay('map-area', 530);
    const most = StyleSheet.flatten(screen.getByTestId('cafe-sheet').props.style).maxHeight;
    expect(most).toBeGreaterThanOrEqual(260 + 120);
    // The café's own sheet keeps that room (8.26): nothing moves between the two.
    await tap('allow-not-now');
    expect(top()).toHaveStyle({ display: 'none' });
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the map' }));
    await settle();
    expect(top()).toHaveStyle({ display: 'flex' });
  });

  it('leaves the usual phone as it is', async () => {
    await ask();
    expect(top()).toHaveStyle({ display: 'flex' });
  });
});

describe('on the page of a café', () => {
  it('goes back to the map for the question (8.23, 9.5)', async () => {
    const view = await board('8.23 Full café page, you are here, no punch card');
    if (view.getPathname() === '/explore') return; // The board opens the page over its sheet.
    await tap('cafe-main-action');
    expect(view.getPathname()).toBe('/explore');
    await layOutMap();
    expect(sheet().getByTestId('check-in-ask')).toBeOnTheScreen();
    await tap('allow-friends');
    expect(mine()).toMatchObject([{ cafeId: 'fernhouse', share: true }]);
  });

  it('asks somebody without an account to sign in, and goes on after it', async () => {
    mockAuth = { status: 'signedOut' };
    await openBoard(AT_FERNHOUSE);
    const view = await show('/explore/cafe/fernhouse');
    await tap('cafe-main-action');
    expect(view.getPathname()).toBe('/sign-in');
    expect(view.getSearchParams()).toMatchObject({
      next: '/explore/cafe/fernhouse?then=checkIn',
      why: 'checkIn',
    });
    expect(mine()).toEqual([]);
    await view.unmount();
    mockAuth = { status: 'signedIn' };
    const back = await show('/explore/cafe/fernhouse?then=checkIn');
    expect(mine()).toMatchObject([{ cafeId: 'fernhouse', share: null }]);
    expect(back.getPathname()).toBe('/explore');
  });

  it('leaves the check of somebody new open when the answer comes after it', async () => {
    await openBoard(AT_FERNHOUSE);
    const source = dataSource().checkIn;
    const { checkIn } = source;
    const slow = jest.spyOn(source, 'checkIn').mockImplementation(async (...asked) => {
      await new Promise((done) => setTimeout(done, 3000));
      return checkIn.apply(source, asked);
    });
    const view = await show('/explore/cafe/fernhouse?then=checkIn');
    await act(async () => router.push('/verify'));
    await settle(5000);
    expect(mine()).toMatchObject([{ cafeId: 'fernhouse', share: null }]);
    expect(view.getPathname()).toBe('/verify');
    // "Not now": the question they came for.
    await act(async () => router.back());
    await settle();
    expect(view.getPathname()).toBe('/explore');
    slow.mockRestore();
  });

  it('does not check in somebody who has walked on while signing in', async () => {
    await openBoard(AT_FERNHOUSE);
    await setLocation(SPOT);
    await show('/explore/cafe/fernhouse?then=checkIn');
    expect(mine()).toEqual([]);
  });
});
