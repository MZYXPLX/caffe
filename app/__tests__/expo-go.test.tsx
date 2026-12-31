// The test build inside Expo Go, on an iPhone without a build of ours (lib/expoGo): what is not in
// there says so in one plain line and is never asked for. In every other build none of it shows.
import { act, screen } from '@testing-library/react-native';
import * as Apple from 'expo-apple-authentication';
import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as WebBrowser from 'expo-web-browser';

import Profile from '../src/app/profile';
import VerifyScreen from '../src/app/verify';
import { currentWorld } from '../src/data/sim';
import { AuthProvider } from '../src/lib/auth';
import { inExpoGo, NO_PUSHES_IN_EXPO_GO, NO_VIDEO_IN_EXPO_GO } from '../src/lib/expoGo';
import { EXPO_GO_RETURN_LINK, linkProvider, signInWithProvider } from '../src/lib/providerSignIn';
import { reasonOf } from '../src/lib/signInProblem';
import { cameraAllowed } from '../src/lib/verify/cameraAllowed';
import { fakeSession, fakeSupabase } from '../testing/fakeSupabase';
import { openBoard } from '../testing/world';

/** Loading it is what stops Expo Go. */
const mockGoogle = { loaded: false };
jest.mock('react-native-nitro-google-signin', () => {
  mockGoogle.loaded = true;
  return {
    GoogleOneTapSignIn: { configure: jest.fn(), presentExplicitSignIn: jest.fn() },
    statusCodes: {},
  };
});
jest.mock('../src/lib/expoGo', () => ({
  ...jest.requireActual('../src/lib/expoGo'),
  inExpoGo: jest.fn(() => true),
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'staging' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/counterMode', () => ({ useCounterMode: () => 'off' }));
jest.mock('../src/lib/verify/cameraAllowed', () => ({ cameraAllowed: jest.fn(async () => false) }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const expoGo = jest.mocked(inExpoGo);
const browser = jest.mocked(WebBrowser.openAuthSessionAsync);

beforeEach(() => {
  jest.clearAllMocks();
  expoGo.mockReturnValue(true);
});

describe('signing in', () => {
  const reason = (work: Promise<unknown>) =>
    work.then(
      () => 'fine',
      (error) => reasonOf(error),
    );
  const options = { redirectTo: EXPO_GO_RETURN_LINK, skipBrowserRedirect: true };
  const back = () =>
    browser.mockResolvedValueOnce({ type: 'success', url: `${EXPO_GO_RETURN_LINK}?code=abc` });

  it('goes through Google\u2019s web page, and never touches the sheet that is not there', async () => {
    const session = { ...fakeSession(''), provider_refresh_token: 'google-refresh' };
    const fake = fakeSupabase({ providerSignIn: { session } });
    back();
    const given = await signInWithProvider(fake.client, 'google');
    expect(fake.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options });
    expect(browser).toHaveBeenCalledWith(expect.any(String), EXPO_GO_RETURN_LINK);
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    // Only Apple's is for ending the link with Apple.
    expect(given.apple).toBeNull();
    expect(mockGoogle.loaded).toBe(false);
  });

  it('adds Google to an account the same way', async () => {
    const fake = fakeSupabase({ session: fakeSession('') });
    back();
    await linkProvider(fake.client, 'google');
    expect(fake.auth.linkIdentity).toHaveBeenCalledWith({ provider: 'google', options });
  });

  it('says that Apple is not set up while the server refuses Expo Go\u2019s name in the token', async () => {
    jest
      .mocked(Apple.signInAsync)
      .mockResolvedValue({ identityToken: 't', fullName: null, authorizationCode: 'c' } as never);
    const refused = () => {
      const fake = fakeSupabase();
      fake.auth.signInWithIdToken.mockResolvedValueOnce({
        data: { session: null, user: null },
        error: { message: 'Unacceptable audience in id_token: [host.exp.Exponent]', status: 400 },
      } as never);
      return fake.client;
    };
    const quiet = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await reason(signInWithProvider(refused(), 'apple'))).toBe('notSetUp');
    expoGo.mockReturnValue(false);
    expect(await reason(signInWithProvider(refused(), 'apple'))).toBe('failed');
    quiet.mockRestore();
  });

  it('opens Google\u2019s own sheet in every other build', async () => {
    expoGo.mockReturnValue(false);
    const config = Constants.expoConfig as { extra?: object };
    const { extra } = config;
    config.extra = { ...extra, google: { webClientId: 'web-id', iosClientId: 'ios-id' } };
    const { GoogleOneTapSignIn } = jest.requireMock<
      typeof import('react-native-nitro-google-signin')
    >('react-native-nitro-google-signin');
    jest
      .mocked(GoogleOneTapSignIn.presentExplicitSignIn)
      .mockResolvedValue({ type: 'success', data: { idToken: 'google-token' } } as never);
    const fake = fakeSupabase({ providerSignIn: { session: fakeSession('') } });
    await signInWithProvider(fake.client, 'google');
    expect(fake.auth.signInWithIdToken).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google', token: 'google-token' }),
    );
    expect(browser).not.toHaveBeenCalled();
    config.extra = extra;
  });
});

describe('on the screens', () => {
  const app = {
    _layout: () => (
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
      </AuthProvider>
    ),
    profile: Profile,
    verify: VerifyScreen,
  };
  async function show(label: string) {
    const { pathname, params } = await openBoard(label);
    currentWorld()!.verification.scene = 'phone';
    await renderRouter(app, { initialUrl: `${pathname}?${new URLSearchParams(params)}` });
    await act(async () => jest.advanceTimersByTimeAsync(600));
  }

  it.each([true, false])(
    'has a line for the verification video, in Expo Go only (%s)',
    async (on) => {
      expoGo.mockReturnValue(on);
      await show('V5 The video, ready');
      expect(screen.queryAllByText(NO_VIDEO_IN_EXPO_GO)).toHaveLength(on ? 1 : 0);
      expect(cameraAllowed).toHaveBeenCalledTimes(on ? 0 : 1);
      expect(screen.queryByTestId('verify-record')).toBeNull();
    },
  );

  it.each([true, false])('has a line for notifications, in Expo Go only (%s)', async (on) => {
    expoGo.mockReturnValue(on);
    await show('7.3 Settings');
    expect(screen.queryAllByText(NO_PUSHES_IN_EXPO_GO)).toHaveLength(on ? 1 : 0);
  });
});
