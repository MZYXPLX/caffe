import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Camera from 'expo-camera';
import * as SecureStore from 'expo-secure-store';
import { BackHandler } from 'react-native';

import CounterScreen from '../src/app/counter';
import { AuthProvider } from '../src/lib/auth';
import { counterCopy, saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import {
  addedLine,
  cardCells,
  cardLine,
  cardPreview,
  connectionProblem,
  customerLine,
  formatDay,
  formatTime,
  initials,
  lastVisitFrom,
  previewLine,
  punchesBefore,
  repeatNotice,
  scanProblem,
  shortName,
  tooManyDrinks,
  undoBody,
  undoMinutesLeft,
  undoneNotice,
  undoRefusalCopy,
  undoTitle,
  xpLine,
  xpPreview,
  type LastVisit,
} from '../src/lib/staffCopy';
import { parseRecord, parseScan, parseUndo, UNDO_REFUSALS } from '../src/lib/staffVisits';
import { fakeSupabase, type FakeOptions, type RpcAnswer } from '../testing/fakeSupabase';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/counter',
  useLocalSearchParams: () => ({}),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const camera = Camera as unknown as {
  __setPermission: (next?: object | null) => void;
  __request: jest.Mock;
};
const secureStoreReset = (SecureStore as unknown as { __reset: () => void }).__reset;

// Invented café and people. Never real businesses or people.
const CONFIG: CounterConfig = {
  deviceId: 'cd000000-0000-4000-8000-000000000001',
  secret: 'a'.repeat(64),
  cafeId: 'c0000000-0000-4000-8000-000000000001',
  cafeName: 'Larkspur Coffee',
};
const BILAL = 'f0000000-0000-4000-8000-000000000002';
const TOKEN = 'b'.repeat(64);
const PASS = 'caffe1:d0000000-0000-4000-8000-000000000001:123456';
const VISIT = '10000000-0000-4000-8000-000000000001';

const card = (punches: number) => ({
  brand_id: 'b0000000-0000-4000-8000-000000000001',
  brand_name: 'Larkspur',
  slots: 6,
  reward_text: '6 punches = 1 free drink',
  punches,
  rewards_ready: 0,
  rewards: [],
});

const SCAN = {
  status: 'ok',
  customer: { display_name: 'Ayesha Rana' },
  card: card(4),
  is_staff_here: false,
  already_recorded: false,
  max_drinks: 20,
  phone_masked: '+92 300 ••• 4567',
  member_since: '2026-09-03T10:00:00+00:00',
  xp_drinks_left: 3,
  first_visit: false,
};

const RECORDED = {
  status: 'recorded',
  repeat: false,
  visit_id: VISIT,
  customer: { display_name: 'Ayesha Rana' },
  drinks: 2,
  punches_added: 2,
  rewards_created: [{ id: 'r1', expires_at: '2027-03-13T00:00:00+00:00' }],
  card: card(0),
  xp_added: 20,
  xp: { drinks: 20, first_visit: 0 },
};

const UNDONE = {
  status: 'undone',
  visit_id: VISIT,
  customer: { display_name: 'Ayesha Rana' },
  punches_removed: 2,
  rewards_voided: ['r1'],
  xp_removed: 20,
  card: card(4),
};

const VISIT_HELD: LastVisit = {
  visitId: VISIT,
  customerName: 'Ayesha Rana',
  brandName: 'Larkspur',
  slots: 6,
  punchesAfter: 0,
  punchesAdded: 2,
  rewardsCreated: 1,
  xpAdded: 20,
  recordedAt: 0,
  by: 'Bilal',
};

beforeEach(async () => {
  jest.clearAllMocks();
  secureStoreReset();
  camera.__setPermission();
});

afterEach(() => {
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------
describe('XP preview', () => {
  it.each<[number, number, boolean, number, number]>([
    // drinks, XP drinks left today, first visit, total XP, of it for the first visit
    [1, 3, false, 10, 0],
    [3, 3, false, 30, 0],
    [5, 3, false, 30, 0],
    [2, 1, false, 10, 0],
    [2, 0, false, 0, 0],
    [2, 3, true, 60, 40],
    [20, 0, true, 40, 40],
  ])('%i drinks with %i left, first visit %s', (drinks, left, first, total, bonus) => {
    expect(xpPreview(drinks, left, first)).toEqual({ total, firstVisitXp: bonus });
  });

  it('says whose XP it is, never a gender', () => {
    expect(xpLine('Ayesha Rana', xpPreview(2, 3, false))).toBe('+20 XP for Ayesha.');
    expect(xpLine('Ayesha Rana', xpPreview(2, 3, true))).toBe(
      '+60 XP for Ayesha, including 40 for a first visit.',
    );
    expect(xpLine('Ayesha Rana', xpPreview(2, 0, false))).toBe('No more XP for Ayesha here today.');
    expect(xpLine('Caffe member', xpPreview(1, 3, false))).toBe('+10 XP for this customer.');
  });
});

// ---------------------------------------------------------------------------
describe('card preview', () => {
  it('works out rewards and where the card ends up', () => {
    expect(cardPreview(4, 6, 1)).toEqual({ rewards: 0, after: 5 });
    expect(cardPreview(4, 6, 2)).toEqual({ rewards: 1, after: 0 });
    expect(cardPreview(4, 6, 5)).toEqual({ rewards: 1, after: 3 });
    expect(cardPreview(0, 6, 20)).toEqual({ rewards: 3, after: 2 });
  });

  it('marks punched, new and empty cells', () => {
    expect(cardCells(4, 6, 1)).toEqual(['filled', 'filled', 'filled', 'filled', 'new', 'empty']);
    expect(cardCells(4, 6, 9).filter((cell) => cell === 'new')).toHaveLength(2);
    expect(cardCells(0, 8, 3)).toHaveLength(8);
  });

  it.each<[number, number, string]>([
    [2, 2, 'Adds 2 punches. Card goes to 4 of 6.'],
    [4, 1, 'Adds 1 punch. Card goes to 5 of 6.'],
    [4, 2, 'Adds 2 punches. Card goes to 6 of 6, a reward will be ready.'],
    [4, 5, 'Adds 5 punches. A reward will be ready and the card goes to 3 of 6.'],
    [4, 14, 'Adds 14 punches. 3 rewards will be ready and the card goes to 0 of 6.'],
  ])('from %i punches, adding %i', (punches, drinks, line) => {
    expect(previewLine(punches, 6, drinks)).toBe(line);
  });

  it('describes the card and the customer', () => {
    expect(cardLine('Larkspur', 4, 6)).toBe('Larkspur card 4 of 6 · 2 more for a reward');
    expect(customerLine('+92 300 ••• 4567', '2026-09-03T10:00:00Z')).toMatch(
      /^\+92 300 ••• 4567 · member since 3 Sep/,
    );
    expect(customerLine('+92 300 ••• 4567', null)).toBe('+92 300 ••• 4567 · new card');
    expect(formatDay('2025-09-03T10:00:00Z', new Date('2026-12-13T10:00:00Z'))).toBe('3 Sep 2025');
    expect(formatTime(new Date(2026, 11, 13, 20, 14).getTime())).toBe('8:14 pm');
    expect(formatTime(new Date(2026, 11, 13, 0, 5).getTime())).toBe('12:05 am');
    expect(formatTime(new Date(2026, 11, 13, 12, 0).getTime())).toBe('12:00 pm');
    expect(initials('Ayesha Rana')).toBe('AR');
    expect(initials('Hamza')).toBe('H');
    expect(shortName('Ayesha Rana')).toBe('Ayesha');
  });
});

// ---------------------------------------------------------------------------
describe('undo preview', () => {
  it('works the punches before the visit out from the record result', () => {
    expect(punchesBefore(VISIT_HELD)).toBe(4);
    expect(punchesBefore({ punchesAfter: 4, punchesAdded: 2, rewardsCreated: 0, slots: 6 })).toBe(
      2,
    );
    expect(punchesBefore({ punchesAfter: 2, punchesAdded: 14, rewardsCreated: 2, slots: 6 })).toBe(
      0,
    );
  });

  it('uses the customer name and says everything the undo takes back', () => {
    expect(undoTitle(VISIT_HELD)).toBe('Undo 2 punches for Ayesha?');
    expect(undoBody(VISIT_HELD)).toBe(
      "Ayesha's Larkspur card goes back to 4 of 6, the reward is removed and the 20 XP from this visit is taken off. You cannot redo this.",
    );
    expect(undoBody({ ...VISIT_HELD, punchesAfter: 4, rewardsCreated: 0 })).toBe(
      "Ayesha's Larkspur card goes back to 2 of 6 and the 20 XP from this visit is taken off. You cannot redo this.",
    );
    expect(undoBody({ ...VISIT_HELD, punchesAfter: 4, rewardsCreated: 0, xpAdded: 0 })).toBe(
      "Ayesha's Larkspur card goes back to 2 of 6. You cannot redo this.",
    );
    expect(undoBody({ ...VISIT_HELD, punchesAdded: 14, rewardsCreated: 2 })).toContain(
      'the 2 rewards are removed',
    );
    expect(undoBody({ ...VISIT_HELD, customerName: 'Caffe member' })).toMatch(/^This customer's/);
  });

  it('describes the visit as added and the card after an undo', () => {
    expect(addedLine(VISIT_HELD)).toBe('2 punches, 1 reward ready');
    expect(addedLine({ ...VISIT_HELD, rewardsCreated: 0, punchesAfter: 4 })).toBe(
      '2 punches, card now 4 of 6',
    );
    expect(addedLine({ ...VISIT_HELD, punchesAdded: 5, punchesAfter: 3 })).toBe(
      '5 punches, 1 reward ready, new card at 3 of 6',
    );
    expect(undoneNotice('Ayesha Rana', 4, 6)).toBe("Undone. Ayesha's card is back to 4 of 6.");
  });

  it('counts the 10 minutes down', () => {
    const at = 1_000_000;
    expect(undoMinutesLeft(at, at)).toBe(10);
    expect(undoMinutesLeft(at, at + 3 * 60_000 + 1000)).toBe(7);
    expect(undoMinutesLeft(at, at + 10 * 60_000 - 1)).toBe(1);
    expect(undoMinutesLeft(at, at + 10 * 60_000)).toBe(0);
    // A clock that reads slightly behind never shows more than 10.
    expect(undoMinutesLeft(at, at - 5000)).toBe(10);
  });

  it('keeps the first time of a visit returned again', () => {
    const record = parseRecord({ ...RECORDED, repeat: true });
    if (record.status !== 'recorded') throw new Error('not recorded');
    expect(lastVisitFrom(record, 'Sana', VISIT_HELD, 500)).toBe(VISIT_HELD);
    expect(lastVisitFrom(record, 'Sana', null, 500)).toMatchObject({ recordedAt: 500, by: 'Sana' });
  });
});

// ---------------------------------------------------------------------------
describe('status copy', () => {
  const refusals = [
    scanProblem({ status: 'invalid_pass', reason: 'format' }),
    scanProblem({ status: 'invalid_pass', reason: 'device' }),
    scanProblem({ status: 'invalid_pass', reason: 'code' }),
    scanProblem({ status: 'code_used' }),
    scanProblem({ status: 'undone' }),
    scanProblem({ status: 'staff_here' }),
    connectionProblem('network'),
    connectionProblem('other'),
  ];

  it('has a title and a message for every scan status', () => {
    for (const problem of refusals) {
      expect(problem.title).toBeTruthy();
      expect(problem.message).toBeTruthy();
    }
    expect(new Set(refusals.map((p) => p.message)).size).toBe(refusals.length);
    expect(scanProblem({ status: 'undone' }).message).toContain('Ask for the next code');
  });

  it('has copy for every undo refusal', () => {
    for (const status of UNDO_REFUSALS) expect(undoRefusalCopy[status]).toBeTruthy();
  });

  it('keeps to plain copy', () => {
    const all = [
      ...refusals.flatMap((p) => [p.title, p.message]),
      ...Object.values(undoRefusalCopy),
      tooManyDrinks(20),
      repeatNotice,
      undoBody(VISIT_HELD),
    ];
    for (const line of all) {
      // No em dashes, exclamation marks or emoji, and nobody's gender is guessed.
      expect(line).not.toMatch(/[—!]|\p{Extended_Pictographic}/u);
      expect(line).not.toMatch(/\b(he|she|his|her|hers|him)\b/i);
    }
  });
});

// ---------------------------------------------------------------------------
describe('reading the server answers', () => {
  it('reads a scan, with no name or card yet', () => {
    expect(parseScan({ ...SCAN, customer: {}, member_since: null })).toMatchObject({
      status: 'ok',
      customerName: 'Caffe member',
      memberSince: null,
      xpDrinksLeft: 3,
    });
  });

  it('reads every refusal, and treats anything else as an error', () => {
    expect(parseScan({ status: 'invalid_pass', reason: 'code' })).toEqual({
      status: 'invalid_pass',
      reason: 'code',
    });
    expect(parseRecord({ status: 'too_many_drinks', max_drinks: 5 })).toEqual({
      status: 'too_many_drinks',
      maxDrinks: 5,
    });
    expect(parseRecord({ status: 'staff_here' })).toEqual({ status: 'staff_here' });
    for (const status of UNDO_REFUSALS) expect(parseUndo({ status })).toEqual({ status });
    for (const bad of [null, {}, { status: 'ok' }, { status: 'surprise' }]) {
      expect(parseScan(bad)).toEqual({ status: 'error', kind: 'other' });
      expect(parseRecord(bad)).toEqual({ status: 'error', kind: 'other' });
      expect(parseUndo(bad)).toEqual({ status: 'error', kind: 'other' });
    }
  });
});

// ---------------------------------------------------------------------------
type Rpcs = NonNullable<FakeOptions['rpcs']>;

/** Starts a shift on a counter phone with these answers for the loyalty functions. */
async function onShift(rpcs: Rpcs = {}) {
  await saveCounterConfig(CONFIG);
  const fake = fakeSupabase({
    rpcs: {
      counter_staff: () => ({
        data: {
          cafe_name: CONFIG.cafeName,
          staff: [{ id: BILAL, display_name: 'Bilal', role: 'barista' }],
        },
      }),
      counter_unlock: () => ({
        data: [{ status: 'ok', shift_token: TOKEN, expires_at: '2026-12-14T08:00:00Z' }],
      }),
      counter_lock: () => ({ data: true }),
      staff_scan: () => ({ data: SCAN }),
      staff_record_visit: () => ({ data: RECORDED }),
      staff_undo_visit: () => ({ data: UNDONE }),
      ...rpcs,
    },
  });
  await render(
    <AuthProvider client={fake.client}>
      <CounterProvider>
        <CounterScreen />
      </CounterProvider>
    </AuthProvider>,
  );
  await fireEvent.press(await screen.findByText('Bilal'));
  for (const digit of '1111') await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
  await screen.findByTestId('scanner');
  return fake;
}

async function scan(payload = PASS) {
  await fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', {
    type: 'qr',
    data: payload,
  });
}

/** Answers that change from one call to the next. */
function inTurn(...answers: RpcAnswer[]) {
  const queue = [...answers];
  return () => queue.shift() ?? answers[answers.length - 1];
}

const callsTo = (fake: ReturnType<typeof fakeSupabase>, name: string) =>
  fake.rpc.mock.calls.filter(([fn]) => fn === name).map(([, args]) => args);

describe('a scan on the counter', () => {
  it('shows the customer, adds the punches in two taps, then undoes them', async () => {
    const fake = await onShift();
    await scan();
    expect(await screen.findByText('Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByText(/\+92 300 ••• 4567 · member since 3 Sep/)).toBeOnTheScreen();
    expect(screen.getByText('Larkspur card 4 of 6 · 2 more for a reward')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 1 punch. Card goes to 5 of 6. +10 XP for Ayesha.',
    );
    expect(screen.getByRole('button', { name: 'Add 1 punch' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('drinks-more'));
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 2 punches. Card goes to 6 of 6, a reward will be ready. +20 XP for Ayesha.',
    );
    expect(screen.getAllByTestId('punch-cell-new')).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('scan-add'));
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_record_visit')).toEqual([
      { p_shift_token: TOKEN, p_payload: PASS, p_drinks: 2 },
    ]);
    expect(screen.getByText('2 punches, 1 reward ready')).toBeOnTheScreen();
    expect(screen.getByText(/by Bilal$/)).toBeOnTheScreen();
    expect(screen.getByText('Undo is available for 10 more minutes')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('added-undo'));
    expect(screen.getByText('Undo 2 punches for Ayesha?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('undo-keep'));
    expect(screen.queryByTestId('undo-confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId('added-undo'));
    await fireEvent.press(screen.getByTestId('undo-yes'));

    expect(await screen.findByText("Undone. Ayesha's card is back to 4 of 6.")).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_undo_visit')).toEqual([
      { p_shift_token: TOKEN, p_visit_id: VISIT },
    ]);
    expect(screen.queryByTestId('scanner-undo')).toBeNull();
  });

  it('reads one code once, however often the camera reports it', async () => {
    const fake = await onShift();
    const view = screen.getByTestId('scanner-camera');
    await act(async () => {
      view.props.onBarcodeScanned({ type: 'qr', data: PASS });
      view.props.onBarcodeScanned({ type: 'qr', data: PASS });
    });
    await screen.findByTestId('scan-result');
    expect(callsTo(fake, 'staff_scan')).toHaveLength(1);
  });

  it('keeps the undo on the scanner for 10 minutes, then drops it', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    await onShift();
    expect(screen.queryByTestId('scanner-undo')).toBeNull();
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-next'));
    expect(screen.getByText(/10 min left/)).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(3 * 60_000 + 1000);
    });
    expect(screen.getByText(/7 min left/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('scanner-undo'));
    expect(screen.getByText('Undo is available for 7 more minutes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('added-next'));

    // A touch keeps the phone from idle-locking first.
    await fireEvent(screen.getByTestId('counter'), 'touchStart');
    await act(async () => {
      jest.advanceTimersByTime(7 * 60_000);
    });
    expect(screen.queryByTestId('scanner-undo')).toBeNull();
  });

  it('lets the next barista undo the punch this phone recorded', async () => {
    await onShift();
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-next'));
    await fireEvent.press(screen.getByTestId('staff-settings'));
    await fireEvent.press(screen.getByTestId('counter-end-shift'));
    await fireEvent.press(await screen.findByText('Bilal'));
    for (const digit of '1111') await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
    expect(await screen.findByTestId('scanner-undo')).toBeOnTheScreen();
  });

  it.each([
    [{ status: 'invalid_pass', reason: 'format' }, 'Not a Caffe code'],
    [{ status: 'invalid_pass', reason: 'device' }, 'Signed out of Caffe'],
    [{ status: 'invalid_pass', reason: 'code' }, 'That code is out of date'],
    [{ status: 'code_used' }, 'Code already used'],
    [{ status: 'undone' }, 'That punch was undone'],
    [{ ...SCAN, is_staff_here: true }, 'They work here'],
  ])('says why %j added nothing, and scans again', async (answer, title) => {
    const fake = await onShift({ staff_scan: () => ({ data: answer }) });
    await scan();
    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_record_visit')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('problem-scan-again'));
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
  });

  it('shows the first result of a code already recorded', async () => {
    const fake = await onShift({
      staff_scan: () => ({ data: { ...SCAN, already_recorded: true } }),
      staff_record_visit: () => ({ data: { ...RECORDED, repeat: true } }),
    });
    await scan();
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByTestId('added-repeat')).toHaveTextContent(repeatNotice);
    expect(callsTo(fake, 'staff_record_visit')).toHaveLength(1);
  });

  it('stays on the result when Add fails, and the retry is safe', async () => {
    const fake = await onShift({
      staff_record_visit: inTurn({ error: { code: '' } }, { data: { ...RECORDED, repeat: true } }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(
      'Could not reach Caffe. Tap Add again. The same code is never counted twice.',
    );
    await fireEvent.press(screen.getByTestId('scan-add'));
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_record_visit')).toHaveLength(2);
  });

  it('says when the order is over the limit and lowers it', async () => {
    await onShift({
      staff_record_visit: () => ({ data: { status: 'too_many_drinks', max_drinks: 2 } }),
    });
    await scan();
    await screen.findByTestId('scan-result');
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('drinks-more'));
    await fireEvent.press(screen.getByTestId('scan-add'));
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(tooManyDrinks(2));
    expect(screen.getByRole('button', { name: 'Add 2 punches' })).toBeOnTheScreen();
  });

  it('keeps the drinks between 1 and the café limit', async () => {
    await onShift({ staff_scan: () => ({ data: { ...SCAN, max_drinks: 3 } }) });
    await scan();
    await screen.findByTestId('scan-result');
    expect(screen.getByTestId('drinks-less').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    for (let i = 0; i < 5; i++) await fireEvent.press(screen.getByTestId('drinks-more'));
    expect(screen.getByRole('button', { name: 'Add 3 punches' })).toBeOnTheScreen();
  });

  it.each<[string, Rpcs]>([
    ['a scan', { staff_scan: () => ({ error: { code: 'CF003' } }) }],
    ['Add', { staff_record_visit: () => ({ error: { code: 'CF003' } }) }],
    ['an undo', { staff_undo_visit: () => ({ error: { code: 'CF003' } }) }],
  ])('returns to the name list when %s finds the shift over', async (step, rpcs) => {
    await onShift(rpcs);
    await scan();
    if (step !== 'a scan') await fireEvent.press(await screen.findByTestId('scan-add'));
    if (step === 'an undo') {
      await fireEvent.press(await screen.findByTestId('added-undo'));
      await fireEvent.press(screen.getByTestId('undo-yes'));
    }
    expect(await screen.findByText(counterCopy.shiftEnded)).toBeOnTheScreen();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
  });

  it.each(UNDO_REFUSALS)('explains an undo refused as %s and stops offering it', async (status) => {
    await onShift({ staff_undo_visit: () => ({ data: { status } }) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-undo'));
    await fireEvent.press(screen.getByTestId('undo-yes'));
    expect(await screen.findByTestId('undo-error')).toHaveTextContent(undoRefusalCopy[status]);
    expect(screen.queryByTestId('added-undo')).toBeNull();
    await fireEvent.press(screen.getByTestId('added-next'));
    expect(screen.queryByTestId('scanner-undo')).toBeNull();
  });

  it('keeps the undo when the server cannot be reached', async () => {
    await onShift({ staff_undo_visit: () => ({ error: { code: '' } }) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-undo'));
    await fireEvent.press(screen.getByTestId('undo-yes'));
    expect(await screen.findByTestId('undo-error')).toHaveTextContent(counterCopy.network);
    expect(screen.getByTestId('added-undo')).toBeOnTheScreen();
  });

  it('goes back to the scanner with Android Back', async () => {
    const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
      handlers.push(handler);
      return { remove: () => handlers.splice(handlers.indexOf(handler), 1) };
    });
    await onShift();
    await scan();
    await screen.findByTestId('scan-result');
    await act(async () => {
      // Newest first, until one handles it, as on a phone.
      [...handlers]
        .reverse()
        .some((handler) => handler({ timeStamp: Date.now() } as never) === true);
    });
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
    spy.mockRestore();
  });

  it('cancels a result without recording anything', async () => {
    const fake = await onShift();
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-cancel'));
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_record_visit')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('the camera', () => {
  it('reads QR codes only, with a torch', async () => {
    await onShift();
    const view = screen.getByTestId('scanner-camera');
    expect(view.props.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
    expect(view.props.enableTorch).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on torch' }));
    expect(screen.getByTestId('scanner-camera').props.enableTorch).toBe(true);
  });

  it('asks for the camera before it can', async () => {
    camera.__setPermission({ granted: false, canAskAgain: true, status: 'undetermined' });
    await onShift();
    expect(screen.queryByTestId('scanner-camera')).toBeNull();
    await fireEvent.press(screen.getByTestId('scanner-allow'));
    expect(camera.__request).toHaveBeenCalled();
  });

  it('explains how to turn the camera on after it was refused', async () => {
    camera.__setPermission({ granted: false, canAskAgain: false, status: 'denied' });
    await onShift();
    expect(screen.getByText('Camera access is off')).toBeOnTheScreen();
    expect(screen.getByTestId('scanner-open-settings')).toBeOnTheScreen();
    expect(screen.queryByTestId('scanner-allow')).toBeNull();
    // The shift still works around it.
    expect(screen.getByRole('button', { name: 'Staff settings' })).toBeOnTheScreen();
  });

  it('waits while the permission is loading, and offers a retry if the camera fails', async () => {
    camera.__setPermission(null);
    await onShift();
    expect(screen.getByLabelText('Starting the camera')).toBeOnTheScreen();

    camera.__setPermission();
    await fireEvent.press(screen.getByTestId('staff-settings'));
    await fireEvent.press(screen.getByTestId('settings-close'));
    await act(async () => {
      screen.getByTestId('scanner-camera').props.onMountError({ message: 'no camera' });
    });
    await waitFor(() => expect(screen.getByText('The camera could not start')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
  });
});
