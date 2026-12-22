import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text } from 'react-native';

import CounterScreen from '../src/app/counter';
import CounterSetupScreen from '../src/app/counter-setup';
import ProfileScreen from '../src/app/profile';
import { nextPin, PinDots, PinPad } from '../src/components/PinPad';
import { AuthProvider } from '../src/lib/auth';
import {
  blockEnds,
  counterCopy,
  getCounterConfig,
  saveCounterConfig,
  type CounterConfig,
} from '../src/lib/counter';
import { getAppEnv } from '../src/lib/appEnv';
import { parseCafeLook } from '../src/lib/cafeIcon';
import {
  CounterGate,
  CounterProvider,
  counterRedirect,
  previewBarShows,
  useCounter,
  type CounterMode,
} from '../src/lib/counterMode';
import { SHIFT_MS } from '../src/lib/counterShift';
import { haptics } from '../src/lib/haptics';
import { COUNTER_IDLE_MS, useIdleLock } from '../src/lib/useIdleLock';
import {
  fakeSession,
  fakeSupabase,
  type FakeOptions,
  type RpcAnswer,
} from '../testing/fakeSupabase';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  dismissAll: jest.fn(),
  canDismiss: jest.fn(() => false),
  canGoBack: jest.fn(() => true),
};
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

let mockPathname = '/';
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
  useLocalSearchParams: () => ({}),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

// Invented café and staff. Never real businesses or people.
const CONFIG: CounterConfig = {
  deviceId: 'cd000000-0000-4000-8000-000000000001',
  secret: 'a'.repeat(64),
  cafeId: 'c0000000-0000-4000-8000-000000000001',
  cafeName: 'Larkspur Coffee',
};
const BILAL = 'f0000000-0000-4000-8000-000000000002';
const HINA = 'f0000000-0000-4000-8000-000000000001';
const STAFF = {
  cafe_name: 'Larkspur Coffee',
  staff: [
    { id: BILAL, display_name: 'Bilal', role: 'barista' },
    { id: HINA, display_name: 'Hina', role: 'owner' },
  ],
};
const TOKEN = 'b'.repeat(64);
const SCAN_HEADING = "Scan the customer's code";

beforeEach(() => {
  jest.clearAllMocks();
  secureStoreReset();
  mockPathname = '/';
  mockEnv.mockReturnValue('staging');
});

afterEach(() => {
  jest.useRealTimers();
});

function ModeProbe() {
  const { mode } = useCounter();
  return <Text testID="mode">{mode}</Text>;
}

async function renderWithCounter(ui: ReactNode, options: FakeOptions = {}) {
  const fake = fakeSupabase(options);
  await render(
    <AuthProvider client={fake.client}>
      <CounterProvider>
        {ui}
        <ModeProbe />
      </CounterProvider>
    </AuthProvider>,
  );
  return fake;
}

/** A counter phone with the staff list above and these unlock answers, in order. */
function counterRpcs(unlocks: RpcAnswer[] = []): NonNullable<FakeOptions['rpcs']> {
  const queue = [...unlocks];
  return {
    counter_staff: () => ({ data: STAFF }),
    counter_unlock: () => queue.shift() ?? { data: [], error: null },
    counter_lock: () => ({ data: true }),
  };
}

const ok = { data: [{ status: 'ok', shift_token: TOKEN, expires_at: '2026-12-14T08:00:00Z' }] };

async function enterPin(pin: string) {
  for (const digit of pin) await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
}

// ---------------------------------------------------------------------------
describe('PIN pad', () => {
  it('adds digits up to four, deletes the last and ignores anything else', async () => {
    expect(nextPin('', '1')).toBe('1');
    expect(nextPin('123', '4')).toBe('1234');
    expect(nextPin('1234', '5')).toBe('1234');
    expect(nextPin('12', 'delete')).toBe('1');
    expect(nextPin('', 'delete')).toBe('');
    expect(nextPin('1', 'x')).toBe('1');
  });

  function Controlled({ disabled = false }: { disabled?: boolean }) {
    const [value, setValue] = useState('');
    return (
      <>
        <PinDots testID="pin-pad-dots" label="PIN for Bilal" value={value} />
        <PinPad testID="pin-pad" value={value} onChange={setValue} disabled={disabled} />
        <Text testID="value">{value}</Text>
      </>
    );
  }

  it('fills the dots as keys are pressed, never showing the digits', async () => {
    await render(<Controlled />);
    await fireEvent.press(screen.getByTestId('pin-pad-4'));
    await fireEvent.press(screen.getByTestId('pin-pad-2'));
    expect(screen.getByTestId('value')).toHaveTextContent('42');
    expect(screen.getByLabelText('PIN for Bilal, 2 of 4 digits entered')).toBeOnTheScreen();
    expect(within(screen.getByTestId('pin-pad-dots')).queryByText(/\d/)).toBeNull();
    await fireEvent.press(screen.getByTestId('pin-pad-delete'));
    expect(screen.getByTestId('value')).toHaveTextContent('4');
  });

  it('has staff-size keys of at least 56', async () => {
    await render(<Controlled />);
    for (const key of ['0', '1', '9', 'delete']) {
      const style = StyleSheet.flatten(screen.getByTestId(`pin-pad-${key}`).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(56);
    }
    expect(screen.getByRole('button', { name: 'Delete' })).toBeOnTheScreen();
  });

  it('ignores presses while disabled', async () => {
    await render(<Controlled disabled />);
    await fireEvent.press(screen.getByTestId('pin-pad-1'));
    expect(screen.getByTestId('value')).toHaveTextContent('');
  });
});

// ---------------------------------------------------------------------------
describe('idle lock', () => {
  it('locks after 10 minutes without a touch, not before', async () => {
    jest.useFakeTimers();
    const onIdle = jest.fn();
    await renderHook(() => useIdleLock({ active: true, onIdle }));
    await act(async () => {
      jest.advanceTimersByTime(COUNTER_IDLE_MS - 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('starts the 10 minutes again at every touch', async () => {
    jest.useFakeTimers();
    const onIdle = jest.fn();
    const { result } = await renderHook(() => useIdleLock({ active: true, onIdle }));
    await act(async () => {
      jest.advanceTimersByTime(9 * 60_000);
    });
    await act(async () => {
      result.current();
    });
    await act(async () => {
      jest.advanceTimersByTime(9 * 60_000);
    });
    expect(onIdle).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('does nothing while inactive, and stops when it becomes inactive', async () => {
    jest.useFakeTimers();
    const onIdle = jest.fn();
    const { rerender } = await renderHook(
      ({ active }: { active: boolean }) => useIdleLock({ active, onIdle }),
      { initialProps: { active: false } },
    );
    await act(async () => {
      jest.advanceTimersByTime(COUNTER_IDLE_MS * 2);
    });
    expect(onIdle).not.toHaveBeenCalled();
    await rerender({ active: true });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    await rerender({ active: false });
    await act(async () => {
      jest.advanceTimersByTime(COUNTER_IDLE_MS * 2);
    });
    expect(onIdle).not.toHaveBeenCalled();
  });

  it('locks at once on coming back after 10 minutes in the background', async () => {
    jest.useFakeTimers();
    const onIdle = jest.fn();
    await renderHook(() => useIdleLock({ active: true, onIdle }));
    // React Native's Jest set-up mocks AppState; take the listener the hook added.
    const listeners = (AppState.addEventListener as jest.Mock).mock.calls
      .filter(([type]) => type === 'change')
      .map(([, listener]) => listener as (state: string) => void);
    expect(listeners).toHaveLength(1);
    // Timers do not run in the background; only the clock moves.
    await act(async () => {
      jest.setSystemTime(Date.now() + COUNTER_IDLE_MS + 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();
    await act(async () => {
      listeners.forEach((listener) => listener('active'));
    });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
describe('counter mode routing', () => {
  it.each<[string, CounterMode, string | null]>([
    ['/', 'loading', null],
    ['/counter', 'loading', null],
    ['/', 'on', '/counter'],
    ['/profile', 'on', '/counter'],
    ['/counter-setup', 'on', '/counter'],
    ['/preview', 'on', null],
    ['/gallery', 'on', null],
    ['/previews', 'on', '/counter'],
    ['/counter', 'on', null],
    ['/sign-in', 'on', null],
    ['/sign-in/code', 'on', null],
    ['/counter', 'off', '/'],
    ['/counter-setup', 'off', null],
    ['/', 'off', null],
    ['/profile', 'off', null],
    ['/counter', 'ended', null],
    ['/', 'ended', null],
  ])('%s in mode %s goes to %s', (pathname, mode, target) => {
    expect(counterRedirect(pathname, mode)).toBe(target);
  });

  it('refuses the preview page and the gallery in a production build', () => {
    mockEnv.mockReturnValue('prod');
    expect(counterRedirect('/preview', 'on')).toBe('/counter');
    expect(counterRedirect('/gallery', 'on')).toBe('/counter');
    expect(counterRedirect('/sign-in', 'on')).toBeNull();
    for (const mode of ['on', 'ended'] as const) {
      expect(previewBarShows('/counter', mode)).toBe(false);
      expect(previewBarShows('/sign-in', mode)).toBe(false);
    }
  });

  it('opens the counter screen on launch when the phone is a counter', async () => {
    await saveCounterConfig(CONFIG);
    mockPathname = '/';
    mockRouter.canDismiss.mockReturnValueOnce(true);
    await renderWithCounter(<CounterGate />);
    expect(screen.getByTestId('counter-gate-cover')).toBeOnTheScreen();
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/counter'));
    expect(mockRouter.dismissAll).toHaveBeenCalled();
  });

  it('leaves the counter screen when the phone is not a counter', async () => {
    mockPathname = '/counter';
    await renderWithCounter(<CounterGate />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
  });

  it('stays out of the way on a normal phone', async () => {
    mockPathname = '/profile';
    await renderWithCounter(<CounterGate />);
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('off'));
    expect(screen.queryByTestId('counter-gate-cover')).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe('counter screen', () => {
  beforeEach(async () => {
    await saveCounterConfig(CONFIG);
    mockPathname = '/counter';
  });

  it('shows the staff band and the name list, owners marked', async () => {
    await renderWithCounter(<CounterScreen />, { rpcs: counterRpcs() });
    expect(await screen.findByText('Bilal')).toBeOnTheScreen();
    expect(screen.getByText('Staff mode · Larkspur Coffee')).toBeOnTheScreen();
    expect(screen.getByLabelText('Hina, owner')).toBeOnTheScreen();
    const row = StyleSheet.flatten(screen.getByTestId(`counter-name-${BILAL}`).props.style);
    expect(row.minHeight).toBeGreaterThanOrEqual(56);
    // The café's own building sits beside the headline (15.6).
    expect(
      screen.getByTestId('counter-cafe-icon', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it("reads the café's look from the name list, and nothing it does not know", () => {
    expect(parseCafeLook({ building: 'kiosk', paint: 'denim' })).toEqual({
      building: 'kiosk',
      paint: 'denim',
    });
    expect(parseCafeLook({ building: 'castle', paint: 'denim' })).toBeNull();
    expect(parseCafeLook({ building: 'kiosk', paint: 'purple' })).toBeNull();
    expect(parseCafeLook(null)).toBeNull();
    expect(parseCafeLook('kiosk')).toBeNull();
  });

  it('refuses a wrong PIN, then opens a shift and ends it', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      rpcs: counterRpcs([{ data: [{ status: 'wrong_pin', attempts_left: 4 }] }, ok]),
    });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('9999');
    expect(await screen.findByText(counterCopy.wrongPin(4))).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('counter_unlock', {
      p_counter_secret: CONFIG.secret,
      p_staff_id: BILAL,
      p_pin: '9999',
    });

    await enterPin('1111');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();

    expect(screen.getByLabelText('Bilal on shift')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-end-shift'));
    expect(await screen.findByText(counterCopy.shiftEnded)).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('counter_lock', { p_shift_token: TOKEN });
    expect(await screen.findByText('Bilal')).toBeOnTheScreen();
  });

  it('locks back to the name list after 10 minutes idle on a shift', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const fake = await renderWithCounter(<CounterScreen />, { rpcs: counterRpcs([ok]) });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('1111');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(COUNTER_IDLE_MS - 60_000);
    });
    // A touch a minute before the lock starts the 10 minutes again.
    await fireEvent(screen.getByTestId('counter'), 'touchStart');
    await act(async () => {
      jest.advanceTimersByTime(2 * 60_000);
    });
    expect(screen.getByText(SCAN_HEADING)).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(COUNTER_IDLE_MS);
    });

    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('counter_lock', { p_shift_token: TOKEN });
  });

  it('locks the pad while that person is blocked, counts down, and gives it back', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const lockedUntil = new Date(Date.now() + 5 * 60_000).toISOString();
    const fake = await renderWithCounter(<CounterScreen />, {
      rpcs: counterRpcs([
        { data: [{ status: 'locked', locked_until: lockedUntil, attempts_left: 0 }] },
        ok,
      ]),
    });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('0000');
    expect(
      await screen.findByText('Too many wrong PINs. Try again in 5 minutes.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('pin-pad-1')).toBeDisabled();
    const unlocks = () => fake.rpc.mock.calls.filter(([name]) => name === 'counter_unlock').length;
    await enterPin('1111');
    expect(unlocks()).toBe(1);

    // It is Bilal's block: Hina's pad works, and coming back to Bilal still shows it.
    await fireEvent.press(screen.getByTestId('counter-back-to-names'));
    await fireEvent.press(screen.getByTestId(`counter-name-${HINA}`));
    expect(screen.getByTestId('pin-pad-1')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('counter-back'));
    await act(async () => {
      jest.advanceTimersByTime(2 * 60_000);
    });
    await fireEvent.press(screen.getByTestId(`counter-name-${BILAL}`));
    expect(screen.getByText('Too many wrong PINs. Try again in 3 minutes.')).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(3 * 60_000 + 1000);
    });
    expect(screen.queryByTestId('counter-pin-blocked')).toBeNull();
    await enterPin('1111');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
  });

  it('never shows a block as longer than five minutes, or as nothing, when the clocks differ', () => {
    const now = Date.parse('2026-12-15T12:00:00Z');
    const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
    expect(blockEnds(at(4), now)).toBe(now + 4 * 60_000);
    expect(blockEnds(at(90), now)).toBe(now + 5 * 60_000);
    expect(blockEnds(at(-90), now)).toBeGreaterThan(now);
    expect(blockEnds('', now)).toBeGreaterThan(now);
  });

  it('says when no PIN is set, with no pad to type on', async () => {
    await renderWithCounter(<CounterScreen />, {
      rpcs: counterRpcs([{ data: [{ status: 'no_pin' }] }]),
    });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('0000');
    expect(await screen.findByText(counterCopy.noPin)).toBeOnTheScreen();
    expect(screen.queryByTestId('pin-pad')).toBeNull();
    await fireEvent.press(screen.getByTestId('counter-back-to-names'));
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
  });

  it('gives a warning haptic for a wrong PIN and a block, and none for the right one', async () => {
    const warning = jest.spyOn(haptics, 'warning').mockImplementation(() => {});
    const lockedUntil = new Date(Date.now() + 5 * 60_000).toISOString();
    await renderWithCounter(<CounterScreen />, {
      rpcs: counterRpcs([
        { data: [{ status: 'wrong_pin', attempts_left: 1 }] },
        { data: [{ status: 'locked', locked_until: lockedUntil, attempts_left: 0 }] },
      ]),
    });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('0000');
    expect(await screen.findByText(counterCopy.wrongPin(1))).toBeOnTheScreen();
    expect(warning).toHaveBeenCalledTimes(1);
    await enterPin('0000');
    expect(await screen.findByTestId('counter-pin-blocked')).toBeOnTheScreen();
    expect(warning).toHaveBeenCalledTimes(2);
    warning.mockRestore();
  });

  it('lists owners first, then the order the server gives', async () => {
    await renderWithCounter(<CounterScreen />, { rpcs: counterRpcs() });
    await screen.findByText('Bilal');
    const names = screen
      .getAllByRole('button')
      .map((button) => button.props.testID as string | undefined)
      .filter((id) => id?.startsWith('counter-name-'));
    expect(names).toEqual([`counter-name-${HINA}`, `counter-name-${BILAL}`]);
  });

  it('ends a shift after 12 hours, however recent the last touch', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const fake = await renderWithCounter(<CounterScreen />, { rpcs: counterRpcs([ok]) });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('1111');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
    for (let passed = 0; passed < SHIFT_MS; passed += 5 * 60_000) {
      expect(screen.getByText(SCAN_HEADING)).toBeOnTheScreen();
      await fireEvent(screen.getByTestId('counter'), 'touchStart');
      await act(async () => {
        jest.advanceTimersByTime(5 * 60_000);
      });
    }
    expect(await screen.findByText(counterCopy.shiftEnded)).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('counter_lock', { p_shift_token: TOKEN });
  });

  it('goes back to the list when the person was removed from the staff', async () => {
    await renderWithCounter(<CounterScreen />, {
      rpcs: counterRpcs([{ error: { code: 'CF002', message: 'not on staff' } }]),
    });
    await fireEvent.press(await screen.findByText('Bilal'));
    await enterPin('1111');
    expect(await screen.findByText(counterCopy.notStaff)).toBeOnTheScreen();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
  });

  it('tells the phone it was turned off, then leaves counter mode', async () => {
    await renderWithCounter(<CounterScreen />, {
      rpcs: { counter_staff: () => ({ error: { code: 'CF001', message: 'not a counter' } }) },
    });
    expect(await screen.findByText('This phone is no longer the counter')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-revoked-continue'));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('off'));
    expect(await getCounterConfig()).toBeNull();
  });

  it('sends someone who wants to turn counter mode off to sign in as an owner', async () => {
    await renderWithCounter(<CounterScreen />, { rpcs: counterRpcs() });
    await fireEvent.press(await screen.findByTestId('counter-turn-off'));
    expect(screen.getByText(/Only an owner of Larkspur Coffee/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-owner-sign-in'));
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
  });

  it('goes from a phone that was turned off to sign-in, over Home', async () => {
    await renderWithCounter(
      <>
        <CounterScreen />
        <CounterGate />
      </>,
      { rpcs: { counter_staff: () => ({ error: { code: 'CF001', message: 'not a counter' } }) } },
    );
    await fireEvent.press(await screen.findByTestId('counter-revoked-continue'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
  });

  it('lets a signed-in owner turn counter mode off, then signs them out and says so', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      session: fakeSession(),
      rpcs: {
        ...counterRpcs(),
        is_owner_at: () => ({ data: true }),
        revoke_counter_device: () => ({}),
      },
    });
    await fireEvent.press(await screen.findByTestId('counter-confirm-turn-off'));
    expect(await screen.findByText('You turned off counter mode')).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('revoke_counter_device', {
      p_counter_device_id: CONFIG.deviceId,
    });
    expect(fake.auth.signOut).toHaveBeenCalled();
    expect(await getCounterConfig()).toBeNull();
    await fireEvent.press(screen.getByTestId('counter-ended-home'));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('off'));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('lets the owner try again when the phone cannot forget its set-up', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      session: fakeSession(),
      rpcs: {
        ...counterRpcs(),
        is_owner_at: () => ({ data: true }),
        revoke_counter_device: () => ({ data: null }),
      },
    });
    const forget = jest
      .spyOn(SecureStore, 'deleteItemAsync')
      .mockRejectedValueOnce(new Error('keystore'));
    await fireEvent.press(await screen.findByTestId('counter-confirm-turn-off'));
    expect(await screen.findByText(counterCopy.other)).toBeOnTheScreen();
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('counter-confirm-turn-off'));
    expect(await screen.findByText('You turned off counter mode')).toBeOnTheScreen();
    expect(fake.auth.signOut).toHaveBeenCalled();
    forget.mockRestore();
  });

  it('keeps counter mode, and the owner signed in, when turning it off fails', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      session: fakeSession(),
      rpcs: {
        ...counterRpcs(),
        is_owner_at: () => ({ data: true }),
        revoke_counter_device: () => ({ error: { code: '', message: 'fetch failed' } }),
      },
    });
    await fireEvent.press(await screen.findByTestId('counter-confirm-turn-off'));
    expect(await screen.findByText(counterCopy.network)).toBeOnTheScreen();
    expect(screen.getByTestId('mode')).toHaveTextContent('on');
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    expect(await getCounterConfig()).toEqual(CONFIG);
  });

  it('signs out anyone else who signs in on the counter phone', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      session: fakeSession(),
      rpcs: { ...counterRpcs(), is_owner_at: () => ({ data: false }) },
    });
    expect(await screen.findByText('This account cannot turn off counter mode.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-keep'));
    await waitFor(() => expect(fake.auth.signOut).toHaveBeenCalled());
    expect(await screen.findByText('Bilal')).toBeOnTheScreen();
    expect(screen.getByTestId('mode')).toHaveTextContent('on');
  });
});

// ---------------------------------------------------------------------------
describe('setting up the counter', () => {
  const owner: FakeOptions = {
    session: fakeSession(),
    ownedCafes: [{ cafe_id: CONFIG.cafeId, cafes: { name: 'Larkspur Coffee' } }],
    rpcs: {
      register_counter_device: () => ({
        data: [{ counter_device_id: CONFIG.deviceId, counter_secret: CONFIG.secret }],
      }),
    },
  };

  it('shows owners the set-up card in Profile', async () => {
    mockPathname = '/profile';
    await renderWithCounter(<ProfileScreen />, owner);
    await fireEvent.press(await screen.findByText('Set up this phone as the counter'));
    expect(mockRouter.push).toHaveBeenCalledWith('/counter-setup');
  });

  it('shows no set-up card to people who own no café', async () => {
    mockPathname = '/profile';
    await renderWithCounter(<ProfileScreen />, { session: fakeSession() });
    expect(await screen.findByTestId('profile-name')).toBeOnTheScreen();
    expect(screen.queryByTestId('profile-counter')).toBeNull();
  });

  it('registers the phone, keeps the secret, signs the owner out and turns counter mode on', async () => {
    mockPathname = '/counter-setup';
    const fake = await renderWithCounter(<CounterSetupScreen />, owner);
    expect(await screen.findByText(/Baristas at Larkspur Coffee/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-setup-confirm-button'));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('on'));
    expect(fake.rpc).toHaveBeenCalledWith('register_counter_device', { p_cafe_id: CONFIG.cafeId });
    expect(fake.auth.signOut).toHaveBeenCalled();
    expect(await getCounterConfig()).toEqual(CONFIG);
  });

  it('stays signed in and says so when set-up fails', async () => {
    mockPathname = '/counter-setup';
    const fake = await renderWithCounter(<CounterSetupScreen />, {
      ...owner,
      rpcs: { register_counter_device: () => ({ error: { code: '42501', message: 'no' } }) },
    });
    await fireEvent.press(await screen.findByTestId('counter-setup-confirm-button'));
    expect(await screen.findByTestId('counter-setup-error')).toBeOnTheScreen();
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    expect(screen.getByTestId('mode')).toHaveTextContent('off');
  });

  it('tells someone who owns no café that only an owner can set up the counter', async () => {
    mockPathname = '/counter-setup';
    await renderWithCounter(<CounterSetupScreen />, { session: fakeSession() });
    expect(await screen.findByText('Only a café owner can do this')).toBeOnTheScreen();
  });
});
