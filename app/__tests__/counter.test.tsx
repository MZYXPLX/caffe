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
import { nextPin, PinDots, PinPad } from '../src/components/PinPad';
import { AuthProvider } from '../src/lib/auth';
import {
  blockEnds,
  counterCopy,
  getCounterConfig,
  saveCounterConfig,
  turnOffCopy,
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
    // Nobody signs in on the counter phone.
    ['/sign-in', 'on', '/counter'],
    ['/l/K7P48QMX2RTN', 'on', '/counter'],
    ['/counter', 'off', '/explore'],
    ['/counter-setup', 'off', null],
    ['/', 'off', null],
    ['/profile', 'off', null],
  ])('%s in mode %s goes to %s', (pathname, mode, target) => {
    expect(counterRedirect(pathname, mode)).toBe(target);
  });

  it('refuses the preview page and the gallery in a production build', () => {
    mockEnv.mockReturnValue('prod');
    expect(counterRedirect('/preview', 'on')).toBe('/counter');
    expect(counterRedirect('/gallery', 'on')).toBe('/counter');
    expect(previewBarShows('/counter', 'on')).toBe(false);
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
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/explore'));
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

  describe('turning counter mode off', () => {
    /** The turn-off page, with these answers to the PINs typed there, in order. */
    async function turnOffPage(answers: RpcAnswer[] = [], staff = STAFF.staff) {
      const queue = [...answers];
      const fake = await renderWithCounter(<CounterScreen />, {
        rpcs: {
          counter_staff: () => ({ data: { ...STAFF, staff } }),
          counter_turn_off: () => queue.shift() ?? { data: [], error: null },
        },
      });
      await fireEvent.press(await screen.findByTestId('counter-turn-off'));
      return fake;
    }
    const isStillTheCounter = async () => {
      expect(screen.getByTestId('mode')).toHaveTextContent('on');
      expect(await getCounterConfig()).toEqual(CONFIG);
    };

    it("asks the café's one owner for their PIN, then clears the phone and opens the map", async () => {
      const fake = await turnOffPage([
        { data: [{ status: 'wrong_pin', attempts_left: 4 }] },
        { data: [{ status: 'ok' }] },
      ]);
      expect(screen.getByText('Turn off counter mode')).toBeOnTheScreen();
      expect(screen.getByText('PIN for Hina')).toBeOnTheScreen();
      expect(screen.getByText(turnOffCopy.ownersOnly)).toBeOnTheScreen();
      expect(screen.getByText(turnOffCopy.otherWay)).toBeOnTheScreen();
      await enterPin('1111');
      expect(await screen.findByText(turnOffCopy.wrongPin(4))).toBeOnTheScreen();
      await isStillTheCounter();

      await enterPin('4242');
      await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('off'));
      expect(fake.rpc).toHaveBeenLastCalledWith('counter_turn_off', {
        p_counter_secret: CONFIG.secret,
        p_staff_id: HINA,
        p_pin: '4242',
      });
      expect(await getCounterConfig()).toBeNull();
      expect(fake.rpc).not.toHaveBeenCalledWith('counter_unlock', expect.anything());
    });

    it('opens the map, as for anybody who is signed out', async () => {
      await renderWithCounter(
        <>
          <CounterScreen />
          <CounterGate />
        </>,
        { rpcs: { ...counterRpcs(), counter_turn_off: () => ({ data: [{ status: 'ok' }] }) } },
      );
      await fireEvent.press(await screen.findByTestId('counter-turn-off'));
      await enterPin('4242');
      await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/explore'));
    });

    it('asks which owner when there are several, and never lists a barista', async () => {
      const omar = {
        id: 'f0000000-0000-4000-8000-000000000003',
        display_name: 'Omar',
        role: 'owner',
      };
      const fake = await turnOffPage([{ data: [{ status: 'ok' }] }], [...STAFF.staff, omar]);
      expect(screen.getByTestId('counter-turn-off-owners')).toBeOnTheScreen();
      expect(screen.getByLabelText('Hina, owner')).toBeOnTheScreen();
      expect(screen.queryByText('Bilal')).toBeNull();
      await fireEvent.press(screen.getByText('Omar'));
      expect(screen.getByText('PIN for Omar')).toBeOnTheScreen();
      // Back to the owners, then to everybody's names.
      await fireEvent.press(screen.getByTestId('counter-back'));
      await fireEvent.press(screen.getByTestId('counter-keep'));
      expect(await screen.findByText('Bilal')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('counter-turn-off'));
      await fireEvent.press(screen.getByText('Omar'));
      await enterPin('4242');
      await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('off'));
      expect(fake.rpc).toHaveBeenLastCalledWith(
        'counter_turn_off',
        expect.objectContaining({ p_staff_id: omar.id }),
      );
    });

    it.each<[string, RpcAnswer, string]>([
      ['no connection', { error: { code: '', message: 'fetch failed' } }, turnOffCopy.network],
      ['an answer it cannot read', { data: [] }, turnOffCopy.other],
      ['no PIN set for the owner', { data: [{ status: 'no_pin' }] }, turnOffCopy.noPin('Hina')],
    ])('changes nothing on the phone for %s, and says so', async (_, answer, words) => {
      await turnOffPage([answer]);
      await enterPin('4242');
      expect(await screen.findByText(words)).toBeOnTheScreen();
      await isStillTheCounter();
    });

    it('shows the same block as the start of a shift', async () => {
      const lockedUntil = new Date(Date.now() + 5 * 60_000).toISOString();
      await turnOffPage([
        { data: [{ status: 'locked', locked_until: lockedUntil, attempts_left: 0 }] },
      ]);
      await enterPin('0000');
      expect(await screen.findByTestId('counter-pin-blocked')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('counter-back-to-names'));
      await fireEvent.press(screen.getByTestId(`counter-name-${HINA}`));
      expect(screen.getByTestId('counter-pin-blocked')).toBeOnTheScreen();
      await isStillTheCounter();
    });

    it.each<[string, RpcAnswer, string]>([
      [
        'an owner who has left',
        { error: { code: 'CF002', message: 'not on staff' } },
        counterCopy.notStaff,
      ],
      ['somebody who is a barista now', { data: [{ status: 'not_owner' }] }, turnOffCopy.notOwner],
    ])('goes back to the names, read again, for %s', async (_, answer, words) => {
      const fake = await turnOffPage([answer]);
      await enterPin('4242');
      expect(await screen.findByText(words)).toBeOnTheScreen();
      expect(await screen.findByTestId('counter-names')).toBeOnTheScreen();
      expect(fake.rpc.mock.calls.filter(([name]) => name === 'counter_staff')).toHaveLength(2);
      await isStillTheCounter();
    });

    it('says it is no longer the counter when it was turned off from elsewhere', async () => {
      await turnOffPage([{ error: { code: 'CF001', message: 'not a counter' } }]);
      await enterPin('4242');
      expect(await screen.findByText('This phone is no longer the counter')).toBeOnTheScreen();
    });

    it('sends a café with no owner to the Commotion team', async () => {
      await turnOffPage([], [STAFF.staff[0]!]);
      expect(screen.getByText(turnOffCopy.noOwner('Larkspur Coffee'))).toBeOnTheScreen();
      expect(screen.queryByTestId('pin-pad')).toBeNull();
      await fireEvent.press(screen.getByTestId('counter-keep'));
      expect(await screen.findByText('Bilal')).toBeOnTheScreen();
    });

    it('tries the staff list again when it could not be read', async () => {
      let online = false;
      await renderWithCounter(<CounterScreen />, {
        rpcs: {
          counter_staff: () =>
            online ? { data: STAFF } : { error: { code: '', message: 'fetch failed' } },
        },
      });
      await screen.findByText(/^Could not load the staff list/);
      await fireEvent.press(screen.getByTestId('counter-turn-off'));
      expect(screen.getByText(/^Could not load the staff list/)).toBeOnTheScreen();
      online = true;
      await fireEvent.press(screen.getByText('Try again'));
      expect(await screen.findByText('PIN for Hina')).toBeOnTheScreen();
    });
  });

  it('signs out somebody an older version left signed in on the counter phone', async () => {
    const fake = await renderWithCounter(<CounterScreen />, {
      session: fakeSession(),
      rpcs: counterRpcs(),
    });
    await waitFor(() => expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' }));
    expect(await screen.findByText('Bilal')).toBeOnTheScreen();
    expect(screen.getByTestId('mode')).toHaveTextContent('on');
    // Their check-in code was never on this phone.
    expect(fake.rpc).not.toHaveBeenCalledWith('register_device', expect.anything());
  });
});

// ---------------------------------------------------------------------------
describe('setting up the counter', () => {
  const answers = (data: unknown, error: RpcAnswer['error'] = null): FakeOptions => ({
    rpcs: { use_counter_code: () => ({ data, error }) },
  });
  const done = answers({
    status: 'ok',
    counter_device_id: CONFIG.deviceId,
    counter_secret: CONFIG.secret,
    cafe_name: CONFIG.cafeName,
  });
  const type = async (code: string) => {
    await fireEvent.changeText(await screen.findByTestId('counter-setup-code'), code);
    await fireEvent.press(screen.getByTestId('counter-setup-button'));
  };
  beforeEach(() => {
    mockPathname = '/counter-setup';
  });

  it('takes the code with nobody signed in, keeps the secret and turns counter mode on', async () => {
    const fake = await renderWithCounter(<CounterSetupScreen />, done);
    expect(await screen.findByTestId('counter-setup-button')).toBeDisabled();
    await type('k7p4 8qmx');
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('on'));
    expect(fake.rpc).toHaveBeenCalledWith('use_counter_code', { p_code: 'K7P48QMX' });
    // The server names the café and sends no id for it.
    const { cafeId: _, ...kept } = CONFIG;
    expect(await getCounterConfig()).toEqual(kept);
  });

  it('warns whoever is signed in, and signs them out once it is set up', async () => {
    const fake = await renderWithCounter(<CounterSetupScreen />, {
      ...done,
      session: fakeSession(),
    });
    expect(await screen.findByTestId('counter-setup-signed-in')).toBeOnTheScreen();
    await type('K7P4-8QMX');
    expect(await screen.findByTestId('counter-setup-warning')).toBeOnTheScreen();
    expect(fake.rpc).not.toHaveBeenCalledWith('use_counter_code', expect.anything());
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('counter-setup-yes'));
    await waitFor(() => expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' }));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('on'));
  });

  it.each<[string, FakeOptions, RegExp]>([
    ['a wrong code', answers({ status: 'wrong_code' }), /code is not right/],
    ['too many tries', answers({ status: 'too_many_tries' }), /no longer works/],
    ['a code that ran out', answers({ status: 'expired' }), /has run out/],
    ['no connection', answers(null, { code: '', message: 'fetch failed' }), /connection/i],
  ])('says so for %s, and changes nothing', async (_, options, words) => {
    const fake = await renderWithCounter(<CounterSetupScreen />, {
      ...options,
      session: fakeSession(),
    });
    await screen.findByTestId('counter-setup-signed-in');
    await type('K7P4-8QMX');
    await fireEvent.press(screen.getByTestId('counter-setup-yes'));
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(screen.getByTestId('mode')).toHaveTextContent('off');
    expect(fake.auth.signOut).not.toHaveBeenCalled();
    expect(await getCounterConfig()).toBeNull();
  });
});
