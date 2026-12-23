// The account has moved to another phone: the check-in and reward codes give way to a message, and
// only signing in again brings the account back here.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import CheckInScreen from '../src/app/check-in';
import RedeemScreen from '../src/app/redeem';
import { AuthProvider } from '../src/lib/auth';
import { accountMoved, clearStoredDevice, getStoredDevice } from '../src/lib/device';
import { setSecureItem } from '../src/lib/secureStorage';
import type { TypedSupabaseClient } from '../src/lib/supabase';
import { fakeSession, fakeSupabase, TEST_USER_ID } from '../testing/fakeSupabase';

const mockRouter = {
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/check-in',
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const DEVICE = 'd-old';
const TITLE = 'Your account is now used on another phone';

/** The server's answer about this phone's row. */
function server(answer: { data?: unknown; error?: unknown } | Error) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => {
      if (answer instanceof Error) throw answer;
      return { data: null, error: null, ...answer };
    },
  };
  return { from: () => query } as unknown as TypedSupabaseClient;
}
const replaced = server({ data: { revoked_at: '2026-12-20T09:00:00Z' } });

beforeEach(async () => {
  jest.clearAllMocks();
  await act(() => clearStoredDevice());
  await setSecureItem('caffe.device', JSON.stringify({ id: DEVICE, userId: TEST_USER_ID }));
  await setSecureItem('caffe.device.secret', 'JBSWY3DPEHPK3PXP');
});

it('knows a phone that has been replaced, and does not guess without an answer', async () => {
  expect(await accountMoved(server({ data: { revoked_at: null } }), DEVICE)).toBe(false);
  expect(await accountMoved(server(new Error('offline')), DEVICE)).toBe(false);
  expect(await accountMoved(server({ error: { code: '500' } }), DEVICE)).toBe(false);
  expect(await accountMoved(replaced, DEVICE)).toBe(true);
  expect(await accountMoved(server(new Error('offline')), DEVICE)).toBe(true);
});

it.each([
  ['check-in', CheckInScreen, { cafe: 'c-1' }, '/check-in?cafe=c-1'],
  ['reward', RedeemScreen, { cafe: 'c-1', reward: 'r-1' }, '/redeem?cafe=c-1&reward=r-1'],
])(
  'says so in place of the %s code, and signs in again on request',
  async (_, Screen, params, next) => {
    mockParams = params;
    await accountMoved(replaced, DEVICE);
    const fake = fakeSupabase({ session: fakeSession() });
    await render(
      <AuthProvider client={fake.client}>
        <Screen />
      </AuthProvider>,
    );
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Not now'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    // Nothing was registered by itself.
    expect(fake.rpc).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Sign in again'));
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith(`/sign-in?next=${encodeURIComponent(next)}`),
    );
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(await getStoredDevice()).toBeNull();
    // Still there while the sign-in screen comes, not Home for a moment.
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
  },
);
