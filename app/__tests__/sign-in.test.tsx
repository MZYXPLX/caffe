import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { useState } from 'react';
import { Text } from 'react-native';

import { CodeInput, cleanCode } from '../src/components/ui';
import { SignInGate, signInHref, useRequireSignIn } from '../src/components/SignInGate';
import ProfileScreen from '../src/app/profile';
import SignInCodeScreen from '../src/app/sign-in/code';
import SignInNameScreen from '../src/app/sign-in/name';
import SignInPhoneScreen from '../src/app/sign-in/phone';
import { AuthProvider, useAuth } from '../src/lib/auth';
import {
  authCopy,
  sendCodeError,
  sendCodeWait,
  verifyCodeError,
  waitSeconds,
} from '../src/lib/authErrors';
import { saveCounterConfig } from '../src/lib/counter';
import { getDeviceSecret, getStoredDevice } from '../src/lib/device';
import { RESEND_SECONDS, secondsLeft } from '../src/lib/otp';
import { CONTACT_REFUSED, WORDS_REFUSED } from '../src/lib/pageRefusal';
import { formatE164, formatPkMobile, normalisePkMobile, pkMobileError } from '../src/lib/phone';
import { getSecureItem, removeSecureItem, setSecureItem } from '../src/lib/secureStorage';
import { fakeSession, fakeSupabase, TEST_PHONE } from '../testing/fakeSupabase';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
// The whole app: with no environment set the build counts as production, the first version.
let mockFirstVersion = false;
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  useFirstVersion: () => mockFirstVersion,
}));
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/somewhere',
  useLocalSearchParams: () => mockParams,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

beforeEach(() => {
  jest.clearAllMocks();
  secureStoreReset();
  mockParams = {};
});

// ---------------------------------------------------------------------------
describe('phone normalisation', () => {
  it.each([
    ['3001234567', '+923001234567'],
    ['300 1234567', '+923001234567'],
    ['03001234567', '+923001234567'],
    ['0300-1234567', '+923001234567'],
    ['+92 300 1234567', '+923001234567'],
    ['+923001234567', '+923001234567'],
    ['0092 300 1234567', '+923001234567'],
    ['923001234567', '+923001234567'],
  ])('%s becomes %s', (input, expected) => {
    expect(normalisePkMobile(input)).toBe(expected);
    expect(pkMobileError(input)).toBeUndefined();
  });

  it.each(['', '300123456', '30012345678', '4001234567', '+44 7700 900123', '0400 1234567'])(
    'rejects %p',
    (input) => {
      expect(normalisePkMobile(input)).toBeNull();
      expect(pkMobileError(input)).toBeDefined();
    },
  );

  it('explains a leading 0 on a short number', () => {
    expect(pkMobileError('0300 12345')).toBe(
      'Leave out the first 0. Type 10 digits starting with 3.',
    );
    expect(pkMobileError('400 1234567')).toBe('Type 10 digits starting with 3.');
  });

  it('formats pasted numbers to the 10 digits after +92', () => {
    expect(formatPkMobile('+92 300 1234567')).toBe('300 1234567');
    expect(formatPkMobile('0092-300-1234567')).toBe('300 1234567');
    expect(formatPkMobile('03001234567')).toBe('0300 1234567');
    expect(formatPkMobile('300')).toBe('300');
  });

  it('shows E.164 with spaces', () => {
    expect(formatE164('+923001234567')).toBe('+92 300 1234567');
    expect(formatE164('nonsense')).toBe('nonsense');
  });
});

// ---------------------------------------------------------------------------
describe('code input', () => {
  function Harness({ onComplete }: { onComplete: (code: string) => void }) {
    const [value, setValue] = useState('');
    return (
      <CodeInput testID="code" value={value} onChangeText={setValue} onComplete={onComplete} />
    );
  }

  it('keeps digits only, at most six', () => {
    expect(cleanCode('Your code is 482 913.')).toBe('482913');
    expect(cleanCode('12345678')).toBe('123456');
  });

  it('draws six cells over one input with one-time-code autofill', async () => {
    await render(<Harness onComplete={jest.fn()} />);
    const input = screen.getByTestId('code');
    expect(input.props.textContentType).toBe('oneTimeCode');
    expect(input.props.keyboardType).toBe('number-pad');
    expect(input.props.maxLength).toBe(6);
    for (let i = 0; i < 6; i++)
      expect(
        screen.getByTestId(`code-cell-${i}`, { includeHiddenElements: true }),
      ).toBeOnTheScreen();
  });

  it('fills the cells from a paste and completes once', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    await fireEvent.changeText(screen.getByTestId('code'), '482 913');
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('3', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith('482913');
  });

  it('shows an error as an alert with danger cells', async () => {
    await render(
      <CodeInput testID="code" value="111111" onChangeText={jest.fn()} error="Wrong code." />,
    );
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByTestId('code-cell-0', { includeHiddenElements: true })).toHaveStyle({
      borderWidth: 2,
    });
  });
});

describe('resend countdown', () => {
  it('counts down from 60 and stops at 0', () => {
    expect(secondsLeft(0, 0)).toBe(60);
    expect(secondsLeft(0, 18_200)).toBe(42);
    expect(secondsLeft(0, 61_000)).toBe(0);
  });
});

describe('auth error copy', () => {
  it('maps codes, not messages', () => {
    expect(verifyCodeError({ code: 'otp_expired', status: 403 })).toBe(authCopy.wrongOrExpired);
    expect(verifyCodeError({ status: 429 })).toBe(authCopy.tooMany);
    expect(verifyCodeError({ name: 'AuthRetryableFetchError', status: 0 })).toBe(authCopy.network);
    expect(sendCodeError({ status: 500 })).toBe(authCopy.sendFailed);
  });
});

// ---------------------------------------------------------------------------
describe('secure storage', () => {
  it('splits long values into chunks and reads them back', async () => {
    const long = 'x'.repeat(5000);
    await setSecureItem('sb-test-auth-token', long);
    expect(await getSecureItem('sb-test-auth-token')).toBe(long);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sb-test-auth-token.n', '3');
    await removeSecureItem('sb-test-auth-token');
    expect(await getSecureItem('sb-test-auth-token')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
function Status() {
  const { status, phone } = useAuth();
  return (
    <Text testID="status">
      {status} {phone ?? ''}
    </Text>
  );
}

describe('session and device', () => {
  it('restores a saved session on start', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <Status />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent(`signedIn ${TEST_PHONE}`),
    );
  });

  it('registers the device on first sign-in and keeps the secret in secure storage', async () => {
    const fake = fakeSupabase();
    const hook = await renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider client={fake.client}>{children}</AuthProvider>,
    });
    await act(async () => {
      expect(await hook.result.current.verifyCode(TEST_PHONE, '482913')).toEqual({ ok: true });
    });
    await waitFor(() =>
      expect(fake.rpc).toHaveBeenCalledWith('register_device', { p_platform: 'ios' }),
    );
    await waitFor(async () => expect(await getDeviceSecret()).toBe('JBSWY3DPEHPK3PXP'));
    expect((await getStoredDevice())?.id).toBe('d0000000-0000-4000-8000-000000000001');

    // A restart with the device already stored does not register again.
    fake.rpc.mockClear();
    await act(async () => {
      await hook.result.current.signOut();
    });
    expect(fake.rpc).toHaveBeenCalledWith('revoke_device', {
      p_device_id: 'd0000000-0000-4000-8000-000000000001',
    });
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(await getDeviceSecret()).toBeNull();
    expect(await getStoredDevice()).toBeNull();
  });

  it("registers an owner's phone at sign-in like anyone's, and none on a counter phone", async () => {
    // An owner who never shows a check-in code still gets pushes there.
    const owner = fakeSupabase({
      session: fakeSession(''),
      ownedCafes: [{ cafe_id: 'c-1', cafes: { name: 'Grove Coffee' } }],
    });
    const view = await render(
      <AuthProvider client={owner.client}>
        <Status />
      </AuthProvider>,
    );
    await waitFor(async () => expect(await getStoredDevice()).not.toBeNull());
    expect(owner.rpc.mock.calls.map(([name]) => name)).toEqual(['register_device']);
    await view.unmount();

    secureStoreReset();
    await saveCounterConfig({ deviceId: 'd-counter', secret: 's', cafeName: 'Grove Coffee' });
    const counter = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={counter.client}>
        <Status />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent(/signedIn/));
    await act(async () => {});
    expect(counter.rpc).not.toHaveBeenCalled();
  });

  it('starts the refresh timer while in front and stops it on unmount', async () => {
    const fake = fakeSupabase();
    const view = await render(
      <AuthProvider client={fake.client}>
        <Status />
      </AuthProvider>,
    );
    expect(fake.auth.startAutoRefresh).toHaveBeenCalled();
    await view.unmount();
    expect(fake.auth.stopAutoRefresh).toHaveBeenCalled();
  });

  it('does not register twice for the same user', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <Status />
      </AuthProvider>,
    );
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledTimes(1));
    const second = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={second.client}>
        <Status />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getAllByTestId('status')[0]).toHaveTextContent(/signedIn/));
    expect(second.rpc).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe('sign-in gate (D45)', () => {
  it('builds the sign-in route with where to come back to', () => {
    expect(signInHref('/profile')).toBe('/sign-in?next=%2Fprofile');
    expect(signInHref()).toBe('/sign-in');
    expect(signInHref('https://evil.example')).toBe('/sign-in');
    expect(signInHref('/sign-in/code')).toBe('/sign-in');
  });

  it('asks signed-out people to sign in and hides the content', async () => {
    const fake = fakeSupabase();
    await render(
      <AuthProvider client={fake.client}>
        <SignInGate outline={<Text>Its outline</Text>}>
          <Text>Secret page</Text>
        </SignInGate>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('sign-in-gate')).toBeOnTheScreen());
    expect(screen.queryByText('Secret page')).toBeNull();
    await fireEvent.press(screen.getByText('Sign in'));
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in?next=%2Fsomewhere');
  });

  it('shows the content once signed in', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <SignInGate outline={<Text>Its outline</Text>}>
          <Text>Secret page</Text>
        </SignInGate>
      </AuthProvider>,
    );
    expect(await screen.findByText('Secret page')).toBeOnTheScreen();
    expect(screen.queryByText('Its outline')).toBeNull();
  });

  it('requireSignIn returns false and opens sign-in when signed out', async () => {
    const fake = fakeSupabase();
    const hook = await renderHook(() => useRequireSignIn(), {
      wrapper: ({ children }) => <AuthProvider client={fake.client}>{children}</AuthProvider>,
    });
    await waitFor(() => expect(fake.auth.getSession).toHaveBeenCalled());
    await act(async () => {});
    expect(hook.result.current('/cafe/1')).toBe(false);
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in?next=%2Fcafe%2F1');
  });
});

// ---------------------------------------------------------------------------
describe('phone screen', () => {
  it('shows a clear error for a wrong number and sends nothing', async () => {
    const fake = fakeSupabase();
    await render(
      <AuthProvider client={fake.client}>
        <SignInPhoneScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(screen.getByTestId('phone-input'), '400 123');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(screen.getByText('Type 10 digits starting with 3.')).toBeOnTheScreen();
    expect(fake.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('sends the code to a pasted number in E.164 and opens the code screen', async () => {
    const fake = fakeSupabase();
    mockParams = { next: '/profile' };
    await render(
      <AuthProvider client={fake.client}>
        <SignInPhoneScreen />
      </AuthProvider>,
    );
    expect(screen.getByText('Sign in to see your settings')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Your punches and rewards are kept under your mobile number. We will send a 6-digit code by WhatsApp or SMS.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('phone-input'), '+92 300 0000001');
    await fireEvent.press(screen.getByTestId('send-code'));
    await waitFor(() =>
      expect(fake.auth.signInWithOtp).toHaveBeenCalledWith({ phone: TEST_PHONE }),
    );
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: '/sign-in/code',
        params: expect.objectContaining({ phone: TEST_PHONE, next: '/profile' }),
      }),
    );
  });

  it('shows the send error when the code could not go out', async () => {
    const fake = fakeSupabase({ sendError: { status: 500, code: 'unexpected_failure' } });
    await render(
      <AuthProvider client={fake.client}>
        <SignInPhoneScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(screen.getByTestId('phone-input'), '3000000001');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(await screen.findByText(authCopy.sendFailed)).toBeOnTheScreen();
  });
});

describe('code screen', () => {
  it('shows the number, the countdown and verifies by itself', async () => {
    const fake = fakeSupabase();
    mockParams = { phone: TEST_PHONE, sentAt: String(Date.now()), next: '/profile' };
    await render(
      <AuthProvider client={fake.client}>
        <SignInCodeScreen />
      </AuthProvider>,
    );
    expect(screen.getByText('+92 300 0000001')).toBeOnTheScreen();
    expect(screen.getByText('Send a new code in 1:00')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('code-input'), '482913');
    await waitFor(() =>
      expect(fake.auth.verifyOtp).toHaveBeenCalledWith({
        phone: TEST_PHONE,
        token: '482913',
        type: 'sms',
      }),
    );
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore'));
    // The name comes next (6.10); it goes on to /profile when one is there.
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/sign-in/name',
      params: { next: '/profile' },
    });
  });

  it('shows the wrong or expired error', async () => {
    const fake = fakeSupabase({ verifyError: { code: 'otp_expired', status: 403 } });
    mockParams = { phone: TEST_PHONE, sentAt: String(Date.now()) };
    await render(
      <AuthProvider client={fake.client}>
        <SignInCodeScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(screen.getByTestId('code-input'), '000000');
    expect(await screen.findByText(authCopy.wrongOrExpired)).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('offers a new code once the 60 seconds are up', async () => {
    const fake = fakeSupabase();
    mockParams = { phone: TEST_PHONE, sentAt: String(Date.now() - 61_000) };
    await render(
      <AuthProvider client={fake.client}>
        <SignInCodeScreen />
      </AuthProvider>,
    );
    await fireEvent.press(screen.getByTestId('resend-code'));
    await waitFor(() =>
      expect(fake.auth.signInWithOtp).toHaveBeenCalledWith({ phone: TEST_PHONE }),
    );
    expect(await screen.findByText('Send a new code in 1:00')).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------
describe('profile', () => {
  it('has everything but Help and the push switches in the first version', async () => {
    mockFirstVersion = true;
    try {
      const fake = fakeSupabase({ session: fakeSession() });
      await render(
        <AuthProvider client={fake.client}>
          <ProfileScreen />
        </AuthProvider>,
      );
      expect(await screen.findByTestId('sign-out')).toBeOnTheScreen();
      expect(screen.getByTestId('profile-name')).toBeOnTheScreen();
      expect(screen.getByTestId('toggle-show-name')).toBeOnTheScreen();
      expect(screen.queryByTestId('toggle-hide-boards')).toBeNull();
      // The home area comes with the settings, which this stand-in does not answer.
      for (const id of ['blocked', 'export', 'terms', 'delete']) {
        expect(screen.getByTestId(`profile-${id}`)).toBeOnTheScreen();
      }
      // Pushes do not reach a phone, and there is no number to help on.
      expect(screen.queryByText('Notifications')).toBeNull();
      expect(screen.queryByTestId('profile-help')).toBeNull();
    } finally {
      mockFirstVersion = false;
    }
  });

  it.each([
    ['a word in the name is not allowed', 'CF073', 'words', WORDS_REFUSED],
    ['a name has no number and no link', 'CF074', 'contact', CONTACT_REFUSED],
  ])('says that %s, here and when it is first asked', async (_, code, details, text) => {
    const fake = fakeSupabase({
      session: fakeSession(),
      profile: { display_name: null, show_name: false, hidden_from_boards: false },
      updateError: { code, details, message: 'refused' },
    });
    await render(
      <AuthProvider client={fake.client}>
        <ProfileScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(await screen.findByTestId('profile-name'), 'Ayesha Rana');
    await fireEvent.press(screen.getByTestId('profile-save'));
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.queryByTestId('profile-saved')).toBeNull();
    await screen.unmount();

    mockParams = {};
    await render(
      <AuthProvider client={fake.client}>
        <SignInNameScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(await screen.findByTestId('name-input'), 'Ayesha Rana');
    await fireEvent.press(screen.getByTestId('name-continue'));
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.getByTestId('name-input').props.value).toBe('Ayesha Rana');
  });

  it('saves the name and the switch for showing it to users', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <ProfileScreen />
      </AuthProvider>,
    );
    const name = await screen.findByTestId('profile-name');
    // An account from before Google and Apple has a number: it shows nowhere (7.3).
    expect(screen.queryByTestId('profile-phone')).toBeNull();
    expect(screen.queryByText(/300 0000001/)).toBeNull();
    expect(screen.queryByTestId('profile-save')).toBeNull();
    await fireEvent.changeText(name, '  Ayesha   Rana ');
    await fireEvent.press(screen.getByTestId('profile-save'));
    expect(await screen.findByTestId('profile-saved')).toBeOnTheScreen();
    // A switch changes at once (7.3), with no Save.
    await fireEvent.press(screen.getByTestId('toggle-show-name'));
    await waitFor(() =>
      expect(fake.updates).toEqual([{ display_name: 'Ayesha Rana' }, { show_name: true }]),
    );
  });

  it('signs out, revoking the device, and goes home', async () => {
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <ProfileScreen />
      </AuthProvider>,
    );
    await waitFor(async () => expect(await getStoredDevice()).not.toBeNull());
    await fireEvent.press(await screen.findByTestId('sign-out'));
    // The check of 7.11 comes first: nothing has happened yet.
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    expect(screen.getByText(/kept with your account/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sign-out-confirm'));
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/explore'));
    // "I've left" first: afterwards nothing on this phone could say it.
    expect(fake.rpc.mock.calls.map(([name]) => name).slice(-2)).toEqual([
      'leave_cafe',
      'revoke_device',
    ]);
    expect(fake.rpc).toHaveBeenCalledWith('revoke_device', expect.anything());
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('asks for sign-in when signed out', async () => {
    const fake = fakeSupabase();
    await render(
      <AuthProvider client={fake.client}>
        <ProfileScreen />
      </AuthProvider>,
    );
    expect(await screen.findByText('Sign in to see your settings')).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------
// The reply caffe-dev gave to a second request inside a minute (14 Dec 2026).
const tooSoon = (seconds: number) => ({
  name: 'AuthApiError',
  status: 429,
  code: 'over_sms_send_rate_limit',
  message: `For security purposes, you can only request this after ${seconds} seconds.`,
});

/** Moves the clock and its timers on. */
async function pass(seconds: number) {
  await act(async () => {
    jest.advanceTimersByTime(seconds * 1000);
  });
}

describe('rate limit reply', () => {
  it('reads the number of seconds, and falls back to 60 without one', () => {
    expect(waitSeconds(tooSoon(52).message)).toBe(52);
    expect(waitSeconds('You can only request this after 1 second.')).toBe(1);
    expect(waitSeconds(tooSoon(0).message)).toBe(1);
    // authErrors.ts repeats the number: it must stay the one the screens use.
    expect(waitSeconds('Request rate limit reached')).toBe(RESEND_SECONDS);
    expect(waitSeconds(undefined)).toBe(RESEND_SECONDS);
  });

  it('is told by code and status, not by the message', () => {
    expect(sendCodeWait(tooSoon(42))).toBe(42);
    expect(sendCodeWait({ status: 429 })).toBe(60);
    expect(sendCodeWait({ code: 'over_request_rate_limit' })).toBe(60);
    expect(sendCodeWait({ status: 500, message: 'Try again after 30 seconds.' })).toBeNull();
    expect(sendCodeWait({ name: 'AuthRetryableFetchError', status: 0 })).toBeNull();
    // The app counts down instead; the admin, which shares the copy, shows this.
    expect(sendCodeError(tooSoon(42))).toBe(authCopy.tooMany);
  });
});

describe('memory of sent codes', () => {
  afterEach(() => jest.useRealTimers());

  async function auth(fake = fakeSupabase()) {
    const hook = await renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider client={fake.client}>{children}</AuthProvider>,
    });
    return { hook, fake };
  }

  it('remembers each number for 60 seconds', async () => {
    jest.useFakeTimers();
    const { hook } = await auth();
    const sentAt = Date.now();
    await act(async () => {
      await hook.result.current.sendCode(TEST_PHONE);
    });
    expect(hook.result.current.codeSentAt(TEST_PHONE)).toBe(sentAt);
    expect(hook.result.current.codeSentAt('+923000000002')).toBeNull();
    await pass(59);
    expect(hook.result.current.codeSentAt(TEST_PHONE)).toBe(sentAt);
    await pass(1);
    expect(hook.result.current.codeSentAt(TEST_PHONE)).toBeNull();
  });

  it('does not count a refused send', async () => {
    const { hook } = await auth(fakeSupabase({ sendError: tooSoon(42) }));
    await act(async () => {
      expect(await hook.result.current.sendCode(TEST_PHONE)).toMatchObject({
        ok: false,
        waitSeconds: 42,
      });
    });
    expect(hook.result.current.codeSentAt(TEST_PHONE)).toBeNull();
  });

  it('forgets a code once it has signed the person in', async () => {
    const { hook } = await auth();
    await act(async () => {
      await hook.result.current.sendCode(TEST_PHONE);
      await hook.result.current.verifyCode(TEST_PHONE, '482913');
    });
    expect(hook.result.current.codeSentAt(TEST_PHONE)).toBeNull();
  });
});

describe('waiting for a new code', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  async function phoneScreen(fake: ReturnType<typeof fakeSupabase>, number = '3000000001') {
    await render(
      <AuthProvider client={fake.client}>
        <SignInPhoneScreen />
      </AuthProvider>,
    );
    await fireEvent.changeText(screen.getByTestId('phone-input'), number);
    await fireEvent.press(screen.getByTestId('send-code'));
  }

  it('phone screen: a second tap within a minute opens the code screen without asking', async () => {
    const fake = fakeSupabase();
    const sentAt = Date.now();
    await phoneScreen(fake);
    await pass(18);
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(fake.auth.signInWithOtp).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pathname: '/sign-in/code',
        params: expect.objectContaining({ phone: TEST_PHONE, sentAt: String(sentAt) }),
      }),
    );
    await pass(42);
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(fake.auth.signInWithOtp).toHaveBeenCalledTimes(2);
  });

  it('phone screen: a refusal disables Send code and counts down to 0', async () => {
    const fake = fakeSupabase({ sendError: tooSoon(42) });
    await phoneScreen(fake);
    expect(screen.getByTestId('send-code')).toBeDisabled();
    expect(screen.getByText('You can ask for a new code in 0:42')).toBeOnTheScreen();
    expect(screen.queryByText(authCopy.tooMany)).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await pass(1);
    expect(screen.getByText('You can ask for a new code in 0:41')).toBeOnTheScreen();
    await pass(40);
    expect(screen.getByText('You can ask for a new code in 0:01')).toBeOnTheScreen();
    expect(screen.getByTestId('send-code')).toBeDisabled();
    await pass(1);
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    expect(screen.getByTestId('send-code')).toBeEnabled();
  });

  it('phone screen: the wait belongs to the number that was refused', async () => {
    const fake = fakeSupabase({ sendError: tooSoon(42) });
    await phoneScreen(fake);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '3000000002');
    expect(screen.getByTestId('send-code')).toBeEnabled();
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    await pass(2);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '3000000001');
    expect(screen.getByTestId('send-code')).toBeDisabled();
    expect(screen.getByText('You can ask for a new code in 0:40')).toBeOnTheScreen();
  });

  it('code screen: a refused new code counts down instead of an error', async () => {
    const fake = fakeSupabase({ sendError: tooSoon(42) });
    mockParams = { phone: TEST_PHONE, sentAt: String(Date.now() - 61_000) };
    await render(
      <AuthProvider client={fake.client}>
        <SignInCodeScreen />
      </AuthProvider>,
    );
    await fireEvent.press(screen.getByTestId('resend-code'));
    expect(screen.getByTestId('resend-code')).toBeDisabled();
    expect(screen.getByText('You can ask for a new code in 0:42')).toBeOnTheScreen();
    expect(screen.queryByText(authCopy.tooMany)).toBeNull();
    await pass(41);
    expect(screen.getByText('You can ask for a new code in 0:01')).toBeOnTheScreen();
    await pass(1);
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    expect(screen.getByTestId('resend-code')).toBeEnabled();
  });

  it('code screen: the countdown from the send time runs down to the button', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: String(Date.now() - 18_000) };
    await render(
      <AuthProvider client={fakeSupabase().client}>
        <SignInCodeScreen />
      </AuthProvider>,
    );
    expect(screen.getByText('Send a new code in 0:42')).toBeOnTheScreen();
    expect(screen.queryByTestId('resend-code')).toBeNull();
    await pass(42);
    expect(screen.getByTestId('resend-code')).toBeEnabled();
  });
});
