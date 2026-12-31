// The ways in, end to end on the simulated world, whose two buttons need no account. From the map
// (6.9): Google, and back to what was tapped. From a community's link (6.8): Apple, a member at once,
// the name (6.10), then the community (12.5). The check of a new person is not opened from here.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { redirectSystemPath } from '../src/app/+native-intent';
import SignInScreen from '../src/app/sign-in/index';
import SignInInviteScreen from '../src/app/sign-in/invite';
import SignInNameScreen from '../src/app/sign-in/name';
import { communitiesData } from '../src/data';
import { MARGIN_NOTES } from '../src/data/invented';
import {
  currentWorld,
  loadWorld,
  resetWorld,
  sessionAccount,
  setConnection,
  simSignOut,
} from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/sign-in',
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: unknown }) => (
      <Text testID="redirect">{JSON.stringify(href)}</Text>
    ),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

beforeEach(async () => {
  jest.clearAllMocks();
  secureStoreReset();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  mockParams = {};
  await resetWorld();
  await simSignOut();
});

const withAuth = (element: React.ReactElement) => render(<AuthProvider>{element}</AuthProvider>);
const pick = async (provider: 'google' | 'apple') => {
  await fireEvent.press(await screen.findByTestId(`continue-${provider}`));
  await act(async () => {});
};
const me = () => sessionAccount(currentWorld()!)!;

describe('6.9 from the map', () => {
  it('says why, signs in with Google, and goes back to what was tapped', async () => {
    mockParams = { why: 'card', next: '/check-in?cafe=grove-coffee' };
    await withAuth(<SignInScreen />);
    expect(screen.getByText('Sign in to get your card')).toBeOnTheScreen();
    expect(screen.getByLabelText(/you are 18 or over and agree to the/)).toBeOnTheScreen();
    expect(screen.queryByTestId('phone-input')).toBeNull();
    await pick('google');
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith('/check-in?cafe=grove-coffee'),
    );
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore');
    expect(me()).toMatchObject({ name: 'Mina Farooqi', phone: null });
    // Her phone is registered: it can show a code, and only it.
    expect(
      currentWorld()!.auth.devices.filter((d) => d.userId === me().id && !d.revokedAt),
    ).toHaveLength(1);
  });

  it('takes a new person to what they tapped, and leaves the check of them to its own screens', async () => {
    mockParams = { next: '/explore' };
    await withAuth(<SignInScreen />);
    await pick('google');
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore'));
    // The verification screens offer themselves once, over the screen the person came to.
    expect(mockRouter.push).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/verify' }),
    );
  });

  it('says so without a connection, and stays', async () => {
    await loadWorld();
    await setConnection('offline');
    await withAuth(<SignInScreen />);
    await pick('google');
    expect(await screen.findByTestId('sign-in-error')).toHaveTextContent(
      'That did not work. Check your internet and try again.',
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(currentWorld()!.auth.session).toBeNull();
    await setConnection('online');
  });
});

describe('6.8 from a community invite link', () => {
  it('makes the person a member, asks the name Apple did not give, then opens the community', async () => {
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByText('Margin Notes invited you to Commotion')).toBeOnTheScreen();
    expect(screen.getByText('Sign in to join.')).toBeOnTheScreen();
    await pick('apple');
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/sign-in/name',
        params: { next: `/communities/${MARGIN_NOTES}`, first: '1' },
      }),
    );
    expect(
      currentWorld()!.communities.memberships.some(
        (m) => m.userId === me().id && m.communityId === MARGIN_NOTES && m.kind === 'member',
      ),
    ).toBe(true);

    await screen.unmount();
    mockParams = { next: `/communities/${MARGIN_NOTES}`, first: '1' };
    await withAuth(<SignInNameScreen />);
    const field = await screen.findByTestId('name-input');
    expect(screen.getByTestId('name-continue')).toBeDisabled();
    await fireEvent.changeText(field, '  Sana   Iqbal ');
    await fireEvent.press(screen.getByTestId('name-continue'));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenLastCalledWith(`/communities/${MARGIN_NOTES}`),
    );
    expect(me().name).toBe('Sana Iqbal');
  });

  it('already signed in: joins and goes straight to the community', async () => {
    await resetWorld();
    await loadWorld();
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/communities/[id]',
        params: { id: MARGIN_NOTES },
      }),
    );
  });

  it('says so when the invite does not work any more, and signs in plainly with no code', async () => {
    mockParams = { code: 'no-such-link' };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByText(/^It does not work any more/)).toBeOnTheScreen();
    expect(screen.queryByTestId('continue-google')).toBeNull();
    await screen.unmount();
    mockParams = {};
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByTestId('redirect')).toHaveTextContent('"/sign-in"');
  });

  it('keeps the invite without a connection, and opens it once there is one', async () => {
    await loadWorld();
    await setConnection('offline');
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByText(/^Could not reach Commotion/)).toBeOnTheScreen();
    expect(screen.getByTestId('invite-again')).toBeOnTheScreen();
    // Back online, the invite is read again by itself.
    await act(async () => void (await setConnection('online')));
    expect(await screen.findByText('Margin Notes invited you to Commotion')).toBeOnTheScreen();
  });

  it('opens the invite on trying again, when nothing answered', async () => {
    await loadWorld();
    const read = jest.spyOn(communitiesData(), 'invite').mockRejectedValue(new Error('no answer'));
    mockParams = { code: MARGIN_NOTES };
    await withAuth(<SignInInviteScreen />);
    expect(await screen.findByText(/^Could not reach Commotion/)).toBeOnTheScreen();
    // The server answers again, and nothing reads until the person asks.
    read.mockRestore();
    expect(screen.queryByText('Margin Notes invited you to Commotion')).toBeNull();
    await fireEvent.press(screen.getByTestId('invite-again'));
    expect(await screen.findByText('Margin Notes invited you to Commotion')).toBeOnTheScreen();
  });
});

it('6.10 somebody with a name is not asked again', async () => {
  await resetWorld();
  mockParams = { next: '/explore' };
  await withAuth(<SignInNameScreen />);
  expect(await screen.findByTestId('redirect')).toHaveTextContent('"/explore"');
  expect(screen.queryByTestId('name-input')).toBeNull();
});

it('opens no screen for the way back from the browser, and every other link as it is', () => {
  const back = 'caffe://sign-in/return?code=x';
  expect(redirectSystemPath({ path: back, initial: false })).toBeNull();
  // Nobody is waiting for it any more: the app was closed while the browser was open.
  expect(redirectSystemPath({ path: back, initial: true })).toBe('/sign-in');
  for (const path of ['/', '/i/margin-notes', 'https://thecommotion.app/l/K7P4-8QMX-2RTN']) {
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  }
});

it('takes no more than the address from a link in the stores: a board is for test builds', () => {
  const env = jest.mocked(getAppEnv);
  const board = 'caffe://communities/submit?name=x&refused=Call this number';
  expect(redirectSystemPath({ path: board, initial: false })).toBe(board);
  env.mockReturnValue('prod');
  expect(redirectSystemPath({ path: board, initial: false })).toBe('caffe://communities/submit');
  for (const path of ['https://thecommotion.app/i/margin-notes?fbclid=1', '/i/margin-notes#x']) {
    expect(redirectSystemPath({ path, initial: true })).toMatch(/\/i\/margin-notes$/);
  }
  expect(redirectSystemPath({ path: 'caffe://sign-in/return?code=x', initial: false })).toBeNull();
});
