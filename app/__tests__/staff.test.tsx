import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Camera from 'expo-camera';
import * as SecureStore from 'expo-secure-store';
import { BackHandler } from 'react-native';

import CounterScreen from '../src/app/counter';
import { AuthProvider } from '../src/lib/auth';
import { counterCopy, saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { haptics } from '../src/lib/haptics';
import { lahoreMoment } from '../src/lib/lahore';
import {
  addedLine,
  cardCups,
  cardLine,
  cardPreview,
  connectionProblem,
  customerAddedLine,
  customerLine,
  formatDay,
  formatTime,
  initials,
  lastVisitFrom,
  newCardLine,
  noInviteLine,
  notAddedCopy,
  previewLine,
  punchesBefore,
  redeemLabel,
  redeemProblem,
  repeatNotice,
  rewardLine,
  scanProblem,
  shortName,
  tooManyDrinks,
  undoBody,
  undoMinutesLeft,
  undoneNotice,
  undoRefusalCopy,
  undoTitle,
  whenLine,
  type LastVisit,
} from '../src/lib/staffCopy';
import {
  parseAdd,
  parseRecord,
  parseRedeem,
  parseScan,
  parseUndo,
  UNDO_REFUSALS,
  type CardState,
} from '../src/lib/staffVisits';
import { fakeSupabase, type FakeOptions, type RpcAnswer } from '../testing/fakeSupabase';

let mockPathname = '/counter';
// Adding a customer by number is switched off (lib/phoneCodes); it is tested for the day it is on.
jest.mock('../src/lib/phoneCodes', () => ({ PHONE_CODES: true }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => mockPathname,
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
/** The cups are drawing: the line under them says it to screen readers. */
const HIDDEN = { includeHiddenElements: true };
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

const card = (punches: number, rewards: object[] = []) => ({
  brand_id: 'b0000000-0000-4000-8000-000000000001',
  brand_name: 'Larkspur',
  slots: 6,
  reward_text: '6 punches = 1 free drink',
  punches,
  rewards_ready: rewards.length,
  rewards,
});
const reward = (id: string, expires = '2027-03-13T00:00:00+00:00') => ({
  id,
  reward_text: '6 punches = 1 free drink',
  expires_at: expires,
});

/** The same card as the screens hold it. */
const held = (punches: number, rewards: CardState['rewards'] = []): CardState => ({
  brandName: 'Larkspur',
  slots: 6,
  gives: '1 free drink',
  punches,
  rewards,
});
const ready = { id: 'r1', item: '1 free drink', expiresAt: '2027-03-13T00:00:00+00:00' };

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
  recordedAt: 0,
  by: 'Bilal',
};

beforeEach(async () => {
  jest.clearAllMocks();
  secureStoreReset();
  camera.__setPermission();
  mockPathname = '/counter';
});

afterEach(() => {
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------
describe('card preview', () => {
  it('works out rewards and where the card ends up', () => {
    expect(cardPreview(4, 6, 1)).toEqual({ rewards: 0, after: 5 });
    expect(cardPreview(4, 6, 2)).toEqual({ rewards: 1, after: 0 });
    expect(cardPreview(4, 6, 5)).toEqual({ rewards: 1, after: 3 });
    expect(cardPreview(0, 6, 20)).toEqual({ rewards: 3, after: 2 });
  });

  it('fills a started card at its own slots, and the next at the café’s new number', () => {
    expect(cardPreview(4, 6, 1, 8)).toEqual({ rewards: 0, after: 5 });
    expect(cardPreview(4, 6, 9, 8)).toEqual({ rewards: 1, after: 7 });
    expect(cardPreview(9, 10, 14, 6)).toEqual({ rewards: 3, after: 1 });
    const scan = parseScan({ ...SCAN, new_card_slots: 8 });
    if (scan.status !== 'ok') throw new Error('not ok');
    expect(previewLine(scan.card, 1)).toBe('Adds 1 punch. Card goes to 5 of 6.');
    expect(previewLine(scan.card, 9)).toBe(
      'Adds 9 punches. 1 free drink will be ready, and 7 punches go on a new card.',
    );
    expect(parseScan({ ...SCAN, new_card_slots: 6 })).toEqual(parseScan(SCAN));
  });

  it('marks the cups punched and about to be', () => {
    expect(cardCups(held(4), 1)).toEqual({ have: 4, pending: 1 });
    expect(cardCups(held(4), 9)).toEqual({ have: 4, pending: 2 });
    // A card that filled is a reward and a new card at 0.
    expect(cardCups(held(0, [ready]), 2)).toEqual({ have: 0, pending: 2 });
    expect(cardCups(held(1, [ready]), 2)).toEqual({ have: 1, pending: 2 });
  });

  it('shows the new card beside a reward that waits', () => {
    const full = held(0, [ready]);
    expect(cardLine(full)).toBe('Larkspur card 0 of 6');
    expect(previewLine(full, 2)).toBe('Adds 2 punches. Card goes to 2 of 6.');
    expect(previewLine(full, 6)).toMatch(/a free drink will be ready/);
    expect(rewardLine([ready])).toBe('Reward ready: 1 free drink');
    expect(rewardLine([ready, ready])).toBe('2 rewards ready: 1 free drink each');
  });

  it.each<[number, number, string]>([
    [2, 2, 'Adds 2 punches. Card goes to 4 of 6.'],
    [4, 1, 'Adds 1 punch. Card goes to 5 of 6.'],
    [4, 2, 'Adds 2 punches. Card goes to 6 of 6, a free drink will be ready.'],
    [4, 5, 'Adds 5 punches. 1 free drink will be ready, and 3 punches go on a new card.'],
    [4, 3, 'Adds 3 punches. 1 free drink will be ready, and 1 punch goes on a new card.'],
    [4, 14, 'Adds 14 punches. 3 free drinks will be ready.'],
  ])('from %i punches, adding %i', (punches, drinks, line) => {
    expect(previewLine(held(punches), drinks)).toBe(line);
  });

  it("uses the café's own words for what a full card gives", () => {
    const giving = (gives: string | null) => ({ ...held(4), gives });
    expect(redeemLabel('1 free drink')).toBe('Redeem free drink');
    expect(redeemLabel('1 slice of cake')).toBe('Redeem slice of cake');
    expect(redeemLabel('Half off a cake')).toBe('Redeem reward');
    expect(cardLine(giving('1 iced latte'))).toMatch(/· 2 more for an iced latte$/);
    expect(cardLine(giving('Half off a cake'))).toMatch(/· 2 more for a reward$/);
    expect(cardLine(giving(null))).toMatch(/· 2 more for a reward$/);
    // It has no plural of its own to use.
    expect(previewLine(giving('1 slice of cake'), 14)).toBe(
      'Adds 14 punches. 3 rewards will be ready.',
    );
  });

  it('describes the card and the customer', () => {
    expect(cardLine(held(4))).toBe('Larkspur card 4 of 6 · 2 more for a drink');
    expect(customerLine('+92 300 ••• 4567', '2026-09-03T10:00:00Z')).toMatch(
      /^\+92 300 ••• 4567 · member since 3 Sep/,
    );
    expect(customerLine('+92 300 ••• 4567', null)).toBe('+92 300 ••• 4567 · new card');
    expect(formatDay('2025-09-03T10:00:00Z', new Date('2026-12-13T10:00:00Z'))).toBe('3 Sep 2025');
    expect(formatTime(lahoreMoment(2026, 11, 13, 20, 14))).toBe('8:14 pm');
    expect(formatTime(lahoreMoment(2026, 11, 13, 0, 5))).toBe('12:05 am');
    expect(formatTime(lahoreMoment(2026, 11, 13, 12, 0))).toBe('12:00 pm');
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

  it('goes back to the slots of the card the visit filled', () => {
    // A card of 10 at 9 and 14 drinks, the café now at 6: cards of 10, 6 and 6, and one punch.
    const record = parseRecord({
      ...RECORDED,
      punches_added: 14,
      rewards_created: [10, 6, 6].map((slots, i) => ({ id: `r${i}`, expires_at: '2027', slots })),
      card: card(1),
    });
    if (record.status !== 'recorded') throw new Error('not recorded');
    const visit = lastVisitFrom(record, 'Sana', null, 500);
    expect(punchesBefore(visit)).toBe(9);
    expect(undoBody(visit)).toContain('card goes back to 9 of 10');
    expect(addedLine(visit)).toBe('14 punches, 3 rewards ready, new card at 1 of 6');
  });

  it('uses the customer name and says everything the undo takes back', () => {
    expect(undoTitle(VISIT_HELD)).toBe('Undo 2 punches for Ayesha?');
    expect(undoBody(VISIT_HELD)).toBe(
      "Ayesha's Larkspur card goes back to 4 of 6, and the reward is removed. Punches they shared from this order go too. You cannot redo this.",
    );
    expect(undoBody({ ...VISIT_HELD, punchesAfter: 4, rewardsCreated: 0 })).toBe(
      "Ayesha's Larkspur card goes back to 2 of 6. Punches they shared from this order go too. You cannot redo this.",
    );
    expect(undoBody({ ...VISIT_HELD, punchesAdded: 14, rewardsCreated: 2 })).toContain(
      'the 2 rewards are removed',
    );
    expect(undoBody({ ...VISIT_HELD, customerName: 'Commotion member' })).toMatch(
      /^This customer's/,
    );
  });

  it('describes the visit as added and the card after an undo', () => {
    expect(addedLine(VISIT_HELD)).toBe('2 punches, card now 6 of 6, 1 reward ready');
    expect(addedLine({ ...VISIT_HELD, punchesAdded: 12, rewardsCreated: 2 })).toBe(
      '12 punches, 2 rewards ready',
    );
    expect(addedLine({ ...VISIT_HELD, rewardsCreated: 0, punchesAfter: 4 })).toBe(
      '2 punches, card now 4 of 6',
    );
    expect(addedLine({ ...VISIT_HELD, punchesAdded: 5, punchesAfter: 3 })).toBe(
      '5 punches, 1 reward ready, new card at 3 of 6',
    );
    expect(undoneNotice('Ayesha Rana', 4, 6)).toBe("Undone. Ayesha's card is back to 4 of 6.");
    expect(whenLine({ ...VISIT_HELD, by: 'Bilal Ahmed' })).toMatch(/ [ap]m by Bilal$/);
    expect(whenLine({ ...VISIT_HELD, by: null })).toMatch(/ [ap]m$/);
  });

  it('says what became of the punches the payer had shared', () => {
    expect(undoneNotice('Ayesha Rana', 4, 6, { back: 1, kept: 0 })).toBe(
      "Undone. Ayesha's card is back to 4 of 6. The 1 punch they shared from this order is off the friend's card too.",
    );
    expect(undoneNotice('Ayesha Rana', 4, 6, { back: 0, kept: 2 })).toBe(
      "Undone. Ayesha's card is back to 4 of 6. 2 punches they shared stay: the friend has used the reward.",
    );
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
    ...(['format', 'device', 'code'] as const).map((reason) =>
      scanProblem({ status: 'invalid_pass', reason }, 'add'),
    ),
  ];
  const rewards = [
    redeemProblem({
      status: 'already_redeemed',
      redeemedAt: '2026-09-03T10:00:00Z',
      cafeName: 'Elm',
    }),
    redeemProblem({ status: 'expired', expiresAt: '2026-09-03T10:00:00Z' }),
    redeemProblem({ status: 'not_found' }),
    redeemProblem({ status: 'not_this_customer' }),
    redeemProblem({ status: 'other_brand' }),
  ];

  it('has a title and a message for every scan status', () => {
    // Every one says that nothing was added, and none is a sentence that fits them all.
    for (const problem of [...refusals, ...rewards]) {
      expect(problem.title).toBeTruthy();
      expect(problem.message).toMatch(/^Nothing was added\. \S/);
    }
    const titles = refusals.slice(0, 8).map((p) => p.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(rewards.map((p) => p.title)).size).toBe(rewards.length);
    for (const reason of ['format', 'device', 'code'] as const) {
      expect(scanProblem({ status: 'invalid_pass', reason }, 'redeem').message).toMatch(
        /^The reward was not used\. Ask them|^The reward was not used\. It changed/,
      );
    }
    expect(scanProblem({ status: 'undone' }).message).toContain('Ask them for the next code');
  });

  it('says when a reward that was used just now was used', () => {
    const now = new Date(lahoreMoment(2026, 11, 13, 20, 15));
    const at = new Date(lahoreMoment(2026, 11, 13, 20, 14)).toISOString();
    expect(
      redeemProblem({ status: 'already_redeemed', redeemedAt: at, cafeName: 'Larkspur' }, now)
        .title,
    ).toBe('Reward used today at 8:14 pm at Larkspur');
  });

  it('has copy for every undo refusal', () => {
    const lines = UNDO_REFUSALS.map((status) => undoRefusalCopy[status]);
    expect(new Set(lines).size).toBe(UNDO_REFUSALS.length);
    for (const line of lines) expect(line).toBeTruthy();
  });

  it('keeps to plain copy', () => {
    const all = [
      ...refusals.flatMap((p) => [p.title, p.message]),
      ...Object.values(undoRefusalCopy),
      ...Object.values(notAddedCopy('has_app', 'Larkspur Coffee')),
      ...Object.values(notAddedCopy('staff_here', 'Larkspur Coffee')),
      ...Object.values(notAddedCopy('day_limit', 'Larkspur Coffee')),
      noInviteLine,
      newCardLine(1),
      newCardLine(8),
      ...rewards.flatMap((p) => [p.title, p.message]),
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
      customerName: 'Commotion member',
      memberSince: null,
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
    for (const status of ['invalid_phone', 'staff_here', 'has_app', 'day_limit', 'undone']) {
      expect(parseAdd({ status })).toEqual({ status });
    }
    expect(parseAdd({ status: 'too_many_drinks', max_drinks: 5 })).toMatchObject({ maxDrinks: 5 });
    for (const status of ['not_found', 'not_this_customer', 'other_brand']) {
      expect(parseRedeem({ status })).toEqual({ status });
    }
    for (const bad of [null, {}, { status: 'ok' }, { status: 'surprise' }]) {
      expect(parseScan(bad)).toEqual({ status: 'error', kind: 'unread' });
      expect(parseRecord(bad)).toEqual({ status: 'error', kind: 'unread' });
      expect(parseUndo(bad)).toEqual({ status: 'error', kind: 'unread' });
      expect(parseRedeem(bad)).toEqual({ status: 'error', kind: 'unread' });
      expect(parseAdd(bad)).toEqual({ status: 'error', kind: 'unread' });
    }
  });
});

// ---------------------------------------------------------------------------
type Rpcs = NonNullable<FakeOptions['rpcs']>;

const ADDED = {
  ...RECORDED,
  status: 'added',
  customer: { phone: '+923000000031' },
  rewards_created: [],
  card: card(2),
  invite_sent: true,
};

/** Starts a shift on a counter phone with these answers for the loyalty functions. */
async function onShift(rpcs: Rpcs = {}, functions: FakeOptions['functions'] = {}) {
  await saveCounterConfig(CONFIG);
  const fake = fakeSupabase({
    functions,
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
    expect(screen.getByText('Larkspur card 4 of 6 · 2 more for a drink')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 1 punch. Card goes to 5 of 6.',
    );
    expect(screen.getByRole('button', { name: 'Add 1 punch' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('drinks-more'));
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 2 punches. Card goes to 6 of 6, a free drink will be ready.',
    );
    expect(screen.getAllByTestId('cup-pending', HIDDEN)).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('scan-add'));
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_record_visit')).toEqual([
      { p_shift_token: TOKEN, p_payload: PASS, p_drinks: 2 },
    ]);
    expect(screen.getByText('2 punches, card now 6 of 6, 1 reward ready')).toBeOnTheScreen();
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
    await fireEvent.press(screen.getByTestId('counter-end-shift'));
    await fireEvent.press(await screen.findByText('Bilal'));
    for (const digit of '1111') await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
    expect(await screen.findByTestId('scanner-undo')).toBeOnTheScreen();
  });

  it.each([
    [{ status: 'invalid_pass', reason: 'format' }, 'Not a Commotion code'],
    [{ status: 'invalid_pass', reason: 'device' }, 'Signed out of Commotion'],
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
      'No answer from Commotion. Tap Add again: it is never added twice.',
    );
    await fireEvent.press(screen.getByTestId('drinks-more'));
    await fireEvent.press(screen.getByTestId('scan-add'));
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    // It is the order that was asked for, not a code scanned twice.
    expect(screen.queryByTestId('added-repeat')).toBeNull();
    expect(screen.queryByTestId('added-note')).toBeNull();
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
    expect(await screen.findByText(counterCopy.shiftEndedFirst)).toBeOnTheScreen();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
  });

  it.each(UNDO_REFUSALS)('explains an undo refused as %s and stops offering it', async (status) => {
    await onShift({ staff_undo_visit: () => ({ data: { status } }) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-undo'));
    await fireEvent.press(screen.getByTestId('undo-yes'));
    expect(await screen.findByTestId('undo-refused')).toHaveTextContent(undoRefusalCopy[status]);
    expect(screen.queryByText(/^Undo is available/)).toBeNull();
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
    expect(await screen.findByTestId('undo-error')).toHaveTextContent(
      'No answer from Commotion. Tap Undo again: it never comes off twice.',
    );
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
    expect(screen.getByText(/^Turn on the camera for Commotion/)).toBeOnTheScreen();
    expect(screen.getByTestId('scanner-open-settings')).toBeOnTheScreen();
    expect(screen.queryByTestId('scanner-allow')).toBeNull();
    // The shift still works around it.
    expect(screen.getByRole('button', { name: 'Add a new customer' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'End shift' })).toBeOnTheScreen();
  });

  it('waits while the permission is loading, and offers a retry if the camera fails', async () => {
    camera.__setPermission(null);
    await onShift();
    expect(screen.getByLabelText('Starting the camera')).toBeOnTheScreen();

    camera.__setPermission();
    await fireEvent.press(screen.getByTestId('scanner-add'));
    await fireEvent.press(screen.getByTestId('add-close'));
    await act(async () => {
      screen.getByTestId('scanner-camera').props.onMountError({ message: 'no camera' });
    });
    await waitFor(() => expect(screen.getByText('The camera could not start')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
  });
});

describe('the camera behind another screen', () => {
  const again = (fake: Awaited<ReturnType<typeof onShift>>) =>
    screen.rerender(
      <AuthProvider client={fake.client}>
        <CounterProvider>
          <CounterScreen />
        </CounterProvider>
      </AuthProvider>,
    );

  it('stops with its torch while the preview page is over it, and starts again on return', async () => {
    const fake = await onShift();
    await fireEvent.press(screen.getByTestId('scanner-torch'));

    mockPathname = '/preview';
    await again(fake);
    expect(screen.queryByTestId('scanner-camera')).toBeNull();
    expect(screen.queryByTestId('scanner-torch')).toBeNull();
    // Still mounted under the preview page, with the shift as it was.
    expect(screen.getByTestId('scanner')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_scan')).toHaveLength(0);

    mockPathname = '/counter';
    await again(fake);
    expect(screen.getByTestId('scanner-camera').props.enableTorch).toBe(true);
    await scan();
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------
const FULL = { ...SCAN, card: card(0, [reward('r1')]) };
const REDEEMED = {
  status: 'redeemed',
  reward: {
    id: 'r1',
    reward_text: '6 punches = 1 free drink',
    redeemed_at: '2026-12-15T12:00:00Z',
  },
  customer: { display_name: 'Ayesha Rana' },
  card: card(0),
};

describe('a reward on the counter', () => {
  it('redeems the one that runs out first, then takes the drinks of the same order', async () => {
    const success = jest.spyOn(haptics, 'success');
    const two = {
      ...SCAN,
      card: card(1, [reward('late'), reward('soon', '2026-12-20T00:00:00Z')]),
    };
    const fake = await onShift({
      staff_scan: inTurn({ data: two }, { data: { ...SCAN, card: card(1, [reward('late')]) } }),
      staff_redeem_reward: () => ({ data: { ...REDEEMED, card: card(1, [reward('late')]) } }),
    });
    await scan();
    expect(await screen.findByText('2 rewards ready: 1 free drink each')).toBeOnTheScreen();
    success.mockClear();
    await fireEvent.press(screen.getByTestId('scan-redeem'));
    expect(await screen.findByText('Reward redeemed: 1 free drink')).toBeOnTheScreen();
    expect(success).toHaveBeenCalledTimes(1);
    expect(callsTo(fake, 'staff_redeem_reward')).toEqual([
      { p_shift_token: TOKEN, p_payload: PASS, p_reward_id: 'soon' },
    ]);
    expect(screen.queryByTestId('drinks')).toBeNull();
    expect(screen.getByRole('button', { name: 'Scan next customer' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('redeem-add-drinks'));
    expect(await screen.findByTestId('drinks')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_scan').map((args) => args?.p_payload)).toEqual([PASS, PASS]);
    expect(screen.getByRole('button', { name: 'Add 1 punch instead' })).toBeOnTheScreen();
  });

  it('keeps the reward when the drinks are added instead', async () => {
    const fake = await onShift({ staff_scan: () => ({ data: FULL }) });
    await scan();
    expect(await screen.findByText('Larkspur card 0 of 6')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Redeem free drink' })).toBeOnTheScreen();
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 1 punch. Card goes to 1 of 6.',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Add 1 punch instead' }));
    expect(await screen.findByTestId('punches-added')).toBeOnTheScreen();
    expect(callsTo(fake, 'staff_redeem_reward')).toHaveLength(0);
  });

  it.each([
    [
      { status: 'already_redeemed', redeemed_at: '2026-09-03T10:00:00Z', cafe_name: 'Elm Café' },
      /^Reward used on 3 Sep( 2026)? at Elm Café$/,
    ],
    [{ status: 'expired', expires_at: '2026-09-03T10:00:00Z' }, /^This reward expired on 3 Sep/],
    [{ status: 'other_brand' }, 'This reward is from another café'],
    [{ status: 'not_found' }, 'This reward is gone'],
    [{ status: 'not_this_customer' }, 'This reward is somebody else\u2019s'],
  ])('says why it could not be used, and still takes the order: %j', async (answer, words) => {
    const warning = jest.spyOn(haptics, 'warning');
    await onShift({
      staff_scan: () => ({ data: FULL }),
      staff_redeem_reward: () => ({ data: answer }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('scan-redeem')).toBeNull();
    expect(screen.queryByTestId('reward-bar')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add 1 punch' }));
    expect(await screen.findByTestId('punches-added')).toBeOnTheScreen();
  });

  it('is never used twice: a try whose answer was lost counts when tried again', async () => {
    const used = (cafe: string) => ({
      data: { status: 'already_redeemed', redeemed_at: '2026-12-15T12:00:00Z', cafe_name: cafe },
    });
    await onShift({
      staff_scan: () => ({ data: FULL }),
      staff_redeem_reward: inTurn({ error: { code: '' } }, used(CONFIG.cafeName)),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(
      'No answer from Commotion. Tap Redeem again: a reward is never used twice.',
    );
    await fireEvent.press(screen.getByTestId('scan-redeem'));
    expect(await screen.findByText('Reward redeemed: 1 free drink')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-card-line')).toHaveTextContent(/^Larkspur card 0 of 6/);
  });

  it('shows the out of date problem when the code has gone stale', async () => {
    await onShift({
      staff_scan: () => ({ data: FULL }),
      staff_redeem_reward: () => ({ data: { status: 'invalid_pass', reason: 'code' } }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    expect(await screen.findByText('That code is out of date')).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------
describe('adding a customer on the test server', () => {
  type Answers = NonNullable<FakeOptions['functions']>[string];
  const bodies = (fake: Awaited<ReturnType<typeof onShift>>) =>
    fake.invoke.mock.calls.map(
      ([name, { body }]) => ({ name, ...body }) as Record<string, unknown>,
    );
  async function addForm(answers: Answers, number = '0300 0000031') {
    const fake = await onShift({}, { 'staff-add-customer': answers });
    await fireEvent.press(screen.getByTestId('scanner-add'));
    await fireEvent.changeText(screen.getByTestId('add-phone'), number);
    return fake;
  }
  const send = () => fireEvent.press(screen.getByTestId('add-send'));

  it('sends the number, the drinks and a request id to staff-add-customer', async () => {
    const fake = await addForm(() => ({ data: ADDED }));
    expect(screen.getByTestId('add-preview')).toHaveTextContent('Their card starts with 1 punch.');
    await fireEvent.press(screen.getByTestId('add-drinks-more'));
    await send();
    expect(await screen.findByText('Customer added')).toBeOnTheScreen();
    expect(bodies(fake)).toEqual([
      {
        name: 'staff-add-customer',
        shift_token: TOKEN,
        phone: '+923000000031',
        drinks: 2,
        request_id: expect.stringMatching(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/),
      },
    ]);
    expect(screen.getByText('Larkspur card 2 of 6')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Their Larkspur card has 2 punches. A link is on its way to +92 300 ••• 0031.',
      ),
    ).toBeOnTheScreen();

    // It is a visit like any other: the scanner offers to undo it.
    await fireEvent.press(screen.getByTestId('add-result-next'));
    await fireEvent.press(screen.getByTestId('scanner-undo'));
    await fireEvent.press(screen.getByTestId('added-undo'));
    expect(screen.getByText('Undo 2 punches for this customer?')).toBeOnTheScreen();
  });

  it('checks the number before anything is sent', async () => {
    const fake = await addForm(() => ({ data: ADDED }), '300 00000');
    await send();
    expect(screen.getByText('Type 10 digits starting with 3.')).toBeOnTheScreen();
    expect(fake.invoke).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('add-phone'), '300 0000031');
    expect(screen.queryByText('Type 10 digits starting with 3.')).toBeNull();
  });

  it('asks as the same request after no answer, and as a new one for another number', async () => {
    const fake = await addForm(
      inTurn({ error: { code: '' } }, { error: { code: 'account_failed' } }, { data: ADDED }),
    );
    await send();
    expect(await screen.findByTestId('add-error')).toHaveTextContent(
      'Could not reach Commotion. Tap Send invite again. Nobody is added twice.',
    );
    await send();
    expect(await screen.findByTestId('add-error')).toHaveTextContent(/^Something went wrong\./);
    await fireEvent.changeText(screen.getByTestId('add-phone'), '300 0000032');
    await send();
    expect(await screen.findByText('Customer added')).toBeOnTheScreen();
    const [first, second, third] = bodies(fake).map((body) => body.request_id);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it.each([
    ['has_app', 'Already on Commotion', 'Scan code'],
    ['staff_here', 'Works at Larkspur Coffee', 'Scan next customer'],
    ['day_limit', 'No more numbers today', 'Scan next customer'],
  ])('says why a number was not added: %s', async (status, title, next) => {
    await addForm(() => ({ data: { status } }));
    await send();
    expect(await screen.findByText(title)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: next }));
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
    expect(screen.queryByTestId('scanner-undo')).toBeNull();
  });

  it('stays on the form for a refused number, too many drinks and an undone visit', async () => {
    const fake = await addForm(
      inTurn(
        { data: { status: 'invalid_phone' } },
        { data: { status: 'too_many_drinks', max_drinks: 2 } },
        { data: { status: 'undone' } },
      ),
    );
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('add-drinks-more'));
    await send();
    expect(await screen.findByText('Type 10 digits starting with 3.')).toBeOnTheScreen();
    await send();
    expect(await screen.findByTestId('add-error')).toHaveTextContent(tooManyDrinks(2));
    expect(screen.getByTestId('add-drinks-value')).toHaveTextContent('2');
    await send();
    expect(await screen.findByTestId('add-error')).toHaveTextContent(/^That visit was undone/);
    expect(new Set(bodies(fake).map((body) => body.request_id)).size).toBe(3);
  });

  it('says so when no new message went out', async () => {
    await addForm(() => ({ data: { ...ADDED, invite_sent: false } }));
    await send();
    expect(await screen.findByTestId('add-not-sent')).toHaveTextContent(noInviteLine);
    expect(screen.getByText('Their Larkspur card has 2 punches.')).toBeOnTheScreen();
  });

  it('describes a card that filled as they were added', () => {
    const added = (drinks: number, state: object) => {
      const answer = parseAdd({ ...ADDED, punches_added: drinks, card: state });
      if (answer.status !== 'added') throw new Error(answer.status);
      return customerAddedLine(answer);
    };
    expect(added(6, card(0, [reward('r1')]))).toBe(
      'Their Larkspur card is full, with 1 reward ready. A link is on its way to +92 300 ••• 0031.',
    );
    expect(added(8, card(2, [reward('r1')]))).toMatch(/^Their Larkspur card has 2 punches and 1 r/);
  });
});

// ---------------------------------------------------------------------------
describe('a shift that ends while the server is asked', () => {
  /** An answer that comes when the test says so. */
  function later(answer: RpcAnswer) {
    let give = () => {};
    const wait = new Promise<RpcAnswer>((resolve) => {
      give = () => resolve(answer);
    });
    return { ask: () => wait, arrive: () => act(async () => give()) };
  }
  const tenMinutes = () =>
    act(async () => {
      jest.advanceTimersByTime(10 * 60_000);
    });
  async function unlockAgain() {
    await fireEvent.press(await screen.findByText('Bilal'));
    for (const digit of '1111') await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
    await screen.findByTestId('scanner');
  }

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
  });

  it('goes to the name list mid-scan, and a late answer cannot pull it back', async () => {
    const slow = later({ data: SCAN });
    await onShift({ staff_scan: slow.ask });
    await scan();
    expect(screen.getByTestId('scan-checking')).toBeOnTheScreen();
    await tenMinutes();
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    await slow.arrive();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
    expect(screen.queryByText('Ayesha Rana')).toBeNull();
  });

  it('tells the next shift of an Add that was never answered, though its answer comes in the end', async () => {
    const slow = later({ data: RECORDED });
    const scans = [SCAN, { ...SCAN, last_visit: { at: '2026-12-13T20:00:00Z', drinks: 1 } }];
    await onShift({
      staff_scan: () => ({ data: scans.shift() ?? SCAN }),
      staff_record_visit: slow.ask,
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await tenMinutes();
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    await slow.arrive();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
    await unlockAgain();
    // The request was stopped after 10 seconds, so the phone asks the card.
    expect(screen.getByTestId('scanner-notice')).toHaveTextContent(/^No answer yet for Ayesha\./);
    await scan();
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      /^The last try went through/,
    );
  });

  it('keeps a customer added as the shift ended', async () => {
    const slow = later({ data: ADDED });
    await onShift({}, { 'staff-add-customer': slow.ask });
    await fireEvent.press(screen.getByTestId('scanner-add'));
    await fireEvent.changeText(screen.getByTestId('add-phone'), '300 0000031');
    await fireEvent.press(screen.getByTestId('add-send'));
    await tenMinutes();
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    await slow.arrive();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
    await unlockAgain();
    await fireEvent.press(screen.getByTestId('scanner-undo'));
    expect(screen.getByText('2 punches added for +92 300 ••• 0031')).toBeOnTheScreen();
  });

  it('goes to the name list mid-redeem', async () => {
    const slow = later({ data: REDEEMED });
    await onShift({ staff_scan: () => ({ data: FULL }), staff_redeem_reward: slow.ask });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    await tenMinutes();
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    await slow.arrive();
    expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
    expect(screen.queryByTestId('reward-redeemed')).toBeNull();
  });

  it.each(['redeem', 'add'])(
    'keeps the last visit when a %s finds the shift over',
    async (what) => {
      const over = () => ({ error: { code: 'CF003' } });
      await onShift(
        { staff_scan: () => ({ data: FULL }), staff_redeem_reward: over },
        { 'staff-add-customer': over },
      );
      await scan();
      await fireEvent.press(await screen.findByTestId('scan-add'));
      await fireEvent.press(await screen.findByTestId('added-next'));
      if (what === 'redeem') {
        await scan();
        await fireEvent.press(await screen.findByTestId('scan-redeem'));
      } else {
        await fireEvent.press(screen.getByTestId('scanner-add'));
        await fireEvent.changeText(screen.getByTestId('add-phone'), '300 0000031');
        await fireEvent.press(screen.getByTestId('add-send'));
      }
      expect(await screen.findByText(counterCopy.shiftEndedFirst)).toBeOnTheScreen();
      expect(screen.getByTestId('counter-names')).toBeOnTheScreen();
      await unlockAgain();
      expect(screen.getByTestId('scanner-undo')).toBeOnTheScreen();
    },
  );
});

// ---------------------------------------------------------------------------
describe('haptics on the counter', () => {
  it('plays success for a scan and Add, light for a step, medium for Undo, warning for a refusal', async () => {
    const played: string[] = [];
    for (const kind of ['light', 'medium', 'success', 'warning'] as const) {
      jest.spyOn(haptics, kind).mockImplementation(() => void played.push(kind));
    }
    await onShift({
      staff_scan: inTurn({ data: SCAN }, { data: { status: 'code_used' } }),
      staff_undo_visit: () => ({ data: { status: 'too_late' } }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    await fireEvent.press(screen.getByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-undo'));
    await fireEvent.press(screen.getByTestId('undo-yes'));
    await screen.findByTestId('undo-refused');
    await fireEvent.press(screen.getByTestId('added-next'));
    await scan();
    await screen.findByTestId('scan-problem');
    expect(played).toEqual(['success', 'light', 'success', 'medium', 'warning', 'warning']);
    jest.restoreAllMocks();
  });
});
