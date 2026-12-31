// Pushes once they work: the phone's token, a push that arrives, a push that is tapped, signing out,
// and a phone that refuses. The phone, Expo and the server are stand-ins; the sender's rules are
// tested in supabase/functions/send-pushes and supabase/tests (90 to 92).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { noticeHref, noticeLook } from '../src/components/account/notices';
import { KNOWN_WITHIN_MS } from '../src/components/account/openNotice';
import { PUSH_BANNER_MS, Pushes } from '../src/components/Pushes';
import type { NoticeKind, NoticeTarget } from '../src/data';
import * as device from '../src/lib/device';
import { showsHangout } from '../src/lib/hangoutOnScreen';
import { pushesTurnedOnBy, stopPushes, syncPush } from '../src/lib/push';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const ME = '11111111-1111-4111-8111-111111111111';
const PHONE = '33333333-3333-4333-8333-333333333333';
const TOKEN = 'ExponentPushToken[test]';

const mockNavigate = jest.fn();
const mockAccount = { markNoticeRead: jest.fn(async () => {}), noticeArrived: jest.fn() };
let mockAuth: { client: unknown; status: string; userId: string | null };
let mockCounter: string;

jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
jest.mock('../src/lib/auth', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => mockCounter }));
const mockHangouts = { requests: jest.fn() };
jest.mock('../src/data', () => ({
  accountData: () => mockAccount,
  hangoutsData: () => mockHangouts,
}));
jest.mock('expo-router', () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { useRouter: () => router };
});

const rpc = jest.fn();
const client = {
  rpc,
  auth: { getSession: async () => ({ data: { session: { user: { id: ME } } } }) },
} as unknown as TypedSupabaseClient;
const kept = jest.spyOn(device, 'getStoredDevice');
const register = jest.spyOn(device, 'ensureDeviceRegistered');
const phone = jest.mocked(Notifications);
const allows = (granted: boolean) =>
  phone.getPermissionsAsync.mockResolvedValue({ granted, canAskAgain: !granted } as never);
const tokens = () => rpc.mock.calls.filter(([name]) => name === 'set_push_token').map(([, a]) => a);

/** As in the app, where the router puts the safe area around everything. */
const app = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { top: 24, left: 0, right: 0, bottom: 0 },
    }}
  >
    <Pushes />
  </SafeAreaProvider>
);
const arrived = (data: unknown, id = 'push-1') =>
  ({
    request: {
      identifier: id,
      content: { title: 'You have a place', body: 'You are going.', data },
    },
  }) as unknown as Notifications.Notification;
const event = { id: '7', kind: 'event', target: { screen: 'event', eventId: 'e1' } };
const tapped = (data: unknown, id?: string) =>
  phone.useLastNotificationResponse.mockReturnValue({ notification: arrived(data, id) } as never);
const arrive = (data: unknown) =>
  act(async () => phone.addNotificationReceivedListener.mock.calls.at(-1)![0](arrived(data)));

beforeEach(async () => {
  mockAuth = { client, status: 'signedIn', userId: ME };
  mockCounter = 'off';
  await stopPushes();
  jest.clearAllMocks();
  rpc.mockImplementation(async (name: string) => ({
    data: name === 'my_badge_count' ? 3 : null,
    error: null,
  }));
  kept.mockResolvedValue({ id: PHONE, userId: ME });
  register.mockResolvedValue(PHONE);
  phone.useLastNotificationResponse.mockReturnValue(null);
  allows(true);
});

describe('the token', () => {
  it('goes to the server once a launch', async () => {
    await syncPush(client);
    await syncPush(client);
    expect(tokens()).toEqual([{ p_device_id: PHONE, p_token: TOKEN }]);
  });

  it('is not asked for while the phone refuses, and nothing fails', async () => {
    allows(false);
    await syncPush(client);
    expect(phone.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(tokens()).toEqual([]);
    allows(true);
    await syncPush(client);
    expect(tokens()).toHaveLength(1);
  });

  it('is tried again after a failure', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    phone.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('offline'));
    await syncPush(client);
    rpc.mockResolvedValueOnce({ data: null, error: { code: '08006', message: 'no' } });
    await syncPush(client);
    await syncPush(client);
    expect(tokens()).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('is renewed when the phone changes it, without asking the phone for another', async () => {
    await syncPush(client);
    phone.getExpoPushTokenAsync.mockResolvedValueOnce({ type: 'expo', data: 'new' } as never);
    const native = { type: 'ios', data: 'abc' } as const;
    await syncPush(client, native);
    expect(phone.getExpoPushTokenAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ devicePushToken: native }),
    );
    expect(tokens().at(-1)).toEqual({ p_device_id: PHONE, p_token: 'new' });
  });

  it('is not given by a phone the account has left', async () => {
    kept.mockResolvedValue({ id: PHONE, userId: ME, moved: true });
    await syncPush(client);
    expect(tokens()).toEqual([]);
  });

  it('registers an owner’s phone only when they turned notifications on by hand', async () => {
    kept.mockResolvedValue(null);
    await syncPush(client);
    expect(register).not.toHaveBeenCalled();
    pushesTurnedOnBy(ME);
    register.mockImplementationOnce(async () => {
      kept.mockResolvedValue({ id: PHONE, userId: ME });
      return PHONE;
    });
    await syncPush(client);
    expect(tokens()).toHaveLength(1);
  });

  it('goes with the session, and the next person’s is given anew', async () => {
    await syncPush(client);
    void stopPushes();
    await syncPush(client);
    expect(phone.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(phone.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(phone.setBadgeCountAsync).toHaveBeenLastCalledWith(0);
    expect(tokens()).toHaveLength(2);
  });

  it('comes with Android’s groups: those the server knows, without the leaderboard’s', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    await syncPush(client);
    expect(phone.setNotificationChannelAsync.mock.calls.map(([id]) => id).sort()).toEqual([
      'cards',
      'events',
      'messages',
      'work',
    ]);
    os.restore();
  });
});

describe('a push while the app is open', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is a banner that opens its screen and is read', async () => {
    await render(app());
    const handler = phone.setNotificationHandler.mock.calls.at(-1)![0]!;
    expect(await handler.handleNotification(arrived(event))).toMatchObject({
      shouldShowBanner: false,
      shouldSetBadge: true,
    });
    await arrive(event);
    expect(mockAccount.noticeArrived).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText('You have a place. You are going.'));
    expect(mockNavigate).toHaveBeenCalledWith('/communities/event/e1');
    expect(mockAccount.markNoticeRead).toHaveBeenCalledWith('7');
    expect(screen.queryByTestId('push-banner')).toBeNull();
  });

  it('goes by itself, and opens nothing', async () => {
    await render(app());
    await arrive(event);
    await act(async () => jest.advanceTimersByTime(PUSH_BANNER_MS));
    expect(screen.queryByTestId('push-banner')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe('a tap on the phone’s notification', () => {
  it('that starts the app waits until it is known who is signed in, and opens once', async () => {
    tapped(event);
    mockAuth = { client, status: 'loading', userId: null };
    const view = await render(app());
    expect(mockNavigate).not.toHaveBeenCalled();
    mockAuth = { client, status: 'signedIn', userId: ME };
    await view.rerender(app());
    await view.rerender(app());
    expect(mockNavigate.mock.calls).toEqual([['/communities/event/e1']]);
    expect(phone.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  });

  it('opens the list when it is about nothing this app has a screen for', async () => {
    tapped({ id: null, kind: 'later', target: { screen: 'later' } });
    await render(app());
    expect(mockNavigate).toHaveBeenCalledWith('/notifications');
    expect(mockAccount.markNoticeRead).not.toHaveBeenCalled();
  });

  it.each<[string, unknown, string]>([
    ['its screen', event, '/communities/event/e1'],
    [
      'the page of a hangout where somebody asks to join, which leads on',
      { id: '8', kind: 'hangout', target: { screen: 'hangoutRequests', hangoutId: 'h1' } },
      '/hangouts/h1',
    ],
    [
      'a friend’s hangout as one that is on',
      { id: '8', kind: 'friend_hangout', target: { screen: 'hangout', hangoutId: 'h1' } },
      '/hangouts/h1?now=1',
    ],
    ['the list for one about nothing', { id: null, kind: 'team', target: null }, '/notifications'],
  ])('asks somebody who is signed out to sign in, then opens %s', async (_, data, path) => {
    tapped(data);
    mockAuth = { client, status: 'loading', userId: null };
    const view = await render(app());
    expect(mockNavigate).not.toHaveBeenCalled();
    mockAuth = { client, status: 'signedOut', userId: null };
    await view.rerender(app());
    await view.rerender(app());
    expect(mockNavigate.mock.calls).toEqual([[`/sign-in?next=${encodeURIComponent(path)}`]]);
    expect(mockAccount.markNoticeRead).not.toHaveBeenCalled();
    expect(phone.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  });

  it('opens nothing on a café’s counter phone', async () => {
    tapped(event);
    mockAuth = { client, status: 'signedIn', userId: ME };
    mockCounter = 'on';
    await render(app());
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(phone.clearLastNotificationResponse).toHaveBeenCalled();
    expect(phone.addNotificationReceivedListener).not.toHaveBeenCalled();
  });
});

describe('the app', () => {
  it('keeps the token and the number on the icon when it comes to the front', async () => {
    const listen = jest.mocked(AppState.addEventListener);
    allows(false);
    await render(app());
    await act(async () => {});
    expect(phone.setBadgeCountAsync).toHaveBeenLastCalledWith(3);
    expect(tokens()).toEqual([]);
    allows(true);
    await act(async () => listen.mock.calls.at(-1)![1]('active'));
    expect(tokens()).toHaveLength(1);
  });

  it('leaves nothing on the phone however the session ends', async () => {
    const view = await render(app());
    expect(phone.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    mockAuth = { client, status: 'signedOut', userId: null };
    await view.rerender(app());
    await act(async () => {});
    expect(phone.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
  });
});

describe('a push about a hangout', () => {
  const about = (kind: NoticeKind, target: NoticeTarget) => ({ id: '9', kind, target });
  const asks = about('hangout', { screen: 'hangoutRequests', hangoutId: 'h1' });

  it.each<[NoticeKind, NoticeTarget, string]>([
    // Its page says so when it is over by then.
    ['friend_hangout', { screen: 'hangout', hangoutId: 'h1' }, '/hangouts/h1?now=1'],
    ['hangout_soon', { screen: 'hangout', hangoutId: 'h1' }, '/hangouts/h1'],
    ['hangout', { screen: 'hangout', hangoutId: 'h1' }, '/hangouts/h1'],
    ['hangout_message', { screen: 'chat', chatId: 'c1' }, '/chats/c1'],
  ])('%s opens its screen, from the banner and from a start', async (kind, target, path) => {
    expect(noticeLook(kind)).not.toBe(noticeLook('team'));
    const view = await render(app());
    await arrive(about(kind, target));
    await fireEvent.press(screen.getByTestId('push-banner'));
    expect(mockNavigate).toHaveBeenLastCalledWith(path);
    await view.unmount();
    mockNavigate.mockClear();
    tapped(about(kind, target), `start-${kind}`);
    await render(app());
    await act(async () => {});
    expect(mockNavigate.mock.calls).toEqual([[path]]);
  });

  it('opens your own that is on when somebody asks, and the requests of a planned one', async () => {
    mockHangouts.requests.mockResolvedValue({ now: true, status: 'on' });
    tapped(asks, 'asks-1');
    const view = await render(app());
    await act(async () => {});
    expect(mockNavigate.mock.calls).toEqual([['/hangouts/now?id=h1']]);
    mockHangouts.requests.mockResolvedValue({ now: false, status: 'coming' });
    await arrive(asks);
    await fireEvent.press(screen.getByTestId('push-banner'));
    await act(async () => {});
    expect(mockNavigate).toHaveBeenLastCalledWith('/hangouts/h1/requests');
    await view.unmount();
  });

  it('is no banner over the hangout they ask to join, where the question comes up', async () => {
    await render(app());
    await arrive(asks);
    expect(screen.getByTestId('push-banner')).toBeOnTheScreen();
    // They go there another way.
    await act(async () => showsHangout('h1'));
    expect(screen.queryByTestId('push-banner')).toBeNull();
    mockAccount.noticeArrived.mockClear();
    await arrive(asks);
    expect(screen.queryByTestId('push-banner')).toBeNull();
    expect(mockAccount.noticeArrived).toHaveBeenCalledWith(asks.target);
    // Another one of theirs, a planned one.
    await arrive(about('hangout', { screen: 'hangoutRequests', hangoutId: 'h2' }));
    expect(screen.getByTestId('push-banner')).toBeOnTheScreen();
    await act(async () => showsHangout(null));
  });

  it('opens its page when that is not known in time, which leads on by itself', async () => {
    jest.useFakeTimers();
    mockHangouts.requests.mockReturnValue(new Promise(() => {}));
    await render(app());
    await arrive(asks);
    await fireEvent.press(screen.getByTestId('push-banner'));
    expect(mockNavigate).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(KNOWN_WITHIN_MS));
    expect(mockNavigate.mock.calls).toEqual([['/hangouts/h1']]);
    jest.useRealTimers();
  });
});

it('a walk-in opens the hosts’ page of the event, and a café’s answer their events', async () => {
  const walkIn: NoticeTarget = { screen: 'organiserEvent', communityId: 'c1', eventId: 'e1' };
  await render(app());
  await arrive({ id: '10', kind: 'walk_in', target: walkIn });
  await fireEvent.press(screen.getByTestId('push-banner'));
  expect(mockNavigate).toHaveBeenLastCalledWith('/organiser/c1/event/e1');
  expect(noticeHref({ screen: 'organiser', communityId: 'c1' })).toBe('/organiser/c1');
});

it('a kind or a screen from a newer server has a bell and opens nothing', () => {
  expect(noticeLook('later' as NoticeKind)).toBe(noticeLook('team'));
  expect(noticeLook('hangout')).not.toBe(noticeLook('team'));
  expect(noticeHref({ screen: 'later' } as unknown as NoticeTarget)).toBeNull();
});
