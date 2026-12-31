// Profile, notifications, help, deleting an account and the question for notifications (7.3 to 7.11
// and 18.3) in the real router, on the simulated world.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Share, Text } from 'react-native';

import AskNotifications from '../src/app/ask-notifications';
import Notifications from '../src/app/notifications';
import Profile from '../src/app/profile';
import DeleteConfirm from '../src/app/profile/delete/confirm';
import DeleteDone from '../src/app/profile/delete/done';
import DeleteAccount from '../src/app/profile/delete/index';
import Help from '../src/app/profile/help';
import SignIns from '../src/app/profile/sign-ins';
import { groupNotices, noticeHref, noticeTime } from '../src/components/account/notices';
import { TextScalePreviewContext } from '../src/components/ui/textScale';
import { dataSource, type Notice } from '../src/data';
import { HIRA } from '../src/data/invented';
import { currentWorld, playAsCustomer, playSignedOut, simSignInWith } from '../src/data/sim';
import { targetOf } from '../src/data/sim/read/notifications';
import { askDue } from '../src/data/sim/rules/person';
import { AuthProvider } from '../src/lib/auth';
import { lahoreMoment } from '../src/lib/lahore';
import { openBoard } from '../testing/world';

let mockEnv = 'dev';
let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => mockEnv }));
// The words and switches about pushes as they are built, for the day pushes work (D111).
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

function VerifyStub() {
  const { why } = useLocalSearchParams<{ why?: string }>();
  return <Text>{`Verify screen, ${why}`}</Text>;
}

let textScale = 1;
const app = {
  _layout: () => (
    <TextScalePreviewContext.Provider value={textScale}>
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </AuthProvider>
    </TextScalePreviewContext.Provider>
  ),
  explore: () => <Text>Explore screen</Text>,
  profile: Profile,
  'profile/help': Help,
  'friends/index': () => <Text>Friends screen</Text>,
  'profile/sign-ins': SignIns,
  'profile/delete/index': DeleteAccount,
  'profile/delete/confirm': DeleteConfirm,
  'profile/delete/done': DeleteDone,
  notifications: Notifications,
  'ask-notifications': AskNotifications,
  verify: VerifyStub,
  'wallet/[cafe]/reward': () => <Text>Reward screen</Text>,
  'owner/[cafeId]': () => <Text>Manage screen</Text>,
};

const settle = () => act(async () => {});
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
async function open(board: string, initialUrl: string) {
  await openBoard(board);
  const view = await renderRouter(app, { initialUrl });
  await settle();
  return view;
}
const world = () => currentWorld()!;

afterEach(() => {
  mockEnv = 'dev';
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  textScale = 1;
  jest.restoreAllMocks();
});

describe('Settings (7.3, 7.4)', () => {
  it('changes a notification switch at once', async () => {
    await open('7.3 Settings', '/profile');
    expect(screen.getByTestId('toggle-punches')).toBeChecked();
    expect(screen.getByTestId('toggle-events')).toBeChecked();
    await press('toggle-events');
    expect(screen.getByTestId('toggle-events')).not.toBeChecked();
    expect(world().person.people.ayesha?.switches.events).toBe(false);
    // The leaderboard is hidden (lib/leaderboardShown), and so are the switches about it.
    expect(screen.queryByTestId('toggle-season')).toBeNull();
    expect(screen.queryByTestId('toggle-challenges')).toBeNull();
    expect(screen.queryByTestId('phone-settings')).toBeNull();
  });

  it('greys the switches while the phone shows no notifications, with a way to turn them on', async () => {
    await open('7.3 Settings, notifications off on the phone', '/profile');
    expect(screen.getByTestId('toggle-punches')).toBeDisabled();
    await press('phone-settings');
    expect(screen.getByTestId('toggle-punches')).toBeEnabled();
  });

  it('has no row that moved to Your page, and no phone number', async () => {
    await open('7.3 Settings', '/profile');
    expect(screen.queryByTestId('profile-friends')).toBeNull();
    expect(screen.queryByTestId('profile-page')).toBeNull();
    expect(screen.queryByTestId('profile-change-photo')).toBeNull();
    expect(screen.queryByTestId('profile-phone')).toBeNull();
    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
  });

  it('picks a home area', async () => {
    await open('7.3 Settings', '/profile');
    expect(screen.getByLabelText('Home area, Gulberg III')).toBeOnTheScreen();
    await press('profile-area');
    const other = screen.getAllByRole('radio').find((r) => !r.props.accessibilityState.checked)!;
    const name = String(other.props.accessibilityLabel);
    await fireEvent.press(other);
    await settle();
    expect(screen.getByLabelText(`Home area, ${name}`)).toBeOnTheScreen();
  });

  it('keeps the way to the person\u2019s own check', async () => {
    await open('7.3 Settings', '/profile');
    await press('profile-verify');
    expect(screen.getByText(/Verify screen/)).toBeOnTheScreen();
  });

  it('hands over the person\u2019s own data', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open('7.3 Settings', '/profile');
    await press('profile-export');
    const { message } = share.mock.calls[0]![0] as { message: string };
    expect(message).toContain('Name: Ayesha Rana');
    expect(message).toContain('Grove Coffee');
    expect(message).not.toContain('Hira');
  });

  it('adds Apple, and shows no address anywhere', async () => {
    const view = await open('7.3 Settings', '/profile');
    expect(screen.queryByText(/@/)).toBeNull();
    await press('profile-add-sign-in');
    expect(view.getPathname()).toBe('/profile/sign-ins');
    expect(screen.queryByTestId('continue-google')).toBeNull();
    await press('continue-apple');
    expect(await screen.findByText('Apple is connected.')).toBeOnTheScreen();
    expect(screen.queryByText(/@|Email/)).toBeNull();
    expect(screen.queryByTestId('continue-apple')).toBeNull();
    // Both on: nothing is left to add.
    await act(async () => router.back());
    await settle();
    expect(screen.queryByTestId('profile-add-sign-in')).toBeNull();
  });

  it('opens the same account with the sign-in that was added, and never a new one', async () => {
    await open('7.3 Settings', '/profile/sign-ins');
    await press('continue-apple');
    await screen.findByText('Apple is connected.');
    const people = currentWorld()!.auth.accounts.length;
    await act(() => playSignedOut());
    await act(async () => void (await simSignInWith('apple')));
    expect(currentWorld()!.auth.session?.userId).toBe('ayesha');
    expect(currentWorld()!.auth.accounts).toHaveLength(people);
  });

  it('says so when that sign-in has an account of its own', async () => {
    await openBoard('7.3 Settings');
    await simSignInWith('apple');
    await playAsCustomer('ayesha');
    await renderRouter(app, { initialUrl: '/profile/sign-ins' });
    await settle();
    await press('continue-apple');
    expect(screen.getByTestId('sign-in-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('sign-in-added')).toBeNull();
  });

  it('shows an owner their café, and opens it', async () => {
    const view = await open('7.4 Settings, a café owner', '/profile');
    await fireEvent.press(await screen.findByText('Manage Grove Coffee'));
    await settle();
    expect(view.getPathname()).toBe('/owner/grove-coffee');
  });

  it('asks before signing out, and stays or goes (7.11)', async () => {
    const view = await open('7.11 Sign out, are you sure', '/profile?ask=signOut');
    expect(screen.getByText('Sign out?')).toBeOnTheScreen();
    await press('sign-out-stay');
    expect(screen.queryByText('Sign out?')).toBeNull();
    await press('sign-out');
    await press('sign-out-confirm');
    await waitFor(() => expect(view.getPathname()).toBe('/explore'));
    expect(world().auth.session).toBeNull();
    expect(world().loyalty.cards.some((c) => c.userId === 'ayesha')).toBe(true);
  });

  it('says so where the server has none of it yet, and makes nothing up', async () => {
    await openBoard('7.3 Settings');
    jest.spyOn(dataSource().account, 'settings').mockResolvedValue(null);
    jest.spyOn(dataSource().account, 'exportData').mockResolvedValue(null);
    await renderRouter(app, { initialUrl: '/profile' });
    await settle();
    expect(screen.getByTestId('notices-unavailable')).toBeOnTheScreen();
    expect(screen.queryByTestId('toggle-punches')).toBeNull();
    expect(screen.queryByTestId('profile-area')).toBeNull();
    expect(screen.getByTestId('toggle-show-name')).toBeOnTheScreen();
    await press('profile-export');
    expect(screen.getByTestId('data-note')).toHaveTextContent(/cannot be exported/);
  });
});

describe('Delete account (7.5 to 7.7)', () => {
  it('lists what goes, waits for the tick and a fresh sign-in, then deletes', async () => {
    const view = await open('7.5 Delete account, what goes', '/profile/delete');
    expect(screen.getByText(/punch cards, with \d+ punch/)).toBeOnTheScreen();
    expect(screen.getByText(/ready at Lantern/)).toBeOnTheScreen();
    expect(screen.queryByText(/XP/)).toBeNull();
    expect(screen.getByText('Your friends, and your chats with them')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-next')).toBeDisabled();
    await press('delete-understood');
    await press('delete-next');
    await waitFor(() => expect(view.getPathname()).toBe('/profile/delete/confirm'));

    // Signing in is not deleting: the button is off until then, and pressed after it.
    expect(screen.getByTestId('delete-confirm')).toBeDisabled();
    await press('continue-google');
    expect(screen.getByTestId('delete-confirmed')).toBeOnTheScreen();
    expect(world().auth.accounts.some((a) => a.id === 'ayesha')).toBe(true);
    await press('delete-confirm');
    await waitFor(() => expect(view.getPathname()).toBe('/profile/delete/done'));
    const { auth, loyalty, reviews, communities, inbox } = world();
    expect(auth.session).toBeNull();
    for (const rows of [
      auth.devices,
      loyalty.cards,
      loyalty.rewards,
      loyalty.visits,
      loyalty.xp,
      communities.memberships,
      communities.rsvps,
      inbox.pushes,
    ]) {
      expect(rows.some((row) => row.userId === 'ayesha')).toBe(false);
    }
    expect(auth.accounts.some((a) => a.id === 'ayesha')).toBe(false);
    expect(reviews.reviews.some((r) => r.authorId === 'ayesha')).toBe(false);
    await press('delete-close');
    expect(view.getPathname()).toBe('/explore');
  });

  it('keeps the account', async () => {
    const view = await open('7.5 Delete account, what goes', '/profile/delete');
    await press('delete-keep');
    expect(view.getPathname()).toBe('/profile');
  });

  it('stops the only owner of a café', async () => {
    await open('7.5 Delete account, the only owner of a café', '/profile/delete');
    expect(screen.getByText(/You are the only owner of Grove Coffee/)).toBeOnTheScreen();
    expect(screen.getByTestId('delete-next')).toBeDisabled();
    expect(screen.queryByTestId('delete-understood')).toBeNull();
  });

  it('says nothing was deleted when it fails, with the wrong account or without a connection', async () => {
    await open('7.6 Delete account, make sure it is you', '/profile/delete/confirm');
    const { account } = dataSource();
    jest
      .spyOn(account, 'confirmDelete')
      .mockResolvedValueOnce({ ok: false, reason: 'otherAccount' });
    await press('continue-google');
    expect(screen.getByTestId('delete-error')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-confirm')).toBeDisabled();
    await press('continue-google');
    jest.spyOn(account, 'deleteAccount').mockRejectedValueOnce(new Error('offline'));
    await press('delete-confirm');
    expect(screen.getByText(/Nothing was deleted\. Check your connection/)).toBeOnTheScreen();
    // Too long ago by now: the fresh sign-in is asked again.
    jest.spyOn(account, 'deleteAccount').mockResolvedValueOnce({ ok: false, reason: 'signIn' });
    await press('delete-confirm');
    expect(screen.getByTestId('continue-google')).toBeOnTheScreen();
    expect(world().auth.accounts.some((a) => a.id === 'ayesha')).toBe(true);
  });

  it('does not offer it where the server cannot do it yet', async () => {
    await openBoard('7.5 Delete account, what goes');
    jest.spyOn(dataSource().account, 'losses').mockResolvedValue(null);
    await renderRouter(app, { initialUrl: '/profile/delete' });
    await settle();
    expect(screen.getByTestId('delete-unavailable')).toBeOnTheScreen();
    expect(screen.queryByTestId('delete-next')).toBeNull();
  });
});

describe('Notifications (7.8)', () => {
  it('opens the screen a row is about, and marks it as read', async () => {
    const view = await open('7.8 Notifications', '/notifications');
    // Without the rows of the chats, which are not on the server's list.
    const unread = screen
      .getAllByLabelText(/^Unread, /)
      .filter((row) => !String(row.props.testID).startsWith('notice-chat-')).length;
    await fireEvent.press(screen.getAllByLabelText(/^Unread, .*Lantern/)[0]!);
    await settle();
    expect(view.getPathname()).toBe('/wallet/lantern/reward');
    const list = (await dataSource().account.notices())!;
    expect(list.filter((n) => !n.read)).toHaveLength(unread - 1);
  });

  it.each([
    ['a kind nobody has heard of', 'later', 'later'],
    ['something new about a hangout', 'hangout', 'hangoutPhotos'],
  ])('shows the words of %s and opens nothing', async (_, kind, target) => {
    await openBoard('7.8 Notifications');
    const { account } = dataSource();
    const notice = {
      id: 'n-new',
      kind,
      title: 'Something new',
      body: 'Its own words.',
      at: dataSource().now().toISOString(),
      read: false,
      target: { screen: target, hangoutId: 'h1' },
    } as unknown as Notice;
    jest.spyOn(account, 'notices').mockResolvedValue([notice]);
    const read = jest.spyOn(account, 'markNoticeRead').mockResolvedValue(undefined);
    const view = await renderRouter(app, { initialUrl: '/notifications' });
    await settle();
    expect(screen.getByText('Something new')).toBeOnTheScreen();
    expect(screen.getByText('Its own words.')).toBeOnTheScreen();
    await press('notice-n-new');
    expect(read).toHaveBeenCalledWith('n-new');
    expect(view.getPathname()).toBe('/notifications');
  });

  it('marks all as read, and the button goes', async () => {
    await open('7.8 Notifications', '/notifications');
    await press('mark-all-read');
    expect(screen.queryAllByLabelText(/^Unread, /)).toHaveLength(0);
    expect(screen.queryByTestId('mark-all-read')).toBeNull();
  });

  it('says there is nothing new', async () => {
    await open('7.8 Notifications, nothing yet', '/notifications');
    expect(screen.getByText('Nothing new')).toBeOnTheScreen();
    expect(screen.getByText('Punches, rewards and events show up here.')).toBeOnTheScreen();
  });

  it('shows a failure with Try again, and no rows where there is no server yet', async () => {
    await openBoard('7.8 Notifications');
    const read = jest.spyOn(dataSource().account, 'notices');
    read.mockRejectedValueOnce(new Error('offline'));
    await renderRouter(app, { initialUrl: '/notifications' });
    await settle();
    expect(screen.getByText('This did not load')).toBeOnTheScreen();
    read.mockResolvedValue(null);
    await press('try-again');
    expect(screen.getByTestId('notifications-unavailable')).toBeOnTheScreen();
  });

  it('keeps 30 days, newest first, whatever the switches say', async () => {
    await openBoard('7.8 Notifications');
    const now = dataSource().now().getTime();
    const list = (await dataSource().account.notices())!;
    const times = list.map((n) => Date.parse(n.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(times.every((t) => t > now - 30 * 86_400_000)).toBe(true);
    await dataSource().account.setSwitch('rewards', false);
    expect(await dataSource().account.notices()).toHaveLength(list.length);
  });

  it('groups by day and names a route for every target', () => {
    const now = new Date(lahoreMoment(2026, 11, 23, 17, 0));
    const at = (day: number) => new Date(lahoreMoment(2026, 11, day, 9, 0)).toISOString();
    const notice = (day: number): Notice => ({
      id: String(day),
      kind: 'event',
      title: '',
      body: '',
      at: at(day),
      read: true,
      target: null,
    });
    expect(
      groupNotices([23, 22, 21, 17, 16].map(notice), now).map((g) => [g.label, g.items.length]),
    ).toEqual([
      ['Today', 1],
      ['Yesterday', 1],
      ['This week', 2],
      ['Earlier', 1],
    ]);
    expect([23, 22, 21].map((day) => noticeTime(at(day), now))).toEqual([
      '9\u00a0am',
      '9\u00a0am',
      '21 Dec',
    ]);
    for (const link of [
      '/wallet/grove-coffee',
      '/wallet/grove-coffee/reward',
      '/communities/event/e1',
      '/communities/margin-notes',
      '/organiser/margin-notes/event/e1',
      '/organiser/margin-notes/event/e1/payments',
      '/explore/reviews/lantern',
      '/explore/cafe/lantern',
      '/leaderboard',
      '/leaderboard?show=challenges',
      '/leaderboard/result/2026-11',
    ]) {
      expect(noticeHref(targetOf(link)!)).toBe(link);
    }
    expect(targetOf(null)).toBeNull();
  });
});

describe('Help (7.10)', () => {
  it('opens one question at a time, and simulates the message', async () => {
    await open('7.10 Help', '/profile/help');
    expect(screen.getByTestId('help-answer-0')).toBeOnTheScreen();
    await press('help-question-2');
    expect(screen.queryByTestId('help-answer-0')).toBeNull();
    expect(screen.getByTestId('help-answer-2')).toBeOnTheScreen();
    expect(screen.getByText('Every day, 12 to 8 pm. We reply within a day.')).toBeOnTheScreen();
    await press('help-message');
    expect(screen.getByText(/^Simulated: /)).toBeOnTheScreen();
  });

  it('hides the button in production, and works signed out', async () => {
    mockEnv = 'prod';
    await renderRouter({ 'profile/help': Help }, { initialUrl: '/profile/help' });
    await settle();
    expect(screen.queryByTestId('help-message')).toBeNull();
    expect(screen.getByText(/12 to 8 pm/)).toBeOnTheScreen();
  });
});

describe('Ask for notifications (18.3)', () => {
  it('shows a push for an event as it is sent to somebody who goes: who, where and when', async () => {
    await openBoard('7.3 Settings');
    await renderRouter(app, { initialUrl: '/ask-notifications' });
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText('Margin Notes at Juniper, 9\u00a0pm', hidden)).toBeTruthy();
    expect(screen.getByText('You have a place at October read.', hidden)).toBeTruthy();
  });

  it('keeps both buttons below the part that scrolls, so a small phone never cuts them', async () => {
    await openBoard('7.3 Settings');
    await renderRouter(app, { initialUrl: '/ask-notifications' });
    await settle();
    const scrolls = (from: ReturnType<typeof screen.getByTestId>) => {
      for (let node = from.parent; node; node = node.parent) {
        if (node.type === 'RCTScrollView') return true;
      }
      return false;
    };
    expect(scrolls(screen.getByText('No adverts, ever.'))).toBe(true);
    expect(scrolls(screen.getByTestId('ask-turn-on'))).toBe(false);
    expect(scrolls(screen.getByTestId('ask-not-now'))).toBe(false);
  });

  it('is due after the first punch, counts as asked, and turns them on', async () => {
    await openBoard('7.3 Settings');
    expect(await dataSource().account.askDue()).toBe(false);
    await playAsCustomer(HIRA.id);
    expect(await dataSource().account.askDue()).toBe(true);
    await renderRouter(app, { initialUrl: '/ask-notifications' });
    await settle();
    // Shown once: not due again until a card fills.
    expect(await dataSource().account.askDue()).toBe(false);
    await press('ask-turn-on');
    expect((await dataSource().account.settings())?.phoneAllows).toBe(true);
  });

  it('is due after a first Going, and not once more for the same one after cancelling it', async () => {
    await openBoard('7.3 Settings');
    const world = currentWorld()!;
    const [event] = world.communities.events;
    const going = (status: 'going' | 'cancelled', again = false) =>
      askDue(
        {
          ...world,
          loyalty: { ...world.loyalty, visits: [] },
          person: { ...world.person, people: {} },
          communities: {
            ...world.communities,
            rsvps: [
              {
                eventId: event!.id,
                userId: 'new-one',
                status,
                joinedAt: event!.startsAt,
                queuedAt: null,
                changedAt: event!.startsAt,
                again,
              },
            ],
          },
        },
        'new-one',
      );
    expect([going('going'), going('cancelled'), going('going', true)]).toEqual([
      true,
      false,
      false,
    ]);
  });
});

describe('360px wide with the largest text', () => {
  it.each([
    ['7.3 Settings', '/profile', 'Delete my data and account'],
    ['7.5 Delete account, what goes', '/profile/delete', 'Keep my account'],
    ['7.6 Delete account, make sure it is you', '/profile/delete/confirm', 'Keep my account'],
    ['7.3 Settings, add another sign-in', '/profile/sign-ins', 'Add another sign-in'],
    ['7.7 Delete account, done', '/profile/delete/done', 'Close'],
    ['7.8 Notifications', '/notifications', 'Mark all as read'],
    ['7.10 Help', '/profile/help', 'Message the Commotion team'],
    ['18.3 Ask for notifications', '/ask-notifications', 'Not now'],
  ])('%s never cuts its words', async (board, url, last) => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    textScale = 2;
    await open(board, url);
    expect(screen.getByText(last).props.numberOfLines).toBeUndefined();
  });
});
