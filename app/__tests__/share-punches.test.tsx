// Sharing an order's punches with friends (10.8 to 10.10) through the real router on the simulated world:
// who gets how many, what it does to the person's own card, and everything that can move meanwhile.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, usePathname } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import CardScreen from '../src/app/(tabs)/wallet/[cafe]';
import MyFriendCodeScreen from '../src/app/friends/code';
import ScanFriendScreen from '../src/app/friends/scan';
import SharePunchesScreen from '../src/app/share-punches/[visit]';
import { dataSource, friendsData } from '../src/data';
import { AYESHA, HINA, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import { MANY_FRIENDS } from '../src/data/sim/boards/friends';
import { GROVE } from '../src/data/sim/boards/kit';
import { setConnection } from '../src/data/sim/connection';
import { counterRedeem, counterUndoLast, worldNow } from '../src/data/sim/counter';
import { simFriends } from '../src/data/sim/friendsSource';
import { addFriend } from '../src/data/sim/rules/friends';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import {
  cardNow,
  closedWords,
  goesAwayText,
  orderLines,
  SHARE_NOT_KNOWN,
  sharedWords,
  shareLabel,
} from '../src/lib/friends';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockAuth = { status: 'signedIn', userId: 'ayesha', phone: '923000000000' };
jest.mock('../src/lib/auth', () => ({ useAuth: () => mockAuth, useAuthIfAny: () => mockAuth }));

jest.setTimeout(30_000);

function Stub() {
  return <Text>{`At ${usePathname()}`}</Text>;
}
const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  explore: Stub,
  'friends/index': Stub,
  'friends/code': MyFriendCodeScreen,
  'friends/scan': ScanFriendScreen,
  'person/[id]/index': Stub,
  'share-punches/[visit]': SharePunchesScreen,
  '(tabs)/wallet/[cafe]/index': CardScreen,
  wallet: Stub,
};

// The router's test library runs on fake timers.
const settle = (ms = 600) => act(async () => jest.advanceTimersByTimeAsync(ms));
async function show(label: string) {
  const { pathname, params = {} } = await openBoard(label);
  const rest = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => {
    delete rest[key];
    return encodeURIComponent(params[key]!);
  });
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await settle();
}
// The screen on top: the ones under it stay mounted.
const top = (testID: string) => screen.getAllByTestId(testID).at(-1)!;
const press = (testID: string) => fireEvent.press(top(testID));
async function tap(testID: string) {
  await press(testID);
  await settle();
}
const world = () => currentWorld()!;
const count = () => top('share-card-count').props.children as string;
/** Something happens on another phone. */
async function meanwhile(what: () => Promise<unknown>) {
  await act(async () => void (await what()));
  await settle();
}
const give = `share-give-${HIRA.id}`;
const less = `share-less-${HIRA.id}`;

beforeEach(() => {
  mockPhone.fontScale = 1;
  mockAuth.status = 'signedIn';
});
afterEach(() => jest.restoreAllMocks());

describe('who gets them (10.8)', () => {
  it('moves the card at once, and the button waits for a friend', async () => {
    await show('10.8 Share punches');
    expect(top('share-order')).toHaveTextContent(
      /2 punches from today, .*Share them until tomorrow, /,
    );
    expect(screen.getByText('Your card now')).toBeOnTheScreen();
    expect(count()).toBe('4 of 6');
    expect(top('share-confirm')).toBeDisabled();
    expect(screen.getByText('Only the punches move. The visit stays yours.')).toBeOnTheScreen();
    expect(screen.getByText("Once shared, you can't take it back.")).toBeOnTheScreen();

    await press(give);
    expect(screen.getByText('Your card after')).toBeOnTheScreen();
    expect(count()).toBe('3 of 6');
    expect(top('share-left')).toHaveTextContent('1 left');
    expect(top('share-confirm')).toBeEnabled();
    expect(screen.getByText('Share 1 punch')).toBeOnTheScreen();

    await press(give);
    expect(top(`share-count-${HIRA.id}`)).toHaveTextContent('2');
    expect(count()).toBe('2 of 6');
    expect(top('share-left')).toHaveTextContent('None left');
    // Nothing is left, for her or for anybody else.
    expect(top(give)).toBeDisabled();
    expect(top(`share-give-${OMAR_PAGE}`)).toBeDisabled();

    await press(less);
    await press(less);
    expect(count()).toBe('4 of 6');
    expect(screen.queryByTestId(less)).toBeNull();
    expect(top('share-confirm')).toBeDisabled();
  });

  it('shows the card they hold when the café has changed its number of slots', async () => {
    const { walletCard } = dataSource();
    jest.spyOn(dataSource(), 'walletCard').mockImplementation(async (cafe) => {
      const card = await walletCard(cafe);
      return card && { ...card, slots: 8, punches: 3 };
    });
    await show('10.8 Share punches');
    // Worked out from the card after a share it would be 4 of 6: that can be a new card.
    expect(count()).toBe('3 of 8');
    await press(give);
    expect(count()).toBe('3 of 6');
  });

  it('leaves out somebody who works at the café, and says nothing of it', async () => {
    await show('10.8 Share punches');
    expect(screen.queryByTestId(`share-friend-${HINA.id}`)).toBeNull();
    expect(screen.queryByText(/Hina|can't get/i)).toBeNull();
  });

  it('gives one punch for each drink: those of an event stay', async () => {
    await show('10.8 Share punches, one punch only');
    const { id } = world().loyalty.visits.at(-1)!;
    await meanwhile(async () =>
      updateWorld(({ loyalty }) => ({
        loyalty: {
          ...loyalty,
          visits: loyalty.visits.map((v) => (v.id === id ? { ...v, punchesNet: 2 } : v)),
        },
      })),
    );
    expect(top('share-order')).toHaveTextContent(/1 punch from today.*Share it until tomorrow/);
    await press(give);
    expect(top(give)).toBeDisabled();
  });

  it('holds 40 friends, with the button in the same place', async () => {
    await show('10.8 Share punches, 40 friends');
    expect(screen.getAllByTestId(/^share-friend-/)).toHaveLength(MANY_FRIENDS);
    await press(`share-give-p:many-${MANY_FRIENDS - 1}`);
    await tap('share-confirm');
    expect(screen.getByTestId('share-done')).toBeOnTheScreen();
  });
});

describe('out of a full card (10.9)', () => {
  it('says that the drink goes away as soon as one is given, and takes it back', async () => {
    await show('10.9 Share from a full card, 1 punch on the new one');
    await press(give);
    expect(screen.queryByTestId('share-loses')).toBeNull();
    expect(count()).toBe('0 of 6');
    await press(give);
    expect(top('share-loses')).toHaveTextContent('Your free drink at Grove Coffee goes away.');
    expect(count()).toBe('5 of 6');
    expect(screen.getByText('Share 2 punches and lose the reward')).toBeOnTheScreen();
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('"share-loses"')).toBeLessThan(page.indexOf('"share-confirm"'));
    await press(less);
    expect(screen.queryByTestId('share-loses')).toBeNull();
    expect(screen.getByText('Share 1 punch')).toBeOnTheScreen();
  });

  it('counts two rewards of an order that filled two cards', async () => {
    await show('10.9 Share from two full cards');
    expect(top('share-loses')).toHaveTextContent('Your 2 free drinks at Grove Coffee go away.');
    await tap('share-confirm');
    expect(screen.getByText('Hira and Omar have your punches')).toBeOnTheScreen();
    expect(world().loyalty.rewards.filter((r) => r.voidedAt !== null)).toHaveLength(2);
  });
});

describe('shared (10.10)', () => {
  it('says who got what, then goes back to the card, where the row is gone', async () => {
    await show('10.3 Card, punches to share');
    await tap('share-offer');
    await tap(give);
    await tap('share-confirm');
    expect(screen.getByText('Hira has your punch')).toBeOnTheScreen();
    expect(top('share-done-where')).toHaveTextContent('1 punch at Grove Coffee');
    expect(screen.getByText('Hira gets a notification.')).toBeOnTheScreen();
    expect(top('share-own-count')).toHaveTextContent('0 of 6');
    await tap('share-done-back');
    expect(screen.getByTestId('card-detail')).toBeOnTheScreen();
    expect(screen.queryByTestId('share-offer')).toBeNull();
    expect(screen.getByTestId('card-share-given')).toHaveTextContent(/Shared 1 punch with Hira/);
  });

  it.each([
    [
      '10.10 Punches shared, with two friends',
      /^Hira and Omar have/,
      '1 punch each at Grove Coffee',
    ],
    [
      '10.10 Punches shared, with four friends',
      /^4 friends have/,
      '2 for Adil, 1 for Amna, 1 for Bisma and 1 for Danish at Grove Coffee',
    ],
    ['10.10 Punches shared, the reward gone', /^Hira has/, '1 punch at Grove Coffee'],
  ])('%s', async (label, title, where) => {
    await show(label);
    expect(screen.getByText(title)).toBeOnTheScreen();
    expect(top('share-done-where')).toHaveTextContent(where);
  });

  it('goes to the card after a link, with nothing under it', async () => {
    await show('10.10 Punches shared');
    expect(top('share-own-count')).toHaveTextContent('3 of 6');
    await tap('share-done-back');
    expect(screen.getByTestId('card-detail')).toBeOnTheScreen();
  });
});

describe('something moved meanwhile', () => {
  const closed = (text: RegExp) => {
    expect(screen.queryByTestId('share-confirm')).toBeNull();
    expect(screen.getByText(text)).toBeOnTheScreen();
  };

  it('closes when the 24 hours run out on the screen', async () => {
    await show('10.8 Share punches, the 24 hours end in a minute');
    expect(top('share-confirm')).toBeEnabled();
    await settle(60_000);
    closed(/too late to share/);
    await tap('share-see-card');
    expect(screen.getByTestId('card-detail')).toBeOnTheScreen();
  });

  it('closes when the barista undoes the order', async () => {
    await show('10.8 Share punches, one given');
    await meanwhile(counterUndoLast);
    closed(/order cannot be shared/);
  });

  it('says it was undone in the same second', async () => {
    await show('10.8 Share punches, one given');
    const send = jest.spyOn(friendsData(), 'share').mockImplementationOnce(async () => {
      await counterUndoLast();
      return { ok: false, reason: 'undone' };
    });
    await tap('share-confirm');
    expect(send).toHaveBeenCalledTimes(1);
    closed(/barista undid this order/);
  });

  it('closes when the reward was used', async () => {
    await show('10.9 Share from a full card');
    await meanwhile(() => counterRedeem(GROVE, world().loyalty.rewards.at(-1)!.id));
    closed(/order cannot be shared/);
    expect(screen.getByText(/in a reward you used/)).toBeOnTheScreen();
  });

  it('keeps who was chosen when the card changed, and waits for how it is now', async () => {
    await show('10.8 Share punches, one given');
    const { options } = friendsData();
    let answer = () => {};
    jest.spyOn(friendsData(), 'share').mockResolvedValueOnce({ ok: false, reason: 'changed' });
    jest.spyOn(friendsData(), 'options').mockImplementationOnce(async (visit) => {
      await new Promise<void>((resolve) => (answer = resolve));
      return options(visit);
    });
    await tap('share-confirm');
    expect(top('share-error')).toHaveTextContent(/Your card changed just now/);
    expect(top(`share-count-${HIRA.id}`)).toHaveTextContent('1');
    expect(top('share-confirm')).toBeDisabled();
    await act(async () => answer());
    await settle();
    expect(top('share-confirm')).toBeEnabled();
    await tap('share-confirm');
    expect(screen.getByText('Hira has your punch')).toBeOnTheScreen();
  });

  it('chooses again when fewer punches are left', async () => {
    await show('10.8 Share punches, one given');
    jest.spyOn(friendsData(), 'share').mockResolvedValueOnce({ ok: false, reason: 'not_enough' });
    await tap('share-confirm');
    expect(top('share-error')).toHaveTextContent(/Fewer punches are left/);
    await press(less);
    expect(screen.queryByTestId('share-error')).toBeNull();
  });

  it('never says that a friend left, a block or a job at the café', async () => {
    await show('10.8 Share punches, one given');
    // Only the server has heard of it when it is sent.
    jest.spyOn(friendsData(), 'share').mockImplementationOnce(async () => {
      await simFriends.remove(HIRA.id);
      return { ok: false, reason: 'not_friends' };
    });
    await tap('share-confirm');
    expect(top('share-error')).toHaveTextContent(
      'Somebody you chose cannot get these punches now. Choose again.',
    );
    expect(screen.queryByTestId(`share-friend-${HIRA.id}`)).toBeNull();
    expect(count()).toBe('4 of 6');
    expect(top('share-confirm')).toBeDisabled();
  });
});

describe('a lost answer', () => {
  it('sends the same request again, which shares once', async () => {
    await show('10.8 Share punches, one given');
    const send = jest.spyOn(friendsData(), 'share').mockRejectedValueOnce(new Error('lost'));
    await tap('share-confirm');
    expect(top('share-error')).toHaveTextContent(SHARE_NOT_KNOWN);
    await tap('share-confirm');
    expect(screen.getByText('Hira has your punch')).toBeOnTheScreen();
    const [first, second] = send.mock.calls;
    expect(second).toEqual(first);
    expect(world().loyalty.shares).toHaveLength(1);
  });

  it('still says so when the order cannot be read again either', async () => {
    await show('10.8 Share punches, one given');
    jest.spyOn(friendsData(), 'share').mockRejectedValueOnce(new Error('lost'));
    const read = jest.spyOn(friendsData(), 'options').mockRejectedValue(new Error('lost'));
    await tap('share-confirm');
    expect(screen.getByText('This did not load')).toBeOnTheScreen();
    expect(top('share-error')).toHaveTextContent(SHARE_NOT_KNOWN);
    // The order is there again, and nothing was shared.
    read.mockRestore();
    await fireEvent.press(screen.getByText('Try again'));
    await settle();
    expect(top('share-confirm')).toBeEnabled();
  });

  it('says who got them when it had been shared after all', async () => {
    await show('10.8 Share punches, one given');
    const { share } = friendsData();
    jest.spyOn(friendsData(), 'share').mockImplementationOnce(async (...sent) => {
      await share(...sent);
      throw new Error('lost');
    });
    await tap('share-confirm');
    expect(screen.getByText('You shared this order')).toBeOnTheScreen();
    expect(screen.getByText('Hira got 1 punch. Each order can be shared once.')).toBeOnTheScreen();
    expect(world().loyalty.shares).toHaveLength(1);
  });
});

describe('nobody to share with', () => {
  it('leads to adding a friend, and back here afterwards', async () => {
    await show('10.8 Share punches, no friends yet');
    expect(screen.getByTestId('friend-qr')).toBeOnTheScreen();
    await settle(5000);
    const { code } = world().friends.codes.find((c) => c.userId === AYESHA.id)!;
    await act(() =>
      updateWorld((w) => ({ friends: addFriend(w, MAHAM_PAGE, code, worldNow(w)).part })),
    );
    await settle(5000);
    expect(screen.getByLabelText('Maham is your friend now')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-friends')).toBeNull();
    await tap('add-share');
    await tap(`share-give-${MAHAM_PAGE}`);
    expect(top('share-confirm')).toBeEnabled();
  });

  it('says so once, and Back does not lead in a circle', async () => {
    await show('10.8 Share punches, no friends yet');
    await tap('top-back');
    expect(screen.getByText('No friends yet')).toBeOnTheScreen();
    await settle(5000);
    expect(screen.queryByTestId('friend-qr')).toBeNull();
    await tap('friends-add');
    expect(screen.getByTestId('friend-qr')).toBeOnTheScreen();
  });

  it('says that none of them can get punches here', async () => {
    await show('10.8 Share punches, nobody can get them');
    expect(
      screen.getByText('None of your friends can get punches from this café.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('share-confirm')).toBeNull();
    expect(screen.queryByText('No friends yet')).toBeNull();
    expect(screen.queryByTestId('friend-qr')).toBeNull();
  });

  it('says neither while their friends are still being read', async () => {
    const list = jest.spyOn(friendsData(), 'list').mockReturnValue(new Promise(() => {}));
    await show('10.8 Share punches, nobody can get them');
    expect(screen.getByTestId('share-punches')).toBeOnTheScreen();
    expect(screen.queryByTestId('share-nobody')).toBeNull();
    expect(screen.queryByTestId('share-no-friends')).toBeNull();
    expect(screen.queryByTestId('friend-qr')).toBeNull();
    list.mockRestore();
  });

  it('does not say that they have no friends when that cannot be read', async () => {
    const list = jest.spyOn(friendsData(), 'list').mockRejectedValue(new Error('lost'));
    await show('10.8 Share punches, nobody can get them');
    expect(screen.getByTestId('share-nobody')).toBeOnTheScreen();
    list.mockRestore();
  });
});

describe('without the internet, and signed out', () => {
  it('cannot open', async () => {
    await show('10.8 Share punches, no internet');
    expect(screen.getByText(/Sharing punches needs/)).toBeOnTheScreen();
    expect(screen.queryByTestId('share-order')).toBeNull();
  });

  it('cannot share once it is gone, says so, and keeps who was chosen', async () => {
    await show('10.8 Share punches, one given');
    await meanwhile(() => setConnection('offline'));
    expect(top('share-error')).toHaveTextContent(/No internet/);
    expect(top('share-confirm')).toBeDisabled();
    await meanwhile(() => setConnection('online'));
    await settle(5000);
    expect(screen.queryByTestId('share-error')).toBeNull();
    expect(top(`share-count-${HIRA.id}`)).toHaveTextContent('1');
    expect(top('share-confirm')).toBeEnabled();
  });

  it('asks to sign in first', async () => {
    mockAuth.status = 'signedOut';
    await show('10.8 Share punches');
    expect(screen.getByText('Sign in to share punches')).toBeOnTheScreen();
    expect(screen.queryByTestId('share-order')).toBeNull();
  });
});

describe('on a phone 360 wide', () => {
  it.each([1, 2])('keeps the button in reach with text at %s', async (fontScale) => {
    mockPhone.fontScale = fontScale;
    await show('10.9 Share from a full card');
    const page = find(screen.toJSON() as unknown as Json, 'share-punches')!;
    const boxes = layOut(page, { width: 360, height: 640, fontScale });
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
    }
    const at = (testID: string) => boxes.find((box) => box.node.props.testID === testID)!;
    const button = at('share-confirm');
    expect(button.y + button.height).toBeLessThanOrEqual(640);
    // Most of the screen is still the page.
    expect(button.y).toBeGreaterThan(320);
    for (const testID of [give, less]) {
      expect(at(testID).width).toBeGreaterThanOrEqual(48);
      expect(at(testID).height).toBeGreaterThanOrEqual(48);
    }
  });
});

describe('the words', () => {
  const lost = (...items: string[]) => items.map((rewardText, i) => ({ id: `r${i}`, rewardText }));

  it.each([
    [['1 free drink'], 'Your free drink at Grove goes away.'],
    [['A slice of cake'], 'Your slice of cake at Grove goes away.'],
    [['Half price on beans'], 'Your reward at Grove goes away.'],
    [['1 free drink', '1 free drink'], 'Your 2 free drinks at Grove go away.'],
    [['1 slice of cake', '1 slice of cake'], 'Your 2 rewards at Grove go away.'],
    [['1 free drink', '1 cookie'], 'Your 2 rewards at Grove go away.'],
  ])('%s', (items, words) => {
    expect(goesAwayText(lost(...items), 'Grove')).toBe(words);
  });

  it('puts every reward that goes on the button', () => {
    expect(shareLabel(0, 0, 1)).toBe('Share 1 punch');
    expect(shareLabel(0, 0, 3)).toBe('Share punches');
    expect(shareLabel(3, 2, 9)).toBe('Share 3 punches and lose 2 rewards');
  });

  it('knows the card as it is from what one punch would leave', () => {
    const after = (punches: number, loses: string[]) => [
      { punches: 1, card: { slots: 6, punches }, loses: lost(...loses) },
    ];
    expect(cardNow(after(3, []))).toEqual({ slots: 6, punches: 4 });
    expect(cardNow(after(5, ['1 free drink']))).toEqual({ slots: 6, punches: 0 });
    expect(cardNow([])).toBeNull();
  });

  it('names nobody who left in that second', () => {
    const made = (name: string | null, punches: number) => ({
      id: `${name}`,
      at: '',
      punches,
      person: name === null ? null : { id: name, name, initials: name[0]!, photo: null },
    });
    expect(sharedWords([made(null, 2)], 'Grove')).toEqual({
      title: 'Your friend has your 2 punches',
      where: '2 punches at Grove',
      told: 'Your friend gets a notification.',
    });
    expect(sharedWords([made(null, 1), made('Sana', 2)], 'Grove')).toMatchObject({
      title: 'A friend and Sana have your punches',
      where: '1 for a friend and 2 for Sana at Grove',
    });
    expect(closedWords({ shared: 2, shares: [made(null, 2)] }, true).line).toBe(
      'A friend got 2 punches. Each order can be shared once.',
    );
  });

  it('says the day of an order and of its end', () => {
    const order = {
      canShare: 2,
      at: '2026-12-30T22:40:00+05:00',
      until: '2026-12-31T22:40:00+05:00',
    };
    const now = new Date('2026-12-31T08:00:00+05:00');
    expect(orderLines(order as never, now).replace(/\u00a0/g, ' ')).toBe(
      '2 punches from yesterday, 10:40 pm.\nShare them until today, 10:40 pm.',
    );
  });
});
