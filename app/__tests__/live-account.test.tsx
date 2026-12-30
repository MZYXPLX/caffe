// C8: notifications, Profile's settings, export and deleting the account on the server's functions,
// through the live source and the real screens. The stand-in answers each function with what the
// server would; its rules are tested in supabase/tests (33 and 34).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Linking, Text } from 'react-native';

import NotificationsScreen from '../src/app/notifications';
import { useAccountSettings, useHome } from '../src/data';
import { exportTextOf, NO_AREA } from '../src/data/live/account';
import { liveSource } from '../src/data/live/source';
import * as device from '../src/lib/device';

const mockMe = '11111111-1111-4111-8111-111111111111';
const CAFE = '22222222-2222-4222-8222-222222222222';

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: unknown };
const ok = (data: unknown = null): Answer => ({ data, error: null });
const no = (code: string): Answer => ({ data: null, error: { code, message: 'refused' } });

let mockSignedIn: boolean;
let answers: Record<string, (args: Row) => Answer>;
let requests: string[];
let calls: [string, Row][];
let notices: Row[];
const mockVerify = jest.fn(async (_with: Row) => ({ error: null as unknown }));
const mockSignOut = jest.fn(async (_scope: Row) => ({ error: null }));

function mockFrom(table: string) {
  requests.push(table);
  const result = ok(table === 'notifications' ? notices : []);
  const query: Row = {
    maybeSingle: async () => ok(null),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const same of ['select', 'eq', 'in', 'is', 'gt', 'gte', 'order', 'limit']) {
    query[same] = () => query;
  }
  return query;
}
async function mockRpc(name: string, args: Row = {}): Promise<Answer> {
  requests.push(name);
  calls.push([name, args]);
  return answers[name]?.(args) ?? ok();
}

jest.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => mockFrom(table),
    rpc: (name: string, args?: Record<string, unknown>) => mockRpc(name, args),
    auth: {
      getSession: async () => ({
        data: { session: mockSignedIn ? { user: { id: mockMe, phone: '923001234567' } } : null },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      verifyOtp: (args: Record<string, unknown>) => mockVerify(args),
      signOut: (scope: Record<string, unknown>) => mockSignOut(scope),
    },
  }),
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/auth', () => ({ useAuth: () => ({ status: 'signedIn', userId: mockMe }) }));
const mockOpen = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockOpen, back: jest.fn(), canGoBack: () => true }),
  usePathname: () => '/notifications',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const account = liveSource.account;
const settle = () => act(async () => {});
const phone = (granted: boolean, canAskAgain = true) =>
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ status: 'undetermined', granted, canAskAgain } as never);
const SWITCHES = { punches: true, rewards: true, challenges: false, events: true, season: false };

beforeEach(() => {
  jest.clearAllMocks();
  mockVerify.mockResolvedValue({ error: null });
  mockSignedIn = true;
  requests = [];
  calls = [];
  phone(false);
  const now = new Date().toISOString();
  notices = [
    {
      id: 12,
      kind: 'reward_ready',
      title: 'Your reward is ready at Grove Coffee',
      body: '1 free drink. Get it at the counter.',
      target: { screen: 'reward', cafeId: CAFE },
      created_at: now,
      read_at: null,
    },
    {
      id: 11,
      kind: 'community',
      title: 'An announcement from Margin Notes',
      body: 'We read chapter two.',
      target: null,
      created_at: now,
      read_at: now,
    },
  ];
  answers = {
    my_settings: () =>
      ok({ area: null, areas: ['DHA Phase 5', 'Gulberg III'], switches: SWITCHES }),
    mark_notification_read: ({ p_id }) => {
      notices = notices.map((n) => (n.id === p_id ? { ...n, read_at: n.created_at } : n));
      return ok();
    },
    mark_all_notifications_read: () => {
      notices = notices.map((n) => ({ ...n, read_at: n.created_at }));
      return ok();
    },
  };
});

describe('Notifications (7.8)', () => {
  it('lists what the server told the person, and reads one on a tap', async () => {
    await render(<NotificationsScreen />);
    await settle();
    expect(screen.getByText('Your reward is ready at Grove Coffee')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Unread/)).toHaveLength(1);
    await fireEvent.press(screen.getByText('Your reward is ready at Grove Coffee'));
    await settle();
    expect(calls).toContainEqual(['mark_notification_read', { p_id: 12 }]);
    expect(mockOpen).toHaveBeenCalledWith(expect.stringContaining(CAFE));
    expect(screen.queryAllByLabelText(/^Unread/)).toHaveLength(0);
  });

  it('marks all as read, and leaves the dots when that does not reach the server', async () => {
    await account.markAllNoticesRead();
    expect((await account.notices())!.every((n) => n.read)).toBe(true);
    answers.mark_all_notifications_read = () => no('08006');
    notices = notices.map((n) => ({ ...n, read_at: null }));
    await account.markAllNoticesRead();
    expect((await account.notices())!.some((n) => n.read)).toBe(false);
  });

  it('asks nothing when nobody is signed in', async () => {
    mockSignedIn = false;
    expect(await account.notices()).toBeNull();
    expect(await account.settings()).toBeNull();
    expect(await account.askDue()).toBe(false);
    expect(await account.losses()).toBeNull();
    expect(await account.exportData()).toBeNull();
    expect(await account.deleteAccount('123456')).toEqual({ ok: false, reason: 'unavailable' });
    expect(requests).toEqual([]);
  });
});

describe('Settings (7.3)', () => {
  it('reads them with the phone’s own answer, and has no photo to change', async () => {
    phone(true);
    expect(await account.settings()).toEqual({
      photo: null,
      canChangePhoto: false,
      area: NO_AREA,
      areas: ['DHA Phase 5', 'Gulberg III'],
      switches: SWITCHES,
      phoneAllows: true,
    });
  });

  it('saves a switch and the neighbourhood, and Home does not load again for them', async () => {
    function Both() {
      useHome();
      const { loaded } = useAccountSettings();
      return <Text testID="area">{loaded.status === 'ready' ? loaded.data?.area : ''}</Text>;
    }
    await render(<Both />);
    await settle();
    answers.my_settings = () => ok({ area: 'Gulberg III', areas: [], switches: SWITCHES });
    requests = [];
    await act(() => account.setArea('Gulberg III'));
    await settle();
    expect(screen.getByTestId('area').props.children).toBe('Gulberg III');
    await act(() => account.setSwitch('season', true));
    await settle();
    expect(requests).toEqual(['set_home_area', 'my_settings', 'set_notice_switch', 'my_settings']);
    expect(calls).toContainEqual(['set_notice_switch', { p_switch: 'season', p_on: true }]);
  });

  it('turns notifications on with the phone’s question, or in its settings after a refusal', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await account.turnOnNotifications();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(settings).not.toHaveBeenCalled();
    phone(false, false);
    await account.turnOnNotifications();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(settings).toHaveBeenCalledTimes(1);
  });
});

describe('Ask for notifications (18.3)', () => {
  it('is due when the server says so and the phone does not allow them yet', async () => {
    answers.notice_ask_due = () => ok(true);
    expect(await account.askDue()).toBe(true);
    await account.markAsked();
    expect(requests).toEqual(['notice_ask_due', 'mark_notice_asked']);
    phone(true);
    expect(await account.askDue()).toBe(false);
    expect(requests).toHaveLength(2);
  });
});

describe('Delete account (7.5 to 7.7)', () => {
  const forget = jest.spyOn(device, 'clearStoredDevice');

  it('reads what goes', async () => {
    const losses = {
      cards: 2,
      punches: 7,
      rewards: { count: 1, cafe: 'Grove Coffee' },
      xp: 340,
      ranked: true,
      communities: 1,
      reviews: 0,
      events: 1,
    };
    const blocked = { kind: 'cafe', name: 'Grove Coffee' };
    answers.account_losses = () => ok({ ...losses, blocked_by: blocked });
    expect(await account.losses()).toEqual({ ...losses, blockedBy: blocked });
  });

  it('checks the code on the person’s own number, deletes, and signs this phone out', async () => {
    expect(await account.deleteAccount('123456')).toEqual({ ok: true });
    expect(mockVerify).toHaveBeenCalledWith({
      phone: '+923001234567',
      token: '123456',
      type: 'sms',
    });
    expect(requests).toEqual(['delete_my_account']);
    expect(forget).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it.each([
    [{ status: 403, code: 'otp_expired' }, 'wrong'],
    [{ status: 429, code: 'over_request_rate_limit' }, 'tooMany'],
  ])('deletes nothing when the code is refused: %o', async (error, reason) => {
    mockVerify.mockResolvedValue({ error });
    expect(await account.deleteAccount('000000')).toEqual({ ok: false, reason });
    expect(requests).toEqual([]);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('deletes nothing with no internet', async () => {
    mockVerify.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', status: 0 } });
    await expect(account.deleteAccount('000000')).rejects.toMatchObject({ status: 0 });
    expect(requests).toEqual([]);
  });

  it('stays signed in when someone has to take over first', async () => {
    answers.delete_my_account = () => no('CF051');
    expect(await account.deleteAccount('222222')).toEqual({ ok: false, reason: 'blocked' });
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('tries again with the same code after a lost answer', async () => {
    answers.delete_my_account = () => no('');
    await expect(account.deleteAccount('333333')).rejects.toBeTruthy();
    // It had worked: the account is not there any more.
    answers.delete_my_account = () => no('42501');
    expect(await account.deleteAccount('333333')).toEqual({ ok: true });
    expect(mockVerify).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

it('exports the person’s data as text, with only the parts they have', () => {
  const at = '2026-12-01T09:00:00Z';
  const text = exportTextOf({
    name: 'Ayesha',
    phone: '+923001234567',
    joined_at: at,
    show_name: false,
    hidden_from_boards: true,
    home_area: null,
    cards: [{ brand: 'Grove Coffee', punches: 3, since: at }],
    visits: [{ at, cafe: 'Grove Coffee', drinks: 2, undone: false }],
    rewards: [],
    seasons: [{ season: '2026-11', city: 'Lahore', xp: 340, rank: 46 }],
    challenges: [],
    reviews: [{ at, cafe: 'Grove Coffee', stars: 5, tags: ['Quiet'], text: 'Good coffee.' }],
    communities: [],
    events: [{ title: 'October read', starts_at: at, answer: 'going', attended: true }],
    notifications: [],
  });
  expect(text).toContain('Mobile number: +923001234567');
  expect(text).toContain('Grove Coffee: 3, since 1 Dec 2026');
  expect(text).toContain('1 Dec 2026, Grove Coffee, drinks: 2');
  expect(text).toContain('2026-11, Lahore: 340, finished #46');
  expect(text).toContain('1 Dec 2026, Grove Coffee, stars: 5, Quiet, Good coffee.');
  expect(text).toContain('1 Dec 2026, October read: attended');
  expect(text).not.toContain('Rewards');
});

it('reads what is on now again when a push about a hangout comes, and for no other push', () => {
  const read = { hangouts: jest.fn(), checkIn: jest.fn(), notices: jest.fn(), home: jest.fn() };
  const stops = [
    liveSource.watch(['account', 'hangouts'], read.hangouts),
    liveSource.watch(['account', 'checkIn'], read.checkIn),
    liveSource.watch(['account', 'notices'], read.notices),
    liveSource.watch(['account', 'cards'], read.home),
  ];
  const times = () => Object.values(read).map((one) => one.mock.calls.length);
  account.noticeArrived({ screen: 'card', cafeId: CAFE });
  account.noticeArrived();
  expect(times()).toEqual([0, 0, 2, 0]);
  account.noticeArrived({ screen: 'hangout', hangoutId: CAFE });
  account.noticeArrived({ screen: 'hangoutRequests', hangoutId: CAFE });
  expect(times()).toEqual([2, 2, 4, 0]);
  // "The hangout has ended", which opens its chat; and a new message.
  account.noticeArrived({ screen: 'chat', chatId: CAFE, hangoutId: CAFE });
  account.noticeArrived({ screen: 'chat', chatId: CAFE });
  expect(times()).toEqual([3, 3, 6, 0]);
  stops.forEach((stop) => stop());
});
