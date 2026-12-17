// S1 step 1: the sign-in boards (canvas 1a to 1d) in each state, and the preview page. Their
// animations are in motion.test.tsx.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import PreviewScreen from '../src/app/preview';
import SignInCodeScreen from '../src/app/sign-in/code';
import SignInLandingScreen from '../src/app/sign-in/landing';
import SignInPhoneScreen from '../src/app/sign-in/index';
import SignInWelcomeScreen from '../src/app/sign-in/welcome';
import { currentWorld } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { colors } from '../src/theme/colors';
import { fakeSupabase, TEST_PHONE } from '../testing/fakeSupabase';
import { HIRA_INVITE } from '../testing/world';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/somewhere',
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: string }) =>
      createElement('Redirect', { testID: 'redirect', href }),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const mockGetAppEnv = jest.mocked(getAppEnv);
const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

beforeEach(() => {
  jest.clearAllMocks();
  secureStoreReset();
  mockParams = {};
  mockGetAppEnv.mockReturnValue('staging');
});

function withAuth(screenElement: React.ReactElement, fake = fakeSupabase()) {
  return render(<AuthProvider client={fake.client}>{screenElement}</AuthProvider>);
}

/** Moves the clock and its timers on. */
async function pass(seconds: number) {
  await act(async () => {
    jest.advanceTimersByTime(seconds * 1000);
  });
}

const redirectTarget = () => screen.getByTestId('redirect').props.href;

describe('1a SMS landing', () => {
  beforeEach(() => {
    mockParams = { invite: HIRA_INVITE };
  });

  it('says which café gave the card', async () => {
    await withAuth(<SignInLandingScreen />);
    expect(await screen.findByText('Grove Coffee gave you a punch card')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Sign in with your mobile number to open your punch card. Your first punch from today's visit is already on it.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('invite-art', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('goes on to the real phone sign-in with the invite', async () => {
    await withAuth(<SignInLandingScreen />);
    await fireEvent.press(await screen.findByTestId('landing-continue'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/sign-in',
      params: { invite: HIRA_INVITE },
    });
  });

  it('marks the Terms and Privacy policy links as placeholders, with 48 tall targets', async () => {
    await withAuth(<SignInLandingScreen />);
    const terms = await screen.findByTestId('legal-terms');
    expect(terms).toHaveStyle({ minHeight: 48 });
    expect(screen.getByTestId('legal-privacy')).toHaveStyle({ minHeight: 48 });
    expect(screen.queryByTestId('legal-note')).toBeNull();
    await fireEvent.press(terms);
    expect(screen.getByText('Placeholder: the Terms are not written yet.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('legal-privacy'));
    expect(
      screen.getByText('Placeholder: the Privacy policy is not written yet.'),
    ).toBeOnTheScreen();
  });

  it('goes to plain sign-in without an invite', async () => {
    mockParams = {};
    await withAuth(<SignInLandingScreen />);
    await waitFor(() => expect(redirectTarget()).toBe('/sign-in'));
  });

  it('shows no invented café in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await withAuth(<SignInLandingScreen />);
    await waitFor(() => expect(redirectTarget()).toBe('/sign-in'));
    expect(screen.queryByText(/Grove/)).toBeNull();
  });
});

describe('1b phone number', () => {
  afterEach(() => jest.useRealTimers());

  it('names the café when it came from an invite', async () => {
    mockParams = { invite: HIRA_INVITE };
    await withAuth(<SignInPhoneScreen />);
    expect(
      await screen.findByText(
        'Use the number you gave at Grove Coffee. We will send a 6-digit code by WhatsApp or SMS.',
      ),
    ).toBeOnTheScreen();
  });

  it('takes the invite on to the code screen', async () => {
    mockParams = { invite: HIRA_INVITE };
    const fake = fakeSupabase();
    await withAuth(<SignInPhoneScreen />, fake);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '3000000001');
    await fireEvent.press(screen.getByTestId('send-code'));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/sign-in/code',
          params: expect.objectContaining({ phone: TEST_PHONE, invite: HIRA_INVITE }),
        }),
      ),
    );
  });

  it('asked too soon (preview): Send code is off and the wait is in red', async () => {
    jest.useFakeTimers();
    mockParams = { preview: 'tooSoon' };
    const fake = fakeSupabase();
    await withAuth(<SignInPhoneScreen />, fake);
    expect(screen.getByTestId('phone-input').props.value).toBe('300 0000002');
    expect(screen.getByTestId('send-code')).toBeDisabled();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText('You can ask for a new code in 0:42')).toHaveStyle({
      color: colors.danger,
    });
    expect(fake.auth.signInWithOtp).not.toHaveBeenCalled();
    await pass(42);
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    expect(screen.getByTestId('send-code')).toBeEnabled();
  });

  it('ignores the preview state in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    mockParams = { preview: 'tooSoon' };
    await withAuth(<SignInPhoneScreen />);
    expect(screen.getByTestId('phone-input').props.value).toBe('');
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    expect(screen.getByTestId('send-code')).toBeEnabled();
  });
});

describe('1c code', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const sentAgo = (seconds: number) => String(Date.now() - seconds * 1000);
  const helper = 'The code fills in by itself when it arrives.';

  it('counting down: the time on its own white line, no button yet', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(18) };
    await withAuth(<SignInCodeScreen />);
    expect(screen.getByText('Send a new code in 0:42')).toHaveStyle({ color: colors.text });
    expect(screen.queryByTestId('resend-code')).toBeNull();
    expect(screen.getByText(helper)).toBeOnTheScreen();
  });

  it('countdown over: the button replaces the line', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(61) };
    await withAuth(<SignInCodeScreen />);
    expect(screen.getByTestId('resend-code')).toBeEnabled();
    expect(screen.queryByTestId('resend-countdown')).toBeNull();
    expect(screen.queryByTestId('resend-wait')).toBeNull();
    expect(screen.getByText(helper)).toBeOnTheScreen();
  });

  it('asked too soon (preview): the button is off with the red wait under it', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(61), preview: 'tooSoon' };
    const fake = fakeSupabase();
    await withAuth(<SignInCodeScreen />, fake);
    expect(screen.getByTestId('resend-code')).toBeDisabled();
    expect(screen.getByText('You can ask for a new code in 0:42')).toHaveStyle({
      color: colors.danger,
    });
    expect(fake.auth.signInWithOtp).not.toHaveBeenCalled();
    await pass(42);
    expect(screen.getByTestId('resend-code')).toBeEnabled();
  });

  it('ignores the preview state in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(61), preview: 'tooSoon' };
    await withAuth(<SignInCodeScreen />);
    expect(screen.getByTestId('resend-code')).toBeEnabled();
    expect(screen.queryByTestId('resend-wait')).toBeNull();
  });

  it('keeps the number on one line', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(18) };
    await withAuth(<SignInCodeScreen />);
    expect(screen.getByText('+92 300 0000001').props.children).toBe('+92\u00a0300\u00a00000001');
  });

  it('from an invite, signing in asks the name, carrying the invite to the new card', async () => {
    mockParams = { phone: TEST_PHONE, sentAt: sentAgo(1), invite: HIRA_INVITE };
    await withAuth(<SignInCodeScreen />);
    await fireEvent.changeText(screen.getByTestId('code-input'), '123456');
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/sign-in/name',
      params: { invite: HIRA_INVITE },
    });
  });
});

describe('1d welcome', () => {
  beforeEach(() => {
    mockParams = { invite: HIRA_INVITE };
  });

  it('shows the new card, one punch on it, and the XP apart from it', async () => {
    await withAuth(<SignInWelcomeScreen />);
    expect(await screen.findByText('Your Grove Coffee card is ready.')).toBeOnTheScreen();
    expect(screen.getByText('1 punch already added.')).toHaveStyle({ color: colors.pink });
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText('1 of 6 punches', hidden)).toHaveStyle({ color: colors.pink });
    // One punched, the next ringed, and no drink names.
    expect(screen.getAllByTestId('cup-punched', hidden)).toHaveLength(1);
    expect(screen.getAllByTestId('cup-next', hidden)).toHaveLength(1);
    // Four still to come, and the full cup under the punch as it lands.
    expect(screen.getAllByTestId('cup-waiting', hidden)).toHaveLength(5);
    // Two rows of three, as the board draws them.
    expect(screen.getAllByTestId('cup-row', hidden)).toHaveLength(2);
    expect(screen.queryByText('Any drink', hidden)).toBeNull();
    // The line under the cups says what is left, and reads the count with it, once.
    expect(screen.getByText('5 more for your reward')).toHaveStyle({ color: colors.pink });
    expect(screen.getByLabelText('1 of 6 punches, 5 more for your reward')).toBeOnTheScreen();
    expect(screen.queryByText('1 of 6 punches')).toBeNull();
    expect(screen.getByText('6 punches = 1 standard drink')).toBeOnTheScreen();
    // 10 for the drink and 40 for a first visit to a new café.
    expect(screen.getByText('+50 XP')).toHaveStyle({ color: colors.cyan });
  });

  it('opens the card in Wallet, and cafés nearby on Explore', async () => {
    await withAuth(<SignInWelcomeScreen />);
    await fireEvent.press(await screen.findByTestId('open-card'));
    // The first day's wallet, where this is the only card (canvas 8b).
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/wallet/grove-coffee');
    await fireEvent.press(screen.getByTestId('explore-cafes'));
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2);
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/explore');
  });

  it('goes home without an invite, and in production', async () => {
    mockParams = {};
    const view = await withAuth(<SignInWelcomeScreen />);
    await waitFor(() => expect(redirectTarget()).toBe('/'));
    await view.unmount();

    mockGetAppEnv.mockReturnValue('prod');
    mockParams = { invite: HIRA_INVITE };
    await withAuth(<SignInWelcomeScreen />);
    await waitFor(() => expect(redirectTarget()).toBe('/'));
    expect(screen.queryByText(/Grove/)).toBeNull();
  });
});

describe('preview page', () => {
  afterEach(() => jest.useRealTimers());

  const labels = [
    '6.1 Landing from the WhatsApp link',
    '6.2 Phone number, from the invite',
    '6.8 Invite link from Margin Notes',
    '6.9 Phone number, from Check in on the map',
    '6.10 Your name, then the card',
    '6.3 Phone number, asked too soon',
    '6.4 Code, counting down',
    '6.5 Code, countdown over',
    '6.6 Code, asked too soon',
    '6.7 Welcome, card ready',
  ];

  it('lists every sign-in screen and state', async () => {
    await render(<PreviewScreen />);
    for (const label of labels)
      expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  });

  it('opens the code states with a send time that shows them', async () => {
    jest.useFakeTimers();
    await render(<PreviewScreen />);
    const opened = async (label: string) => {
      const calls = mockRouter.push.mock.calls.length;
      await fireEvent.press(screen.getByRole('button', { name: label }));
      await act(async () => {});
      expect(mockRouter.push).toHaveBeenCalledTimes(calls + 1);
      return mockRouter.push.mock.calls.at(-1)![0];
    };

    const counting = await opened('6.4 Code, counting down');
    expect(Date.now() - Number(counting.params.sentAt)).toBe(18_000);
    const over = await opened('6.5 Code, countdown over');
    expect(Date.now() - Number(over.params.sentAt)).toBeGreaterThan(60_000);
    expect(over.params.preview).toBeUndefined();
    const refused = await opened('6.6 Code, asked too soon');
    expect(refused.params.preview).toBe('tooSoon');
    // Only test numbers: nothing sent from a preview reaches a person.
    expect(refused.params.phone).toBe('+923000000012');
  });

  it('goes back to Home in each of its states, not to a second copy', async () => {
    await render(<PreviewScreen />);
    const states = [
      ['7.1 Home, a returning customer', 'ayesha', 'cafe'],
      ['7.2 Home, the first day', 'hira', 'cafe'],
      ['7.1 Home, not near a café', 'ayesha', 'spot'],
    ];
    for (const [i, [label, userId, place]] of states.entries()) {
      await fireEvent.press(screen.getByRole('button', { name: label }));
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(i + 1));
      expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/');
      expect(currentWorld()).toMatchObject({
        auth: { session: { userId } },
        place: { location: { kind: place } },
      });
    }
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Component gallery' })).toBeOnTheScreen();
  });

  it('is not there in production', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await render(<PreviewScreen />);
    expect(redirectTarget()).toBe('/');
    expect(screen.queryByText(/Sign in/)).toBeNull();
  });
});
