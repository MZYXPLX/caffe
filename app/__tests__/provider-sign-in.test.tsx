// Google and Apple on the server's side of the app: the sheets, the browser on Android, what each
// refusal says, the terms and the name after it, a ban, the hidden test login and the fresh sign-in
// that deleting an account asks for (docs/contracts/sign-in.md).
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import * as Apple from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { BackHandler } from 'react-native';
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';

import SignInEmailScreen from '../src/app/sign-in/email';
import SignInScreen from '../src/app/sign-in/index';
import SignInTermsScreen from '../src/app/sign-in/terms';
import { deleteWith } from '../src/data/live/deleteAccount';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { getStoredDevice } from '../src/lib/device';
import { confirmItIsThem, forgetFresh, freshFor } from '../src/lib/freshSignIn';
import { proofProvider } from '../src/lib/signInMethods';
import {
  linkProvider,
  RETURN_LINK,
  SERVER_WAIT_MS,
  signInWithProvider,
  withServerWait,
} from '../src/lib/providerSignIn';
import { forgetReviewServer, onReviewServer, reviewConfig } from '../src/lib/reviewServer';
import { BANNED_TEXT, FAILED_TEXT, reasonOf } from '../src/lib/signInProblem';
import { asideClient } from '../src/lib/supabase';
import { reloadApp } from '../src/lib/updates';
import { fakeSession, fakeSupabase, TEST_USER_ID, type FakeOptions } from '../testing/fakeSupabase';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'staging') }));
jest.mock('../src/lib/updates', () => ({ reloadApp: jest.fn(async () => {}) }));
jest.mock('../src/lib/nativeSheets', () => ({
  ...jest.requireActual('../src/lib/nativeSheets'),
  HAS_APPLE_SHEET: true,
}));
/** Whether this phone has Apple's own sheet: iPhones do, Android does not. */
const sheets = jest.requireMock<{ HAS_APPLE_SHEET: boolean }>('../src/lib/nativeSheets');
const mockBans: (() => void)[] = [];
jest.mock('../src/lib/supabase', () => ({
  ...jest.requireActual('../src/lib/supabase'),
  asideClient: jest.fn(),
  watchBanned: (listener: () => void) => {
    mockBans.push(listener);
    return () => mockBans.splice(mockBans.indexOf(listener), 1);
  },
}));

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
const mockScreenOptions = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useRootNavigationState: () => ({ routeNames: [] }),
  usePathname: () => '/sign-in',
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
  Stack: {
    Screen: ({ options }: { options: object }) => {
      mockScreenOptions(options);
      return null;
    },
  },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const env = jest.mocked(getAppEnv);
const google = jest.mocked(GoogleOneTapSignIn.presentExplicitSignIn);
const IDS = { webClientId: 'web-id', iosClientId: 'ios-id' };
const setIds = (ids: object | undefined) => {
  const config = Constants.expoConfig as { extra?: Record<string, unknown> };
  config.extra = { ...config.extra, google: ids };
};
const TERMS = '2026-12-23';

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  env.mockReturnValue('staging');
  setIds(IDS);
  sheets.HAS_APPLE_SHEET = true;
  mockParams = {};
  mockBans.length = 0;
  forgetFresh();
  forgetReviewServer();
  delete process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY;
});

const reason = (work: Promise<unknown>) =>
  work.then(
    () => 'worked',
    (error) => reasonOf(error),
  );

/** A new person: nothing accepted yet, and this name. */
function newPerson(name: string | null, more: FakeOptions = {}) {
  let done = false;
  const answer = () => ({
    data: { terms: done ? null : TERMS, name, finished: done, test_login: false },
  });
  return fakeSupabase({
    ...more,
    rpcs: {
      my_sign_up: answer,
      sign_in_options: () => ({ data: { terms: TERMS, phone: false, email: false } }),
      finish_sign_up: () => {
        done = true;
        return answer();
      },
      ...more.rpcs,
    },
  });
}

describe('the sheets', () => {
  it('hands Google’s token over with the nonce it was made for', async () => {
    const fake = fakeSupabase();
    const { session } = await signInWithProvider(fake.client, 'google');
    expect(session.user.id).toBe(TEST_USER_ID);
    const { nonce: hashed, ...ids } = jest.mocked(GoogleOneTapSignIn.configure).mock.calls[0]![0]!;
    expect(ids).toEqual(IDS);
    const given = fake.auth.signInWithIdToken.mock.calls[0]![0] as Record<string, string>;
    expect(given).toMatchObject({ provider: 'google', token: 'google-token' });
    expect(given.nonce).not.toBe(hashed);
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
  });

  it('keeps Apple’s code, which ends the link when the account is deleted', async () => {
    const { apple } = await signInWithProvider(fakeSupabase().client, 'apple');
    expect(apple).toEqual({ code: 'apple-code', client: 'app' });
  });

  it('says what stopped it', async () => {
    const { client } = fakeSupabase();
    google.mockResolvedValueOnce({ type: 'cancelled', data: null } as never);
    expect(await reason(signInWithProvider(client, 'google'))).toBe('cancelled');
    google.mockResolvedValueOnce({ type: 'noSavedCredentialFound', data: null } as never);
    expect(await reason(signInWithProvider(client, 'google'))).toBe('noAccount');
    jest
      .mocked(Apple.signInAsync)
      .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }));
    expect(await reason(signInWithProvider(client, 'apple'))).toBe('cancelled');
    // No client ids in this build: a plain line, and no crash.
    setIds({ webClientId: '', iosClientId: '' });
    expect(await reason(signInWithProvider(client, 'google'))).toBe('notSetUp');
    setIds(undefined);
    expect(await reason(signInWithProvider(client, 'google'))).toBe('notSetUp');
  });

  it.each([
    [{ message: 'sign_up_banned', status: 403 }, 'banned'],
    [{ message: 'sign_up_closed', status: 403 }, 'closed'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'network'],
    [{ code: 'provider_disabled', status: 400 }, 'notSetUp'],
  ])('reads the server’s refusal %o', async (error, expected) => {
    const { client } = fakeSupabase({ providerSignIn: { error } });
    expect(await reason(signInWithProvider(client, 'google'))).toBe(expected);
  });
});

describe('how long the server may take (6.13)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('counts from the company’s answer, and never while its sheet is open', async () => {
    let answered: () => void = () => {};
    const ended = jest.fn();
    withServerWait((tell) => {
      answered = tell;
      return new Promise(() => {});
    }).catch((error: unknown) => ended(reasonOf(error)));
    await jest.advanceTimersByTimeAsync(10 * SERVER_WAIT_MS);
    expect(ended).not.toHaveBeenCalled();
    answered();
    await jest.advanceTimersByTimeAsync(SERVER_WAIT_MS - 1);
    expect(ended).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(ended).toHaveBeenCalledWith('network');
  });

  it('is told by the sheet and by the browser, before the server is asked', async () => {
    const { client, auth } = fakeSupabase();
    const answered = jest.fn(() => expect(auth.signInWithIdToken).not.toHaveBeenCalled());
    await signInWithProvider(client, 'google', undefined, answered);
    expect(answered).toHaveBeenCalledTimes(1);

    sheets.HAS_APPLE_SHEET = false;
    jest
      .mocked(WebBrowser.openAuthSessionAsync)
      .mockResolvedValueOnce({ type: 'success', url: `${RETURN_LINK}?code=abc` });
    const back = jest.fn(() => expect(auth.exchangeCodeForSession).not.toHaveBeenCalled());
    await signInWithProvider(client, 'apple', undefined, back);
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe('Apple on Android, in the browser', () => {
  beforeEach(() => {
    sheets.HAS_APPLE_SHEET = false;
  });
  const browser = jest.mocked(WebBrowser.openAuthSessionAsync);
  const back = (query: string) =>
    browser.mockResolvedValueOnce({ type: 'success', url: `${RETURN_LINK}?${query}` });

  it('trades the code it comes back with, and keeps what ends the link', async () => {
    const session = { ...fakeSession(''), provider_refresh_token: 'apple-refresh' };
    const fake = fakeSupabase({ providerSignIn: { session } });
    back('code=abc');
    expect((await signInWithProvider(fake.client, 'apple')).apple).toEqual({
      refresh_token: 'apple-refresh',
      client: 'web',
    });
    expect(fake.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'apple',
      options: { redirectTo: RETURN_LINK, skipBrowserRedirect: true },
    });
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(Apple.signInAsync).not.toHaveBeenCalled();
  });

  it('tells a closed browser and a refusal apart', async () => {
    const { client } = fakeSupabase();
    expect(await reason(signInWithProvider(client, 'apple'))).toBe('cancelled');
    back('error=access_denied&error_description=The+user+said+no');
    expect(await reason(signInWithProvider(client, 'apple'))).toBe('cancelled');
    back('error=server_error&error_description=sign_up_banned');
    expect(await reason(signInWithProvider(client, 'apple'))).toBe('banned');
  });

  it('adds Apple to the account that is signed in, and no second account', async () => {
    const fake = fakeSupabase({ session: fakeSession('') });
    back('code=abc');
    await linkProvider(fake.client, 'apple');
    expect(fake.auth.linkIdentity).toHaveBeenCalledTimes(1);
    expect(fake.auth.signInWithOAuth).not.toHaveBeenCalled();
    fake.auth.linkIdentity.mockResolvedValueOnce({
      data: { session: null },
      error: { code: 'identity_already_exists', status: 422 },
    } as never);
    expect(await reason(linkProvider(fake.client, 'apple'))).toBe('taken');
  });
});

describe('the sign-in screen', () => {
  const open = (fake: ReturnType<typeof fakeSupabase>) =>
    render(
      <AuthProvider client={fake.client}>
        <SignInScreen />
      </AuthProvider>,
    );
  const pick = async (provider: 'google' | 'apple') => {
    await fireEvent.press(await screen.findByTestId(`continue-${provider}`));
    await act(async () => {});
  };

  it('accepts the terms with the button, registers the phone and goes back to what was tapped', async () => {
    const fake = newPerson('Example Person');
    mockParams = { next: '/explore' };
    await open(fake);
    await pick('google');
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore'));
    expect(fake.rpc).toHaveBeenCalledWith('finish_sign_up', { p_version: TERMS, p_adult: true });
    await waitFor(async () => expect((await getStoredDevice())?.userId).toBe(TEST_USER_ID));
    expect(fake.rpc).toHaveBeenCalledWith('register_device', { p_platform: 'ios' });
  });

  it('gives the server the name Apple told once, and asks only when none came', async () => {
    const session = fakeSession('');
    session.user.app_metadata = { provider: 'apple' };
    jest.mocked(Apple.signInAsync).mockResolvedValueOnce({
      identityToken: 'apple-token',
      authorizationCode: 'c',
      fullName: { givenName: 'Example', familyName: 'Person' },
    } as never);
    const named = newPerson('Example Person', { providerSignIn: { session } });
    const view = await open(named);
    await pick('apple');
    expect(named.rpc).toHaveBeenCalledWith('finish_sign_up', {
      p_version: TERMS,
      p_adult: true,
      p_name: 'Example Person',
    });
    await view.unmount();

    mockParams = { next: '/explore' };
    await open(newPerson(null));
    await pick('apple');
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenLastCalledWith({
        pathname: '/sign-in/name',
        params: { next: '/explore', first: '1' },
      }),
    );
  });

  it('shows why it did not work, and lets the person try again', async () => {
    const fake = fakeSupabase({ providerSignIn: { error: { message: 'sign_up_banned' } } });
    await open(fake);
    await pick('google');
    expect(screen.getByText(BANNED_TEXT)).toBeOnTheScreen();
    google.mockResolvedValueOnce({ type: 'cancelled', data: null } as never);
    await pick('google');
    // Closing the sheet is not a failure (6.14): the line before it is gone, and nothing is said.
    expect(screen.queryByTestId('sign-in-error')).toBeNull();
    expect(screen.getByTestId('continue-google')).toBeEnabled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('while it works, the one that was tapped shows it and the other is dimmed (6.13)', async () => {
    let answer: (given: unknown) => void = () => {};
    google.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)) as never);
    await open(newPerson('Example Person'));
    const buttons = async () => [
      await screen.findByTestId('continue-apple'),
      screen.getByTestId('continue-google'),
    ];
    for (const button of await buttons()) expect(button).toBeEnabled();
    expect(screen.queryByTestId('continue-google-working')).toBeNull();

    await pick('google');
    expect(screen.getByTestId('continue-google-working')).toBeOnTheScreen();
    expect(screen.queryByTestId('continue-apple-working')).toBeNull();
    expect(screen.getByTestId('continue-google')).toBeDisabled();
    expect(screen.getByTestId('continue-google')).toBeBusy();
    await fireEvent.press(screen.getByTestId('continue-apple'));
    expect(Apple.signInAsync).not.toHaveBeenCalled();
    // Back still works.
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);

    await act(async () => answer({ type: 'cancelled', data: null }));
    expect(screen.queryByTestId('continue-google-working')).toBeNull();
    for (const button of await buttons()) expect(button).toBeEnabled();
  });

  it('says that it failed under the buttons, until one is tapped again (6.14)', async () => {
    const error = { name: 'AuthRetryableFetchError', status: 0 };
    await open(fakeSupabase({ providerSignIn: { error } }));
    await pick('google');
    expect(screen.getByTestId('sign-in-error')).toHaveTextContent(FAILED_TEXT);
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf('sign-in-error')).toBeGreaterThan(drawn.indexOf('continue-google'));
    expect(drawn.indexOf('sign-in-error')).toBeLessThan(drawn.indexOf('legal-terms'));
    google.mockReturnValueOnce(new Promise(() => {}) as never);
    await pick('google');
    expect(screen.queryByTestId('sign-in-error')).toBeNull();
  });

  it('asks for the terms on their own screen when accepting them did not get through', async () => {
    const fake = newPerson('Example Person', {
      rpcs: { finish_sign_up: () => ({ error: { code: '', message: 'fetch failed' } }) },
    });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open(fake);
    await pick('google');
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/sign-in/terms',
        params: { first: '1' },
      }),
    );
  });

  it('signs a banned person out, and says so', async () => {
    const fake = fakeSupabase({ session: fakeSession('') });
    const hook = await renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider client={fake.client}>{children}</AuthProvider>,
    });
    await waitFor(() => expect(hook.result.current.status).toBe('signedIn'));
    await act(async () => mockBans.forEach((listener) => listener()));
    expect(hook.result.current).toMatchObject({ status: 'signedOut', banned: true });
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('the terms on their own screen', () => {
  const open = (fake: ReturnType<typeof fakeSupabase>) =>
    render(
      <AuthProvider client={fake.client}>
        <SignInTermsScreen />
      </AuthProvider>,
    );

  it('accepts a new version with one button', async () => {
    const fake = newPerson('Example Person', { session: fakeSession('') });
    mockParams = { next: '/profile' };
    await open(fake);
    await fireEvent.press(await screen.findByTestId('terms-accept'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/profile'));
    expect(fake.rpc).toHaveBeenCalledWith('finish_sign_up', { p_version: TERMS, p_adult: true });
  });

  it('is not left by the back button or a swipe', async () => {
    const watch = jest.spyOn(BackHandler, 'addEventListener');
    await open(newPerson(null, { session: fakeSession('') }));
    await screen.findByTestId('terms-accept');
    expect(mockScreenOptions).toHaveBeenCalledWith({ gestureEnabled: false });
    // True: the press is taken, and nothing happens.
    expect(watch).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    expect(watch.mock.calls.at(-1)![1](undefined as never)).toBe(true);
    watch.mockRestore();
  });

  it('takes an account made just now away again when the person backs out', async () => {
    const fake = newPerson(null, { session: fakeSession('') });
    await open(fake);
    await screen.findByTestId('terms-accept');
    await fireEvent.press(screen.getByTestId('terms-leave'));
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore'));
    expect(fake.rpc).toHaveBeenCalledWith('leave_sign_up');
    expect(fake.auth.signOut).toHaveBeenCalled();
  });
});

describe('the hidden test login', () => {
  const REVIEW = 'https://review.example.co';
  const open = (fake: ReturnType<typeof fakeSupabase>, email = false) =>
    render(
      <AuthProvider client={fake.client}>
        {email ? <SignInEmailScreen /> : <SignInScreen />}
      </AuthProvider>,
    );
  const sevenTaps = async () => {
    for (let i = 0; i < 7; i++) await fireEvent.press(screen.getByTestId('sign-in-brand'));
    await act(async () => {});
  };
  const signIn = async () => {
    await fireEvent.changeText(screen.getByTestId('email-input'), 'test@example.com');
    await fireEvent.changeText(screen.getByTestId('password-input'), 'secret');
    await fireEvent.press(screen.getByTestId('email-submit'));
    await act(async () => {});
  };
  const reviewBuild = () => {
    env.mockReturnValue('prod');
    process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL = REVIEW;
    process.env.EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY = 'public';
  };

  it('is not there: six taps, a build without the values, a server that has it off', async () => {
    await open(fakeSupabase({ rpcs: { sign_in_options: () => ({ data: { email: false } }) } }));
    expect(screen.queryByText(/email/i)).toBeNull();
    await sevenTaps();
    env.mockReturnValue('prod');
    await sevenTaps();
    expect(mockRouter.push).not.toHaveBeenCalled();
    reviewBuild();
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByTestId('sign-in-brand'));
    await act(async () => {});
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('sign-in-brand'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/sign-in/email'));
  });

  it('in production asks the review database only, and starts the app again on it', async () => {
    reviewBuild();
    const review = fakeSupabase();
    jest.mocked(asideClient).mockReturnValue(review.client);
    const production = fakeSupabase();
    await open(production, true);
    await signIn();
    expect(asideClient).toHaveBeenCalledWith({ url: REVIEW, anonKey: 'public' });
    expect(review.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'secret',
    });
    expect(production.auth.signInWithPassword).not.toHaveBeenCalled();
    // Nobody was signed in there, so there is no café to leave either.
    expect(production.rpc).not.toHaveBeenCalled();
    await waitFor(() => expect(reloadApp).toHaveBeenCalledTimes(1));
    forgetReviewServer();
    expect(onReviewServer()).toBe(true);
  });

  it('changes nothing for a wrong password', async () => {
    reviewBuild();
    const review = fakeSupabase({
      passwordError: { code: 'invalid_credentials', status: 400, message: 'no' },
    });
    jest.mocked(asideClient).mockReturnValue(review.client);
    const production = fakeSupabase();
    await open(production, true);
    await signIn();
    expect(screen.getByTestId('email-error')).toHaveTextContent(/wrong\. Nothing has changed/);
    expect(production.auth.signOut).not.toHaveBeenCalled();
    expect(reloadApp).not.toHaveBeenCalled();
    forgetReviewServer();
    expect(onReviewServer()).toBe(false);
  });

  it('is never production under another name, nor in any other build', () => {
    reviewBuild();
    const before = process.env.EXPO_PUBLIC_SUPABASE_URL;
    for (const same of [REVIEW, `${REVIEW}/`, 'https://Review.example.co', `${REVIEW}:443/`]) {
      process.env.EXPO_PUBLIC_SUPABASE_URL = same;
      expect(reviewConfig()).toBeNull();
    }
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://production.example.co';
    expect(reviewConfig()).toEqual({ url: REVIEW, anonKey: 'public' });
    if (before === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = before;
    SecureStore.setItem('caffe.review', 'yes');
    env.mockReturnValue('staging');
    forgetReviewServer();
    expect(onReviewServer()).toBe(false);
  });

  it('goes back to production on signing out', async () => {
    reviewBuild();
    SecureStore.setItem('caffe.review', 'yes');
    const fake = fakeSupabase({ session: fakeSession('') });
    const hook = await renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider client={fake.client}>{children}</AuthProvider>,
    });
    await waitFor(() => expect(hook.result.current.status).toBe('signedIn'));
    await act(() => hook.result.current.signOut());
    expect(reloadApp).toHaveBeenCalledTimes(1);
    forgetReviewServer();
    expect(onReviewServer()).toBe(false);
  });
});

describe('deleting the account', () => {
  const me = { id: TEST_USER_ID };
  const day = 24 * 60 * 60_000;
  const at = (ago: number) => new Date(Date.now() - ago).toISOString();
  const method = (provider: 'google' | 'apple', ago: number) => ({
    provider,
    email: null,
    addedAt: at(ago),
  });

  it('asks for Apple where the account has it, but not one added in the last day', () => {
    const now = Date.now();
    expect(proofProvider([method('google', 9 * day), method('apple', 3 * day)], now)).toBe('apple');
    expect(proofProvider([method('google', 9 * day), method('apple', day / 2)], now)).toBe(
      'google',
    );
    expect(proofProvider([method('apple', day / 2)], now)).toBe('apple');
    expect(proofProvider([], now)).toBeNull();
  });

  it('keeps a fresh sign-in of the same person for a few minutes', async () => {
    const aside = fakeSupabase();
    expect(await confirmItIsThem(me, 'apple', aside.client)).toEqual({ ok: true });
    expect(freshFor(TEST_USER_ID)?.apple).toEqual({ code: 'apple-code', client: 'app' });
    expect(freshFor('somebody-else')).toBeNull();
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 5 * 60_000);
    expect(freshFor(TEST_USER_ID)).toBeNull();
    jest.mocked(Date.now).mockRestore();
  });

  it('refuses another account, and leaves none behind that the sign-in made', async () => {
    const stranger = fakeSession('', 'b2222222-2222-4222-8222-222222222222');
    const aside = fakeSupabase({ providerSignIn: { session: stranger } });
    expect(await confirmItIsThem(me, 'google', aside.client)).toEqual({
      ok: false,
      reason: 'otherAccount',
    });
    expect(aside.rpc).toHaveBeenCalledWith('leave_sign_up');
    expect(aside.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(freshFor(TEST_USER_ID)).toBeNull();
  });

  const fresh = (options: FakeOptions) => {
    const aside = fakeSupabase(options);
    const apple = { code: 'apple-code', client: 'app' as const };
    return { aside, proof: { userId: TEST_USER_ID, at: Date.now(), aside: aside.client, apple } };
  };

  it('lets the server end the link with Apple, and says when it could not', async () => {
    const bodies: unknown[] = [];
    const { aside, proof } = fresh({
      functions: {
        'delete-account': (body) => {
          bodies.push(body);
          return { data: { status: 'deleted', apple: 'not_revoked' } };
        },
      },
    });
    expect(await deleteWith(proof, true)).toEqual({ ok: true, appleLeft: true });
    expect(bodies).toEqual([{ apple: { code: 'apple-code', client: 'app' } }]);
    expect(aside.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: 'CF050', details: 'sign_in' }, 'signIn'],
    [{ code: 'CF050', details: 'new_sign_in' }, 'newSignIn'],
    [{ code: 'CF051' }, 'blocked'],
  ])('passes on the refusal %o', async (error, expected) => {
    const { aside, proof } = fresh({ functions: { 'delete-account': () => ({ error }) } });
    expect(await deleteWith(proof, true)).toEqual({ ok: false, reason: expected });
    expect(aside.rpc).not.toHaveBeenCalled();
  });

  it('asks the database itself when the function cannot be reached', async () => {
    const unreached = { functions: { 'delete-account': () => ({ error: { code: '' } }) } };
    const { aside, proof } = fresh(unreached);
    expect(await deleteWith(proof, true)).toEqual({ ok: true, appleLeft: true });
    expect(aside.rpc).toHaveBeenCalledWith('delete_my_account');
    // An earlier try worked and its answer was lost.
    const gone = fresh({
      ...unreached,
      rpcs: { delete_my_account: () => ({ error: { code: '42501' } }) },
    });
    expect(await deleteWith(gone.proof, false)).toMatchObject({ ok: true, appleLeft: false });
    const offline = fresh({
      ...unreached,
      rpcs: { delete_my_account: () => ({ error: { code: '', message: 'fetch failed' } }) },
    });
    await expect(deleteWith(offline.proof, false)).rejects.toBeTruthy();
  });
});
