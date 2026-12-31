// The web links that open the app, opened while signed out: each is kept through signing in and
// carried on afterwards, and one that has run out by then says so. Later kinds (/go/)
// have screens of their own jobs; a plain one stands in here. So does one for the check of a new person
// (/verify), which offers itself and is never opened by sign-in.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack, useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import NotFoundScreen from '../src/app/+not-found';
import FriendLink from '../src/app/f/[code]';
import InviteLink from '../src/app/i/[code]';
import RoleLink from '../src/app/l/[code]';
import SignIn from '../src/app/sign-in/index';
import SignInInvite from '../src/app/sign-in/invite';
import SignInName from '../src/app/sign-in/name';
import { SignInGate } from '../src/components/SignInGate';
import { communitiesData } from '../src/data';
import { MAHAM_PAGE, MARGIN_NOTES } from '../src/data/invented';
import { currentWorld, playSignedOut, resetWorld } from '../src/data/sim';
import { worldNow } from '../src/data/sim/counter';
import { areFriends } from '../src/data/sim/rules/friends';
import { SIM_LINKS } from '../src/data/sim/roleLinks';
import { updateWorld } from '../src/data/sim/store';
import { AuthProvider } from '../src/lib/auth';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

/** A link screen that needs an account. */
function StandIn() {
  const path = usePathname();
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <SignInGate next={path} outline={null}>
      <Text>{`Opened ${code}`}</Text>
    </SignInGate>
  );
}
function Verify() {
  return (
    <View>
      <Text>Verify it is you</Text>
    </View>
  );
}

/** Every path the root layout sees, as the offer of the check and the season result do. */
const seen: string[] = [];
function Paths() {
  const path = usePathname();
  useEffect(() => {
    seen.push(path);
  }, [path]);
  return null;
}

const app = {
  '+not-found': NotFoundScreen,
  _layout: () => (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
      <Paths />
    </AuthProvider>
  ),
  explore: () => <Text>Explore screen</Text>,
  communities: () => <Text>All communities</Text>,
  'communities/[id]': () => <Text>Community screen</Text>,
  'f/[code]': FriendLink,
  'go/event/[code]': StandIn,
  'i/[code]': InviteLink,
  'l/[code]': RoleLink,
  'sign-in/index': SignIn,
  'sign-in/invite': SignInInvite,
  'sign-in/name': SignInName,
};
const settle = () => act(async () => {});
const press = async (testID: string) => {
  await fireEvent.press(await screen.findByTestId(testID));
  await settle();
};
const open = (path: string, routes: Record<string, unknown> = app) =>
  renderRouter(routes as typeof app, { initialUrl: path });

/** Maham's code, on her phone now. */
const FRIEND_CODE = 'ab'.repeat(16);

beforeEach(async () => {
  await resetWorld();
  await playSignedOut();
  updateWorld((world) => {
    const expiresAt = new Date(worldNow(world) + 5 * 60_000).toISOString();
    const codes = [{ code: FRIEND_CODE, userId: MAHAM_PAGE, expiresAt }];
    return { friends: { ...world.friends, codes } };
  });
});

describe.each([
  ['a friend\u2019s code', `/f/${FRIEND_CODE}`, 'Add Maham as a friend?'],
  ['a later kind of link', '/go/event/EVNT2345', 'Opened EVNT2345'],
  ['a team link', `/l/${SIM_LINKS.organiser}`, 'Become a co-host of Margin Notes'],
])('%s', (_, path, words) => {
  /** Signed out, a link either shows a gate with a button or goes to sign-in by itself. */
  const toSignIn = async (view: Awaited<ReturnType<typeof open>>) => {
    await settle();
    if (view.getPathname() !== '/sign-in') {
      await fireEvent.press(await screen.findByRole('button', { name: 'Sign in' }));
    }
    await waitFor(() => expect(view.getPathname()).toBe('/sign-in'));
    expect(screen.getByText('Sign in to open your link')).toBeOnTheScreen();
  };

  it('is carried on after signing in and giving a name', async () => {
    const view = await open(path);
    await toSignIn(view);
    seen.length = 0;
    await press('continue-apple');
    await waitFor(() => expect(view.getPathname()).toBe('/sign-in/name'));
    await fireEvent.changeText(await screen.findByTestId('name-input'), 'Sana Iqbal');
    await press('name-continue');
    await waitFor(() => expect(view.getPathname()).toBe(path));
    expect(await screen.findByText(words)).toBeOnTheScreen();
    // Explore lies under both screens and is never the one in front: what opens by itself over it
    // would come between the person and their link.
    expect(seen).toEqual(['/sign-in/name', path]);
  });

  it('is carried on for a new person too, where this version has the check of new people', async () => {
    const view = await open(path, { ...app, verify: Verify });
    await toSignIn(view);
    await press('continue-google');
    await waitFor(() => expect(view.getPathname()).toBe(path));
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(screen.queryByText('Verify it is you')).toBeNull();
  });
});

it('an old link to a one-time card opens Explore, with no error', async () => {
  const view = await open('/c/CARD2345');
  await waitFor(() => expect(view.getPathname()).toBe('/explore'));
  expect(await screen.findByText('Explore screen')).toBeOnTheScreen();
});

it('a new person comes to Explore only after giving a name', async () => {
  const view = await open('/sign-in');
  await settle();
  seen.length = 0;
  await press('continue-apple');
  await waitFor(() => expect(view.getPathname()).toBe('/sign-in/name'));
  await fireEvent.changeText(await screen.findByTestId('name-input'), 'Sana Iqbal');
  await press('name-continue');
  await waitFor(() => expect(view.getPathname()).toBe('/explore'));
  expect(seen).toEqual(['/sign-in/name', '/explore']);
});

describe('a community\u2019s invite', () => {
  const path = `/i/${MARGIN_NOTES}`;

  it('joins and opens the community after signing in', async () => {
    const view = await open(path);
    expect(await screen.findByText('Margin Notes invited you to Commotion')).toBeOnTheScreen();
    await press('continue-google');
    await waitFor(() => expect(view.getPathname()).toBe(`/communities/${MARGIN_NOTES}`));
  });

  it('that has run out by then says so, and nothing is joined', async () => {
    const view = await open(path);
    await screen.findByText('Margin Notes invited you to Commotion');
    const data = communitiesData();
    jest.spyOn(data, 'joinFromInvite').mockResolvedValueOnce({ ok: false, reason: 'not_found' });
    jest.spyOn(data, 'invite').mockResolvedValue(null);
    const before = currentWorld()!.communities.memberships.length;
    await press('continue-google');
    expect(await screen.findByText(/^It does not work any more/)).toBeOnTheScreen();
    expect(currentWorld()!.communities.memberships).toHaveLength(before);
    await press('invite-communities');
    expect(view.getPathname()).toBe('/communities' satisfies Href);
    jest.restoreAllMocks();
  });
});

it('a friend\u2019s link asks after signing in: nobody is added before the button', async () => {
  const view = await open(`/f/${FRIEND_CODE}`);
  await waitFor(() => expect(view.getPathname()).toBe('/sign-in'));
  await press('continue-google');
  await screen.findByText('Add Maham as a friend?');
  const friends = () => {
    const world = currentWorld()!;
    return areFriends(world, world.auth.session!.userId, MAHAM_PAGE);
  };
  expect(friends()).toBe(false);
  await press('friend-ask-add');
  expect(await screen.findByLabelText('Maham is your friend now')).toBeOnTheScreen();
  expect(friends()).toBe(true);
});

it('a friend\u2019s code that has run out by then says so, and adds nobody', async () => {
  updateWorld((world) => ({ friends: { ...world.friends, codes: [] } }));
  const view = await open(`/f/${FRIEND_CODE}`);
  await waitFor(() => expect(view.getPathname()).toBe('/sign-in'));
  await press('continue-google');
  expect(await screen.findByText('This code cannot be used')).toBeOnTheScreen();
  const world = currentWorld()!;
  expect(areFriends(world, world.auth.session!.userId, MAHAM_PAGE)).toBe(false);
});

it('a team link that has run out by then says so', async () => {
  const view = await open(`/l/${SIM_LINKS.expired}`);
  await waitFor(() => expect(view.getPathname()).toBe('/sign-in'));
  await press('continue-google');
  expect(await screen.findByText(/^This link has run out/)).toBeOnTheScreen();
});
