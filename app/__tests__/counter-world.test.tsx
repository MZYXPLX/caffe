// The counter phone on the simulated world (S2, boards 18 to 20): the server's rules, the same
// screens as on the test server, the two sides of one phone, and what production never has.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Text } from 'react-native';

import CounterScreen from '../src/app/counter';
import CounterSetupScreen from '../src/app/counter-setup';
import OwnerCounterScreen from '../src/app/owner/[cafeId]/counter';
import PreviewScreen from '../src/app/preview';
import { WithPreviewBar } from '../src/components/PreviewBar';
import { SimBanner } from '../src/components/SimBanner';
import { dataSource, ownerData } from '../src/data';
import {
  BOARD_SECTIONS,
  currentWorld,
  flushWorld,
  loadWorld,
  nextBanner,
  ownerAt,
  phoneSession,
  pinsAt,
  PLAYABLE_COUNTERS,
  playAsCounter,
  playAsCustomer,
  playSignedOut,
  setServices,
  simCounterSource,
  skipAhead,
  turnOffCounterAsCommotion,
} from '../src/data/sim';
import {
  addCounterDevice,
  CODE_MS,
  CounterError,
  counterLock,
  counterStaff,
  counterTurnOff,
  counterUnlock,
  liveShift,
  makeCounterCode,
  revokeCounterDevice,
  SHIFT_MS,
  spendCounterCode,
  startCounter,
} from '../src/data/sim/rules/counter';
import { beforeNext } from '../src/data/sim/meanwhile';
import { passPayload } from '../src/data/sim/rules/loyalty';
import { forgetWorldForTests } from '../src/data/sim/store';
import { windowOf } from '../src/data/sim/time';
import type { CounterPart } from '../src/data/sim/types';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { counterCopy, getCounterConfig, setUpProblemText, turnOffCopy } from '../src/lib/counter';
import { CounterProvider, useCounter } from '../src/lib/counterMode';
import { BOARD_START, openBoard, punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  dismissAll: jest.fn(),
  canDismiss: jest.fn(() => false),
  canGoBack: jest.fn(() => true),
};
let mockPathname = '/counter';
let mockParams: Record<string, string> = {};
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
  useLocalSearchParams: () => mockParams,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const GROVE = 'grove-coffee';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SCAN_HEADING = "Scan the customer's code";

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  forgetWorldForTests();
  mockEnv.mockReturnValue('staging');
  mockPathname = '/counter';
  mockParams = {};
});

afterEach(async () => {
  jest.useRealTimers();
  await flushWorld();
});

/** Closes the app and opens it again: only what was saved is left. */
async function restart() {
  await flushWorld();
  forgetWorldForTests();
  await loadWorld();
}

function Probe() {
  const { mode } = useCounter();
  const { status } = useAuth();
  return <Text testID="probe">{`${mode}, ${status}`}</Text>;
}

/** The app around the counter, as the root layout has it. */
const App = ({ children = <CounterScreen /> }: { children?: React.ReactNode }) => (
  <AuthProvider>
    <CounterProvider>
      <WithPreviewBar>{children}</WithPreviewBar>
      <SimBanner />
      <Probe />
    </CounterProvider>
  </AuthProvider>
);

async function enterPin(pin: string) {
  for (const digit of pin) await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
  await act(async () => {});
}

/** Grove's counter phone with Bilal on shift. */
async function onShift() {
  await playAsCounter(GROVE);
  await render(<App />);
  await fireEvent.press(await screen.findByText('Bilal Ahmed'));
  await enterPin('2222');
  expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
}

const live = () => currentWorld()!;
const unlock = (staffId: string, pin: string) =>
  simCounterSource
    .rpc('counter_unlock', {
      p_counter_secret: live().counter.phone!.secret,
      p_staff_id: staffId,
      p_pin: pin,
    })
    .then(({ data, error }) => data?.[0] ?? error);

// ---------------------------------------------------------------------------
describe("the server's rules", () => {
  const start = startCounter(BOARD_START);
  const { counter, device } = addCounterDevice(start, GROVE, null, BOARD_START);
  const code = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return error instanceof CounterError ? error.code : error;
    }
    return 'no error';
  };
  const tries = (from: CounterPart, staffId: string, pins: string[], at = BOARD_START) => {
    let now = from;
    const rows = pins.map((pin) => {
      const made = counterUnlock(now, device.secret, staffId, pin, at);
      now = made.counter;
      return made.row;
    });
    return { counter: now, rows, last: rows.at(-1)! };
  };

  it('lists the current staff by name, with the café and its look', () => {
    expect(counterStaff(counter, device.secret)).toEqual({
      cafe_name: 'Grove Coffee',
      cafe_short_name: 'Grove',
      cafe_look: { building: 'cornerShop', paint: 'bottle' },
      staff: [
        { id: 'bilal', display_name: 'Bilal Ahmed', role: 'barista' },
        { id: 'hina', display_name: 'Hina Saleem', role: 'owner' },
        { id: 'sana', display_name: 'Sana Javed', role: 'barista' },
      ],
    });
    expect(code(() => counterStaff(counter, 'not a secret'))).toBe('CF001');
  });

  it('lets only a current owner of the café make a code for it or turn it off', () => {
    expect(code(() => makeCounterCode(start, 'ayesha', GROVE, BOARD_START))).toBe('42501');
    expect(code(() => makeCounterCode(start, null, GROVE, BOARD_START))).toBe('42501');
    expect(code(() => makeCounterCode(start, 'hina', 'lantern', BOARD_START))).toBe('42501');
    const turnOff = (by: Parameters<typeof revokeCounterDevice>[1], id = device.id) =>
      revokeCounterDevice(counter, by, id, BOARD_START);
    expect(code(() => turnOff({ userId: 'ayesha' }))).toBe('42501');
    expect(code(() => turnOff({ userId: 'hina' }, 'nothing'))).toBe('P0002');
    expect(code(() => counterStaff(turnOff({ userId: 'hina' }), device.secret))).toBe('CF001');
    expect(code(() => counterStaff(turnOff('caffe'), device.secret))).toBe('CF001');
  });

  it('sets a phone up with the code, once, within 10 minutes, for the café it was made at', () => {
    const { counter: withCode, made } = makeCounterCode(start, 'hina', GROVE, BOARD_START);
    expect(made.code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    const typed = `${made.code.slice(0, 4)}-${made.code.slice(4)}`.toLowerCase();
    const used = spendCounterCode(withCode, typed, BOARD_START + CODE_MS - 1);
    expect(used.result).toMatchObject({ status: 'ok', cafe_name: 'Grove Coffee' });
    expect(counterStaff(used.counter, String(used.result.counter_secret))).toMatchObject({
      cafe_name: 'Grove Coffee',
    });
    expect(spendCounterCode(used.counter, made.code, BOARD_START).result.status).toBe('wrong_code');
    expect(spendCounterCode(withCode, made.code, BOARD_START + CODE_MS).result.status).toBe(
      'expired',
    );
    // A new code ends the one before it.
    const next = makeCounterCode(withCode, 'hina', GROVE, BOARD_START);
    expect(spendCounterCode(next.counter, next.made.code, BOARD_START).result.status).toBe('ok');
    expect(next.counter.codes).toHaveLength(1);
  });

  it('ends a code after five wrong tries at it', () => {
    let { counter: now, made } = makeCounterCode(start, 'hina', GROVE, BOARD_START);
    const wrong = `${made.code.slice(0, 4)}${made.code.endsWith('2222') ? '3333' : '2222'}`;
    const answers = Array.from({ length: 5 }, () => {
      const tried = spendCounterCode(now, wrong, BOARD_START);
      now = tried.counter;
      return tried.result.status;
    });
    expect(answers).toEqual([...Array(4).fill('wrong_code'), 'too_many_tries']);
    expect(spendCounterCode(now, made.code, BOARD_START).result.status).toBe('wrong_code');
  });

  it('counts wrong PINs down, then blocks that person for 5 minutes', () => {
    const wrong = tries(counter, 'bilal', ['0000', '0001', '0002', '0003', '0004']);
    expect(wrong.rows.map((r) => [r.status, r.attempts_left])).toEqual([
      ['wrong_pin', 4],
      ['wrong_pin', 3],
      ['wrong_pin', 2],
      ['wrong_pin', 1],
      ['locked', 0],
    ]);
    const until = BOARD_START + 5 * MINUTE;
    expect(Date.parse(wrong.last.locked_until!)).toBe(until);
    // The right PIN is refused while it lasts, and does not make it longer.
    const during = tries(wrong.counter, 'bilal', ['2222'], until - 1);
    expect(during.last).toMatchObject({ status: 'locked', shift_token: null });
    expect(Date.parse(during.last.locked_until!)).toBe(until);
    // Nobody else is blocked.
    expect(tries(wrong.counter, 'sana', ['3333']).last.status).toBe('ok');
    // After it, the count starts again from five.
    expect(tries(wrong.counter, 'bilal', ['0000'], until).last).toMatchObject({
      status: 'wrong_pin',
      attempts_left: 4,
    });
    expect(tries(wrong.counter, 'bilal', ['2222'], until).last.status).toBe('ok');
  });

  it('forgets wrong PINs after the right one', () => {
    const { rows } = tries(counter, 'bilal', ['0000', '0000', '2222', '0000']);
    expect(rows.map((r) => r.attempts_left)).toEqual([4, 3, null, 4]);
  });

  it('refuses someone with no PIN, no longer on the staff, or of another café', () => {
    const noPin = {
      ...counter,
      staff: { ...counter.staff, bilal: { ...counter.staff.bilal!, pin: null } },
    };
    expect(tries(noPin, 'bilal', ['2222']).last.status).toBe('no_pin');
    expect(code(() => tries(counter, 'hamza', ['2222']))).toBe('CF002');
    expect(code(() => tries(counter, 'mahnoor', ['4444']))).toBe('CF002');
  });

  it("turns the phone off with an owner's PIN only, counted with the shifts' PINs", () => {
    const off = (from: CounterPart, staffId: string, pin: string) =>
      counterTurnOff(from, device.secret, staffId, pin, BOARD_START);
    const refused = off(counter, 'bilal', '2222');
    expect(refused.row.status).toBe('not_owner');
    expect(refused.counter).toBe(counter);
    expect(code(() => off(counter, 'hamza', '2222'))).toBe('CF002');
    expect(code(() => off(counter, 'tariq', '9898'))).toBe('CF002');

    // Two wrong ones here and two at the start of a shift: the fifth is the block.
    const wrong = off(off(counter, 'hina', '0000').counter, 'hina', '0000');
    expect(wrong.row).toMatchObject({ status: 'wrong_pin', attempts_left: 3 });
    const more = tries(wrong.counter, 'hina', ['0000', '0000']);
    expect(more.last.attempts_left).toBe(1);
    const blocked = off(more.counter, 'hina', '0000');
    expect(blocked.row.status).toBe('locked');
    expect(off(blocked.counter, 'hina', '1111').row.status).toBe('locked');
    expect(tries(blocked.counter, 'hina', ['1111']).last.status).toBe('locked');

    const shift = tries(more.counter, 'bilal', ['2222']);
    const done = off(shift.counter, 'hina', '1111');
    expect(done.row).toEqual({ status: 'ok', locked_until: null, attempts_left: null });
    expect(done.counter.shifts).toEqual([]);
    expect(code(() => counterStaff(done.counter, device.secret))).toBe('CF001');
    expect(code(() => off(done.counter, 'hina', '1111'))).toBe('CF001');
  });

  it('keeps one open shift on a phone, for at most 12 hours', () => {
    const first = tries(counter, 'bilal', ['2222']);
    const second = tries(first.counter, 'sana', ['3333']);
    const token = second.last.shift_token!;
    expect(code(() => liveShift(second.counter, first.last.shift_token!, BOARD_START))).toBe(
      'CF003',
    );
    expect(liveShift(second.counter, token, BOARD_START + SHIFT_MS - 1).staffId).toBe('sana');
    expect(code(() => liveShift(second.counter, token, BOARD_START + SHIFT_MS))).toBe('CF003');

    const locked = counterLock(second.counter, token);
    expect(locked.ended).toBe(true);
    expect(code(() => liveShift(locked.counter, token, BOARD_START))).toBe('CF003');
    expect(counterLock(locked.counter, token).ended).toBe(false);
    const off = revokeCounterDevice(second.counter, 'caffe', device.id, BOARD_START);
    expect(code(() => liveShift(off, token, BOARD_START))).toBe('CF003');
  });
});

// ---------------------------------------------------------------------------
describe('the counter screens on the world', () => {
  it('opens a shift with the PIN listed on the preview page', async () => {
    await playAsCounter(GROVE);
    expect(pinsAt(live(), GROVE)).toEqual([
      'Hina Saleem 1111',
      'Bilal Ahmed 2222',
      'Sana Javed 3333',
    ]);
    await render(<App />);
    expect(await screen.findByText('Bilal Ahmed')).toBeOnTheScreen();
    expect(screen.getByText('Staff mode · Grove Coffee')).toBeOnTheScreen();
    expect(screen.queryByText('Hamza Iqbal')).toBeNull();
    const names = screen
      .getAllByRole('button')
      .map((b) => b.props.testID as string | undefined)
      .filter((id) => id?.startsWith('counter-name-'));
    expect(names).toEqual(['counter-name-hina', 'counter-name-bilal', 'counter-name-sana']);

    await fireEvent.press(screen.getByText('Bilal Ahmed'));
    await enterPin('1111');
    expect(await screen.findByText(counterCopy.wrongPin(4))).toBeOnTheScreen();
    await enterPin('2222');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
    expect(live().counter.shifts).toMatchObject([{ staffId: 'bilal', cafeId: GROVE }]);
    // Adding a customer by phone number is switched off.
    expect(screen.queryByTestId('scanner-add')).toBeNull();
    // Nothing of the world's counter is in the keystore entry of a real one.
    expect(await getCounterConfig()).toBeNull();
  });

  it('keeps a block from 5 wrong PINs through a restart, for that person only', async () => {
    await playAsCounter(GROVE);
    for (const pin of ['0000', '0001', '0002', '0003', '0004']) await unlock('bilal', pin);
    await restart();
    expect(await unlock('bilal', '2222')).toMatchObject({ status: 'locked' });
    expect(await unlock('sana', '3333')).toMatchObject({ status: 'ok' });

    await render(<App />);
    await fireEvent.press(await screen.findByText('Bilal Ahmed'));
    await enterPin('2222');
    expect(await screen.findByTestId('counter-pin-blocked')).toBeOnTheScreen();
    // The clock on the preview page moves the block on as well.
    await act(() => skipAhead(5 * MINUTE));
    expect(screen.queryByTestId('counter-pin-blocked')).toBeNull();
    await enterPin('2222');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
  });

  it('locks an open shift when the clock moves on 10 minutes', async () => {
    await onShift();
    await act(() => skipAhead(9 * MINUTE));
    expect(screen.getByText(SCAN_HEADING)).toBeOnTheScreen();
    await act(() => skipAhead(10 * MINUTE));
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    expect(live().counter.shifts).toEqual([]);
  });

  it('ends an open shift when the clock moves on a day: its 12 hours are up', async () => {
    await onShift();
    const { token } = live().counter.shifts[0]!;
    await act(() => skipAhead(DAY));
    expect(await screen.findByText(counterCopy.shiftEnded)).toBeOnTheScreen();
    expect(screen.queryByText(counterCopy.idle)).toBeNull();
    const scan = await simCounterSource.rpc('staff_scan', { p_shift_token: token, p_payload: '' });
    expect(scan.error?.code).toBe('CF003');
  });

  it('starts locked after a restart, with nothing of the shift left on the phone', async () => {
    await onShift();
    await screen.unmount();
    await restart();
    await render(<App />);
    expect(await screen.findByText('Tap your name')).toBeOnTheScreen();
    expect(screen.queryByText(SCAN_HEADING)).toBeNull();
  });

  it('tells the phone when the Commotion team turned it off', async () => {
    await playAsCounter(GROVE);
    await turnOffCounterAsCommotion();
    await render(<App />);
    expect(await screen.findByText('This phone is no longer the counter')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('counter-revoked-continue'));
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('off, signedOut'));
    expect(live().counter.phone).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('both sides on one phone', () => {
  it('signs nobody in on the counter side, and keeps the customer through a restart', async () => {
    await loadWorld();
    await playAsCustomer('ayesha');
    const ayeshas = live().auth.session!;
    await playAsCounter(GROVE);
    expect(phoneSession(live())).toBeNull();
    await restart();
    expect(live().settings.side).toBe('counter');
    expect(phoneSession(live())).toBeNull();
    expect(live().auth.session).toEqual(ayeshas);
    await playAsCustomer('ayesha');
    expect(phoneSession(live())).toEqual(ayeshas);
  });

  it('keeps a shift open while a customer is played, and the counter phone the same', async () => {
    await onShift();
    const { phone, shifts } = live().counter;
    await act(() => playAsCustomer('ayesha'));
    expect(screen.getByTestId('probe')).toHaveTextContent('off, signedIn');
    expect(screen.queryByTestId('counter')).toBeNull();
    await act(() => skipAhead(5 * MINUTE));
    await act(() => playAsCounter(GROVE));
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
    expect(live().counter.phone).toEqual(phone);
    expect(live().counter.shifts).toEqual(shifts);

    // Ten minutes after the last touch on the counter it locks, whichever side shows.
    await act(() => playAsCustomer('ayesha'));
    await act(() => skipAhead(5 * MINUTE));
    expect(live().counter.shifts).toEqual([]);
    await act(() => playAsCounter(GROVE));
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
  });

  it('holds what a customer is sent until their side shows', async () => {
    await loadWorld();
    await playAsCustomer('ayesha');
    while (nextBanner(live())) await bannerGone();
    await onShift();
    const device = live().auth.devices.find((d) => d.id === live().auth.session!.deviceId)!;
    const result = await act(() =>
      simCounterSource.rpc('staff_record_visit', {
        p_shift_token: live().counter.shifts[0]!.token,
        p_payload: passPayload(device, windowOf(simCounterSource.now())),
        p_drinks: 1,
      }),
    );
    expect(result.data).toMatchObject({ status: 'recorded', punches_added: 1 });
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(5);
    expect(screen.queryByTestId('sim-banner')).toBeNull();

    await act(() => playAsCustomer('ayesha'));
    const banner = await screen.findByTestId('sim-banner');
    expect(within(banner).getByText('Commotion')).toBeOnTheScreen();
  });

  it('keeps the simulated barista away while the owner is at the counter', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    await loadWorld();
    await playAsCustomer('ayesha');
    await playAsCounter(GROVE);
    const seen = jest.fn();
    const stop = dataSource().watchCheckIns(GROVE, seen);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10_000);
    });
    expect(seen).not.toHaveBeenCalled();
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(4);
    stop();
    // And back at it when the customer is played again, and shows the pass.
    await playAsCustomer('ayesha');
    const again = dataSource().watchCheckIns(GROVE, seen);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10_000);
    });
    again();
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(5);
  });

  it('becomes the counter with the code the owner makes on their own phone', async () => {
    mockPathname = '/counter-setup';
    await loadWorld();
    await playAsCustomer('hina');
    expect(await ownerData().counter(GROVE)).toMatchObject({ phones: [], myPinIsSet: true });
    const made = await ownerData().makeCounterCode(GROVE);
    if (!made.ok) throw new Error(made.reason);
    expect(made.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await playSignedOut();

    await render(
      <App>
        <CounterSetupScreen />
      </App>,
    );
    await fireEvent.changeText(await screen.findByTestId('counter-setup-code'), made.code);
    await fireEvent.press(screen.getByTestId('counter-setup-button'));
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('on, signedOut'));
    expect(live().counter.phone).toMatchObject({ cafeId: GROVE, cafeName: 'Grove Coffee' });
    expect(live().counter.devices.at(-1)).toMatchObject({ createdBy: 'hina', revokedAt: null });
    expect(phoneSession(live())).toBeNull();
  });

  it("is an ordinary phone again after an owner's PIN, with nobody signed in", async () => {
    await playAsCounter(GROVE);
    await render(<App />);
    await fireEvent.press(await screen.findByTestId('counter-turn-off'));
    await enterPin('2222');
    expect(await screen.findByText(turnOffCopy.wrongPin(4))).toBeOnTheScreen();
    await enterPin('1111');
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('off, signedOut'));
    expect(live().counter.phone).toBeNull();
    expect(live().counter.devices.at(-1)!.revokedAt).not.toBeNull();
    expect(live().settings.side).toBe('customer');
  });

  it('stays the counter when the phone is offline', async () => {
    await playAsCounter(GROVE);
    await render(<App />);
    await fireEvent.press(await screen.findByTestId('counter-turn-off'));
    beforeNext('counter_turn_off', 'offline');
    await enterPin('1111');
    expect(await screen.findByText(turnOffCopy.network)).toBeOnTheScreen();
    expect(live().counter.devices.at(-1)!.revokedAt).toBeNull();
    expect(live().counter.phone).not.toBeNull();
    // The server did it and its answer was lost: the next try finds out.
    beforeNext('counter_turn_off', 'answerLost');
    await enterPin('1111');
    expect(await screen.findByText(turnOffCopy.network)).toBeOnTheScreen();
    expect(live().counter.phone).not.toBeNull();
    await enterPin('1111');
    expect(await screen.findByText('This phone is no longer the counter')).toBeOnTheScreen();
  });

  it('is turned off by the owner from their own phone, and the counter finds out', async () => {
    await playAsCounter(GROVE);
    await playAsCustomer('hina');
    const { phones } = (await ownerData().counter(GROVE))!;
    expect(phones.length).toBeGreaterThan(0);
    for (const phone of phones) {
      expect(await ownerData().turnOffCounter(phone.id)).toMatchObject({ ok: true });
    }
    expect((await ownerData().counter(GROVE))!.phones).toEqual([]);
    await act(async () => void (await playAsCustomer('ayesha')));
    expect(await ownerData().counter(GROVE)).toBeNull();
    expect(live().counter.devices.every((d) => d.revokedAt !== null)).toBe(true);
  });

  it('puts the simulated counter down when the services change to the test server', async () => {
    await playAsCounter(GROVE);
    await setServices('server');
    expect(live().settings.side).toBe('customer');
    expect(live().counter.phone).not.toBeNull();
  });

  it('has an owner at Grove, and PINs at every counter', async () => {
    await loadWorld();
    expect(ownerAt(live(), GROVE)).toBe('Hina Saleem');
    const playable = PLAYABLE_COUNTERS.map((c) => c.cafeName);
    expect(playable).toContain('Grove Coffee');
    // Its barista has no story of their own, and its owner has: the full loop is played there (flow 21).
    expect(playable).toContain('Juniper');
    for (const { cafeId } of PLAYABLE_COUNTERS) {
      expect(pinsAt(live(), cafeId).length).toBeGreaterThan(0);
      for (const line of pinsAt(live(), cafeId)) expect(line).toMatch(/ \d{4}$/);
    }
  });

  /** Marks the oldest waiting banner item as shown, as its timer does. */
  async function bannerGone() {
    const item = nextBanner(live())!;
    const { markShown } = jest.requireActual<typeof import('../src/data/sim')>('../src/data/sim');
    markShown({ kind: item.kind, id: item.id });
  }
});

// ---------------------------------------------------------------------------
describe('the way back to the preview page', () => {
  it('is under every counter screen, and not on an ordinary phone', async () => {
    await playAsCounter(GROVE);
    await render(<App />);
    expect(await screen.findByText('Tap your name')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('preview-bar-open'));
    expect(mockRouter.push).toHaveBeenCalledWith('/preview');
    mockPathname = '/preview';
    await screen.rerender(<App />);
    expect(screen.queryByTestId('preview-bar')).toBeNull();
    mockPathname = '/';
    await act(() => playAsCustomer('ayesha'));
    expect(screen.queryByTestId('preview-bar')).toBeNull();
  });

  it('does not exist in a production build, which never gets the world either', async () => {
    mockEnv.mockReturnValue('prod');
    const { saveCounterConfig } =
      jest.requireActual<typeof import('../src/lib/counter')>('../src/lib/counter');
    await saveCounterConfig({ deviceId: 'd', secret: 's', cafeId: 'c', cafeName: 'Larkspur' });
    mockParams = { staff: 'bilal', pin: '2222', preview: 'turnOff' };
    await render(<App />);
    // A real counter phone: the server's source, here with no server to answer.
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('on, signedOut'));
    expect(screen.getByText('Tap your name')).toBeOnTheScreen();
    expect(screen.queryByTestId('preview-bar')).toBeNull();
    expect(currentWorld()).toBeNull();
    const { data } = await simCounterSource
      .rpc('counter_staff', { p_counter_secret: 's' })
      .catch(() => ({ data: 'refused' }));
    expect(data).toBe('refused');
  });
});

// ---------------------------------------------------------------------------
describe('the boards on the preview page', () => {
  const EXPECTED: Record<string, string | RegExp> = {
    '15.1 Counter set-up, type the code': 'Make this the counter phone',
    '15.1 Counter set-up, somebody is signed in': /^You are signed in here\./,
    '15.1 Counter set-up, before they are signed out': 'This phone will show only the counter',
    '15.12 Counter set-up, wrong code': setUpProblemText.wrong,
    '15.12 Counter set-up, too many wrong tries': setUpProblemText.tooMany,
    '15.12 Counter set-up, code out of date': setUpProblemText.expired,
    '15.12 Counter set-up, no connection': setUpProblemText.network,
    '15.1 Counter phone, the owner makes a code': 'Make a code',
    '15.1 Counter phone, the owner has no PIN': 'You have no PIN yet',
    '15.6 Counter, tap your name': 'Bilal Ahmed',
    '15.6 Counter, the names did not load':
      'Could not load the staff list. Check the connection and try again.',
    '15.7 Counter, locked after 10 minutes': 'Locked after 10 minutes without use.',
    '15.8 Counter, no staff yet':
      'No staff yet. The Commotion team adds staff and sets their PINs.',
    '15.9 Counter, enter your PIN': 'PIN for Bilal Ahmed',
    '15.11 Counter, wrong PIN': 'Wrong PIN. 3 tries left before a 5-minute lock.',
    '15.11 Counter, too many wrong PINs': 'Too many wrong PINs. Try again in 4 minutes.',
    '15.11 Counter, no PIN set': 'No PIN is set for you yet. Ask the Commotion team to set one.',
    '15.11 Counter, PIN without a connection': counterCopy.network,
    '15.10 Counter, shift ended': 'Shift ended.',
    '15.2 Counter mode, how to turn it off': turnOffCopy.ownersOnly,
    '15.5 Counter mode turned off elsewhere': 'This phone is no longer the counter',
  };
  const SCREENS: Record<string, () => React.ReactNode> = {
    '/counter': CounterScreen,
    '/counter-setup': CounterSetupScreen,
    '/owner/[cafeId]/counter': OwnerCounterScreen,
  };
  const section = BOARD_SECTIONS.find((s) => s.title === 'Counter phone')!;

  it('open their own way once: not after a shift, nor when the world starts again', async () => {
    mockParams = (await openBoard('15.11 Counter, wrong PIN')).params!;
    await render(<App />);
    expect(await screen.findByText(counterCopy.wrongPin(3))).toBeOnTheScreen();
    await enterPin('2222');
    expect(await screen.findByText(SCAN_HEADING)).toBeOnTheScreen();
    await act(() => skipAhead(10 * MINUTE));
    expect(await screen.findByText('Tap your name')).toBeOnTheScreen();
    expect(live().counter.staff.bilal?.failures).toBe(0);

    // The old screen is still under the preview page while the next board sets its world.
    mockParams = (await act(() => openBoard('15.7 Counter, locked after 10 minutes'))).params!;
    await screen.rerender(<App />);
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    const next = await act(() => openBoard('15.8 Counter, no staff yet'));
    await act(async () => {});
    mockParams = next.params!;
    await screen.rerender(<App />);
    expect(await screen.findByText(/^No staff yet/)).toBeOnTheScreen();
    expect(screen.queryByText(counterCopy.idle)).toBeNull();
  });

  it('are all checked here', () => {
    // Boards 18 to 20. The staff boards after them are checked in staff-world.
    const labels = section.boards.map((b) => b.label);
    expect(labels).toEqual(Object.keys(EXPECTED));
  });

  it.each(Object.entries(EXPECTED))('%s', async (label, words) => {
    // Something left over from before: a board starts the world again.
    await playAsCounter('lantern');
    const route = await openBoard(label);
    mockPathname = route.pathname;
    mockParams = route.params ?? {};
    const Screen = SCREENS[route.pathname]!;
    await render(
      <App>
        <Screen />
      </App>,
    );
    expect(await screen.findByText(words)).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------
describe('a link to a board (e2e/small-screens.mjs)', () => {
  const opened = (shows: string) =>
    waitFor(
      () => {
        const { pathname, params } = mockRouter.replace.mock.calls.at(-1)?.[0] ?? {};
        expect(pathname).toBe('/counter');
        expect(params.shift).toContain(shows);
      },
      { timeout: 8000 },
    );

  // The phone was a counter when the app closed, and the board starts the world again as it opens.
  // Read from two worlds, the phone was a counter with a customer signed in on it, and signing her
  // out took the phone whose code the board scans.
  it('opens on an app that was a counter when it closed', async () => {
    await playAsCounter(GROVE);
    await flushWorld();
    forgetWorldForTests();
    // A phone takes a moment to write the new world, and the app draws meanwhile.
    const write = jest.mocked(SecureStore.setItemAsync);
    const atOnce = write.getMockImplementation()!;
    write.mockImplementation(async (key, value) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return atOnce(key, value);
    });
    mockPathname = '/preview';
    mockParams = { board: '16.3 Scan result' };
    await render(
      <App>
        <PreviewScreen />
      </App>,
    );
    await opened('scan');
    expect(live().auth.session).not.toBeNull();
    write.mockImplementation(atOnce);
  });

  it('opens while the preview page is in front, also after a board that did not open', async () => {
    mockPathname = '/preview';
    mockParams = { board: '16.2 Scanner, camera off' };
    const page = () => (
      <App>
        <PreviewScreen />
      </App>
    );
    const { rerender } = await render(page());
    await opened('cameraOff');
    mockParams = { board: '16.3 Scan result' };
    await rerender(page());
    await opened('scan');
    // Once each, however often the page draws again.
    const times = mockRouter.replace.mock.calls.length;
    await rerender(page());
    await act(async () => {});
    expect(mockRouter.replace).toHaveBeenCalledTimes(times);
  });
});
