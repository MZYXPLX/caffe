// Pushes do not reach a phone yet (D111, PUSHES_WORK in lib/firstVersion). Until they do, in the whole app
// as in the first version: no switch for them, no word that promises one, and the phone is never asked.
import { act, screen, waitFor } from '@testing-library/react-native';
import * as PhoneNotifications from 'expo-notifications';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import AskNotifications from '../src/app/ask-notifications';
import SettingsScreen from '../src/app/communities/[id]/settings';
import RequestScreen from '../src/app/communities/request';
import SubmitScreen from '../src/app/communities/submit';
import SentScreen from '../src/app/communities/submitted';
import EventScreen from '../src/app/communities/event/[id]';
import Notifications from '../src/app/notifications';
import EventsScreen from '../src/app/organiser/[communityId]';
import AnnounceScreen from '../src/app/organiser/[communityId]/announce';
import ManageScreen from '../src/app/organiser/[communityId]/event/[eventId]';
import ChangeScreen from '../src/app/organiser/[communityId]/event/[eventId]/change';
import RequestsScreen from '../src/app/organiser/[communityId]/event/[eventId]/requests';
import PostedScreen from '../src/app/organiser/[communityId]/posted';
import ProposeScreen from '../src/app/organiser/[communityId]/propose';
import Profile from '../src/app/profile';
import { dataSource } from '../src/data';
import { HIRA } from '../src/data/invented';
import { playAsCustomer } from '../src/data/sim';
import { AuthProvider } from '../src/lib/auth';
import { PUSHES_WORK, setFirstVersion } from '../src/lib/firstVersion';
import { refreshBadge, stopPushes, syncPush } from '../src/lib/push';
import type { TypedSupabaseClient } from '../src/lib/supabase';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const app = {
  _layout: () => (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  ),
  index: () => <Text>Home screen</Text>,
  profile: Profile,
  notifications: Notifications,
  'ask-notifications': AskNotifications,
  'communities/[id]/index': CommunityScreen,
  'communities/[id]/settings': SettingsScreen,
  'communities/event/[id]': EventScreen,
  'communities/submit': SubmitScreen,
  'communities/submitted': SentScreen,
  'communities/request': RequestScreen,
  'organiser/[communityId]/index': EventsScreen,
  'organiser/[communityId]/announce': AnnounceScreen,
  'organiser/[communityId]/posted': PostedScreen,
  'organiser/[communityId]/propose': ProposeScreen,
  'organiser/[communityId]/event/[eventId]/index': ManageScreen,
  'organiser/[communityId]/event/[eventId]/change': ChangeScreen,
  'organiser/[communityId]/event/[eventId]/requests': RequestsScreen,
};

/** Opens a board of the preview page at its own address, with its parameters. */
async function open(label: string) {
  const { pathname, params = {} } = await openBoard(label);
  const rest: Record<string, string> = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => {
    const value = rest[key]!;
    delete rest[key];
    return encodeURIComponent(value);
  });
  const view = await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await act(async () => {});
  return view;
}

type Node = { props?: Record<string, unknown>; children?: unknown[] | null } | string | null;

/** Every line on the screen, seen, spoken or waiting in an empty field. */
function words(): string[] {
  const found: string[] = [];
  const walk = (node: Node | Node[]) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null) return;
    if (typeof node === 'string') return void found.push(node);
    for (const prop of ['accessibilityLabel', 'accessibilityHint', 'placeholder']) {
      const said = node.props?.[prop];
      if (typeof said === 'string') found.push(said);
    }
    const children = (node.children ?? []) as Node[];
    // One text in pieces reads as one line.
    if (children.length && children.every((c) => typeof c === 'string')) {
      found.push(children.join(''));
    } else children.forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  return found;
}
/** What a community may tell a person: a switch for their notifications in the app, which are there. */
const IN_THE_APP = ['New events'];
const PROMISE =
  /\bpush(es)?\b|event alerts|alerts (on|off|stop)|hear (first|about|when)|new events/i;

afterEach(() => setFirstVersion(false));

it('is off', () => expect(PUSHES_WORK).toBe(false));

it('asks the phone for no token, and gives the server none', async () => {
  const client = {
    rpc: jest.fn(),
    auth: { getSession: jest.fn() },
  } as unknown as TypedSupabaseClient;
  jest
    .mocked(PhoneNotifications.getPermissionsAsync)
    .mockResolvedValueOnce({ granted: true } as never);
  await syncPush(client);
  await refreshBadge(client);
  await stopPushes();
  expect(client.rpc).not.toHaveBeenCalled();
  expect(PhoneNotifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  expect(PhoneNotifications.setBadgeCountAsync).not.toHaveBeenCalled();
  jest.mocked(PhoneNotifications.getPermissionsAsync).mockReset();
});

describe.each([
  ['the whole app', false],
  ['the first version', true],
])('%s', (_name, first) => {
  beforeEach(() => setFirstVersion(first));

  it.each([
    ['7.3 Profile and settings', 'profile'],
    ['7.8 Notifications', 'notifications'],
    ['12.3 Community page', 'community-page'],
    ['12.4 Community page: joined', 'community-page'],
    ['12.8 Community page: following', 'community-page'],
    ['12.9 Your settings for one community', 'community-settings'],
    ['12.10 Leave: are you sure', 'community-settings'],
    ['12.7 Event button: request sent', 'event-page'],
    ['12.17 Submit your community', 'submit-community-form'],
    ['12.18 Community sent', 'community-sent'],
    ['12.20 Your request', 'community-request'],
    ['12.21 Community not approved', 'community-declined'],
    ['13.3 Write an announcement', 'write-announcement'],
    ['13.4 Announcement posted', 'announcement-posted'],
    ['13.5 Propose an event', 'propose-event'],
    ['13.7 Manage one event', 'manage-event'],
    ['13.8 Change an event', 'change-event'],
    ['13.9 Cancel an event', 'cancel-sheet'],
    ['13.10 Approve people', ''],
    ['13.12 Approve people: nobody waiting', ''],
  ])('%s promises no push', async (label, testID) => {
    await open(label);
    if (testID) expect(screen.getByTestId(testID)).toBeOnTheScreen();
    expect(words().length).toBeGreaterThan(5);
    const promised = words().filter((line) => PROMISE.test(line));
    expect(promised.filter((line) => !IN_THE_APP.includes(line))).toEqual([]);
  });

  it('has no push switches on Profile', async () => {
    await open('7.3 Profile and settings');
    expect(screen.getByTestId('toggle-hide-boards')).toBeOnTheScreen();
    expect(screen.queryByText('Notifications')).toBeNull();
    for (const id of ['toggle-punches', 'toggle-events', 'phone-settings', 'notices-unavailable']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it('never opens the question about notifications, though it is due', async () => {
    const asked = jest.spyOn(PhoneNotifications, 'requestPermissionsAsync');
    await openBoard('7.3 Profile and settings');
    await playAsCustomer(HIRA.id);
    const view = await renderRouter(app, { initialUrl: '/ask-notifications' });
    await waitFor(() => expect(view.getPathname()).toBe('/'));
    expect(screen.queryByTestId('ask-notifications')).toBeNull();
    // It was not asked, so it is still due the day pushes work.
    expect(await dataSource().account.askDue()).toBe(true);
    expect(asked).not.toHaveBeenCalled();
  });

  it('still fills the list of notifications', async () => {
    await open('7.8 Notifications');
    expect(screen.getAllByTestId(/^notice-/).length).toBeGreaterThan(1);
  });
});
