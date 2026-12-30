// The counter when an answer is lost, late or cut short (piece 6): it never adds twice, never says
// that nothing was added when it may have been, and the next scan says what became of the try.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Camera from 'expo-camera';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { AuthProvider } from '../src/lib/auth';
import { counterCopy, saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { haptics } from '../src/lib/haptics';
import {
  digitsCopy,
  NOT_YET_MS,
  settle,
  UNANSWERED_MS,
  unsureProblem,
  type Unanswered,
} from '../src/lib/staffCopy';
import { ANSWER_MS, parseScan, type ScanOk } from '../src/lib/staffVisits';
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

// Invented café and people. Never real businesses or people.
const CONFIG: CounterConfig = {
  deviceId: 'cd000000-0000-4000-8000-000000000001',
  secret: 'a'.repeat(64),
  cafeId: 'c0000000-0000-4000-8000-000000000001',
  cafeName: 'Larkspur Coffee',
};
const TOKEN = 'b'.repeat(64);
const PASS = 'caffe1:d0000000-0000-4000-8000-000000000001:123456';
const NEXT_PASS = 'caffe1:d0000000-0000-4000-8000-000000000001:654321';
const REWARD = {
  id: 'r1',
  reward_text: '6 punches = 1 free drink',
  expires_at: '2027-03-13T00:00:00+00:00',
};
const card = (punches: number, rewards: object[] = [], slots = 6) => ({
  brand_name: 'Larkspur Coffee',
  slots,
  reward_text: '6 punches = 1 free drink',
  punches,
  rewards,
});
const scanOf = (punches: number, rewards: object[] = [], more = {}) => ({
  status: 'ok',
  customer: { display_name: 'Ayesha Rana' },
  card: card(punches, rewards),
  is_staff_here: false,
  already_recorded: false,
  max_drinks: 20,
  member_since: '2026-09-03T10:00:00+00:00',
  last_visit: null,
  redeemed_rewards: [],
  ...more,
});
const recorded = (punches: number, added: number, more = {}) => ({
  status: 'recorded',
  repeat: false,
  visit_id: '10000000-0000-4000-8000-000000000001',
  customer: { display_name: 'Ayesha Rana' },
  punches_added: added,
  rewards_created: [],
  card: card(punches),
  ...more,
});
/** Their newest visit here, as the next scan says it. */
const visited = (drinks: number, at = '2026-12-14T05:00:00.5+00:00') => ({
  last_visit: { at, drinks },
});
const LOST: RpcAnswer = { error: { code: '' } };
const STALE: RpcAnswer = { data: { status: 'invalid_pass', reason: 'code' } };

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  (Camera as unknown as { __setPermission: (next?: object) => void }).__setPermission();
});
afterEach(() => {
  jest.useRealTimers();
});

type Rpcs = NonNullable<FakeOptions['rpcs']>;

async function unlock() {
  await fireEvent.press(await screen.findByText('Bilal'));
  for (const digit of '1111') await fireEvent.press(screen.getByTestId(`pin-pad-${digit}`));
  await screen.findByTestId('scanner');
}

async function onShift(rpcs: Rpcs = {}, shortName?: string) {
  await saveCounterConfig(CONFIG);
  const fake = fakeSupabase({
    rpcs: {
      counter_staff: () => ({
        data: {
          cafe_name: CONFIG.cafeName,
          cafe_short_name: shortName,
          staff: [{ id: 'bilal', display_name: 'Bilal', role: 'barista' }],
        },
      }),
      counter_unlock: () => ({
        data: [{ status: 'ok', shift_token: TOKEN, expires_at: '2026-12-14T08:00:00Z' }],
      }),
      counter_lock: () => ({ data: true }),
      staff_scan: () => ({ data: scanOf(4) }),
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
  await unlock();
  return fake;
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const scan = (payload = PASS) =>
  fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', { type: 'qr', data: payload });
function inTurn(...answers: RpcAnswer[]) {
  const queue = [...answers];
  return () => queue.shift() ?? answers[answers.length - 1];
}
/** An answer that comes when the test says so. */
function later(answer: RpcAnswer) {
  let give = () => {};
  const wait = new Promise<RpcAnswer>((resolve) => {
    give = () => resolve(answer);
  });
  return { ask: () => wait, arrive: () => act(async () => give()) };
}
/** For each time a function was asked: whether the counter stopped the request. */
const stopped = (fake: Awaited<ReturnType<typeof onShift>>, name: string) =>
  fake.rpc.mock.calls.flatMap(([fn], i) =>
    fn === name ? [fake.rpc.mock.results[i]!.value.stop?.aborted ?? null] : [],
  );
const recordings = (fake: Awaited<ReturnType<typeof onShift>>) =>
  fake.rpc.mock.calls.filter(([fn]) => fn === 'staff_record_visit').map(([, args]) => args);

describe('an Add with no answer', () => {
  it('never says that nothing was added, also when the code has run out since', async () => {
    await onShift({ staff_record_visit: inTurn(LOST, STALE) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(/^No answer/);
    await press('scan-add');
    expect(await screen.findByText('It may have been added')).toBeOnTheScreen();
    expect(screen.queryByText(/[Nn]othing was added/)).toBeNull();
    expect(screen.getByText(/Scan their new code: you see if the 1 punch is on/)).toBeOnTheScreen();
  });

  it('is told by the next scan: on the card already', async () => {
    const fake = await onShift({
      staff_scan: inTurn({ data: scanOf(4) }, { data: scanOf(0, [REWARD], visited(2)) }),
      staff_record_visit: inTurn(LOST),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    await press('scan-add');
    await screen.findByTestId('scan-error');
    await press('scan-cancel');
    expect(screen.getByTestId('scanner-notice')).toHaveTextContent(
      'No answer yet for Ayesha. Scan their code again to see if the 2 punches are on the card.',
    );
    await scan(NEXT_PASS);
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      'The last try went through: the 2 punches are on the card already.',
    );
    expect(recordings(fake)).toHaveLength(1);
  });

  it('is told by the next scan: not on the card, also in the next shift', async () => {
    await onShift({
      staff_record_visit: inTurn(LOST, { error: { code: 'CF003' } }, { data: recorded(5, 1) }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await screen.findByTestId('scan-error');
    await press('scan-add');
    expect(await screen.findByText(counterCopy.shiftEndedUnsure)).toBeOnTheScreen();
    await unlock();
    expect(screen.getByTestId('scanner-notice')).toHaveTextContent(/^No answer yet for Ayesha/);
    await scan(NEXT_PASS);
    // A moment later the server may still be at work on it.
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      'The 1 punch is not on the card yet.',
    );
    await press('scan-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    // Settled: the next scan of anybody says no more of it.
    await press('added-next');
    expect(screen.queryByTestId('scanner-notice')).toBeNull();
  });

  it('says so when the first try had gone through with another number', async () => {
    await onShift({
      staff_record_visit: inTurn(LOST, { data: recorded(5, 1, { repeat: true }) }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await screen.findByTestId('scan-error');
    await press('drinks-more');
    await press('drinks-more');
    await press('scan-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByTestId('added-note')).toHaveTextContent(
      'The first try had gone through with 1 punch, so the 3 were not added. To change it, undo and scan their next code.',
    );
  });

  it('stops the request after 10 seconds, so that it cannot land after the next scan', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const success = jest.spyOn(haptics, 'success');
    const slow = later({ data: recorded(5, 1) });
    const again = later({ data: recorded(5, 1, { repeat: true }) });
    const asks = [slow, again];
    const fake = await onShift({ staff_record_visit: () => asks.shift()!.ask() });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    success.mockClear();
    expect(screen.getByTestId('scan-close').props.accessibilityState).toEqual({ disabled: true });
    await act(async () => {
      jest.advanceTimersByTime(ANSWER_MS);
    });
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(/^No answer/);
    expect(stopped(fake, 'staff_record_visit')).toEqual([true]);
    // What was asked first says no more: the second ask has the answer, as an ordinary Add.
    await press('scan-add');
    await slow.arrive();
    expect(screen.queryByTestId('punches-added')).toBeNull();
    await again.arrive();
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.queryByTestId('added-repeat')).toBeNull();
    expect(success).toHaveBeenCalledTimes(1);
    expect(stopped(fake, 'staff_record_visit')).toEqual([true, false]);
  });

  it('always says that another number was not added, however late the first answer comes', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const first = later({ data: recorded(5, 1) });
    const second = later({ data: recorded(5, 1, { repeat: true }) });
    const asks = [first, second];
    await onShift({ staff_record_visit: () => asks.shift()!.ask() });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await act(async () => {
      jest.advanceTimersByTime(ANSWER_MS);
    });
    await screen.findByTestId('scan-error');
    await press('drinks-more');
    await press('drinks-more');
    await press('scan-add');
    await first.arrive();
    await second.arrive();
    expect(await screen.findByTestId('added-note')).toHaveTextContent(
      /^The first try had gone through with 1 punch, so the 3 were not added\./,
    );
  });

  it('is told by the visit when the punch has gone to a friend since', async () => {
    const before = visited(3, '2026-12-14T04:40:00+00:00');
    await onShift({
      // One punch more, and one given away: the same number as before.
      staff_scan: inTurn({ data: scanOf(4, [], before) }, { data: scanOf(4, [], visited(1)) }),
      staff_record_visit: inTurn(LOST),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await screen.findByTestId('scan-error');
    await press('scan-cancel');
    await scan(NEXT_PASS);
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      'The last try went through: the 1 punch was added already.',
    );
  });

  describe('for two customers', () => {
    const OMAR = 'caffe1:d0000000-0000-4000-8000-000000000002:222222';
    const omar = scanOf(2, [], {
      customer: { display_name: 'Omar Sheikh' },
      member_since: '2026-10-01T10:00:00+00:00',
    });
    const bothLost = async () => {
      await onShift({
        staff_scan: inTurn(
          { data: scanOf(4) },
          { data: omar },
          { data: scanOf(5, [], visited(1)) },
        ),
        staff_record_visit: () => LOST,
      });
      for (const payload of [PASS, OMAR]) {
        await scan(payload);
        await fireEvent.press(await screen.findByTestId('scan-add'));
        await screen.findByTestId('scan-error');
        await press('scan-cancel');
      }
    };

    it('remembers both', async () => {
      await bothLost();
      expect(screen.getByTestId('scanner-notice')).toHaveTextContent(
        'No answer yet for Ayesha and Omar. Scan their codes again to see what went through.',
      );
      await scan(NEXT_PASS);
      expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
        'The last try went through: the 1 punch is on the card already.',
      );
    });

    it('is not asked about again once a scan has told', async () => {
      await bothLost();
      await scan(NEXT_PASS);
      await screen.findByTestId('scan-earlier');
      await press('scan-cancel');
      await press('counter-end-shift');
      await unlock();
      expect(screen.getByTestId('scanner-notice')).toHaveTextContent(/^No answer yet for Omar\./);
    });

    it('says whose try is not known when the shift ends while another is served', async () => {
      await onShift({
        staff_scan: inTurn({ data: scanOf(4) }, { data: omar }),
        staff_record_visit: inTurn(LOST, { error: { code: 'CF003' } }),
      });
      for (const payload of [PASS, OMAR]) {
        if (screen.queryByTestId('scan-cancel')) await press('scan-cancel');
        await scan(payload);
        await fireEvent.press(await screen.findByTestId('scan-add'));
        if (payload === PASS) await screen.findByTestId('scan-error');
      }
      // Omar's did not go through, and that is known.
      expect(await screen.findByText(counterCopy.shiftEndedFirst)).toBeOnTheScreen();
      await unlock();
      expect(screen.getByTestId('scanner-notice')).toHaveTextContent(/^No answer yet for Ayesha\./);
    });
  });

  it('says that nothing was added when the server did answer', async () => {
    await onShift({ staff_record_visit: inTurn({ error: { code: '55000' } }, STALE) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    expect(await screen.findByTestId('scan-error')).toHaveTextContent(/^Nothing was added\./);
    await press('scan-add');
    expect(await screen.findByText('That code is out of date')).toBeOnTheScreen();
    expect(screen.getByText(/^Nothing was added\. It changed after you scanned/)).toBeOnTheScreen();
  });
});

describe('a Redeem with no answer', () => {
  const ready = { data: scanOf(0, [REWARD]) };

  it('says that the reward may have been used, and the next scan says that it was', async () => {
    await onShift({
      staff_scan: inTurn(ready, { data: scanOf(0, [], { redeemed_rewards: ['r1'] }) }),
      staff_redeem_reward: inTurn(LOST, STALE),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    await screen.findByTestId('scan-error');
    await press('scan-redeem');
    expect(await screen.findByText('It may have been used')).toBeOnTheScreen();
    await press('problem-scan-again');
    await scan(NEXT_PASS);
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      'The last try went through: 1 free drink was redeemed.',
    );
  });

  it('is not taken for used when the reward went with its punches', async () => {
    await onShift({
      // They shared the order that had filled the card.
      staff_scan: inTurn(ready, { data: scanOf(5) }),
      staff_redeem_reward: inTurn(LOST),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    await screen.findByTestId('scan-error');
    await press('scan-close');
    await scan(NEXT_PASS);
    expect(await screen.findByTestId('scan-earlier')).toHaveTextContent(
      'The last try did not go through. The reward is no longer on their card.',
    );
  });

  it('is not called unused when the digits of that reward open nothing', async () => {
    await onShift({
      staff_scan: () => ready,
      staff_redeem_reward: () => LOST,
      staff_scan_digits: () => ({ data: { status: 'wrong_digits' } }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    await screen.findByTestId('scan-error');
    await press('scan-close');
    await press('scanner-digits');
    for (const digit of '4821') await press(`digits-pad-${digit}`);
    const said = await screen.findByTestId('digits-said');
    expect(said).toHaveTextContent(
      /^No reward here has that code now\. Ayesha's may have been used/,
    );
    expect(said).not.toHaveTextContent(/Nothing was used/);
  });

  it('is told by the drinks added after it', async () => {
    await onShift({
      staff_scan: () => ready,
      staff_redeem_reward: () => LOST,
      staff_record_visit: () => ({ data: recorded(1, 1) }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    await screen.findByTestId('scan-error');
    await press('scan-add');
    expect(await screen.findByTestId('added-note')).toHaveTextContent(
      'The last try went through: 1 free drink was redeemed.',
    );
  });

  it('is refused at the second of two counters, which had not asked before', async () => {
    await onShift({
      staff_scan: () => ready,
      staff_redeem_reward: () => ({
        data: {
          status: 'already_redeemed',
          redeemed_at: new Date().toISOString(),
          cafe_name: CONFIG.cafeName,
        },
      }),
    });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-redeem'));
    expect(
      await screen.findByText(/^Reward used today at .* at Larkspur Coffee$/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('reward-redeemed')).toBeNull();
  });
});

describe('an undo with no answer', () => {
  const undo = async () => {
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-undo'));
    await press('undo-yes');
  };
  const added = { staff_record_visit: () => ({ data: recorded(5, 1) }) };

  it('counts when it is tried again, however long that took', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    await onShift({
      ...added,
      staff_undo_visit: inTurn(LOST, { data: { status: 'already_undone' } }),
    });
    await undo();
    expect(await screen.findByTestId('undo-error')).toHaveTextContent(/^No answer/);
    // The 10 minutes run out, and the phone still cannot say that it was not undone.
    for (let i = 0; i < 2; i++) {
      await fireEvent(screen.getByTestId('counter'), 'touchStart');
      await act(async () => {
        jest.advanceTimersByTime(6 * 60_000);
      });
    }
    expect(screen.queryByTestId('undo-refused')).toBeNull();
    await press('added-undo');
    await press('undo-yes');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      "Undone. Ayesha's card is back to 4 of 6.",
    );
  });

  it('says what became of the punches that were shared', async () => {
    await onShift({
      ...added,
      staff_undo_visit: () => ({
        data: { status: 'undone', card: card(4), shared_back: 1, shared_kept: 0 },
      }),
    });
    await undo();
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      /back to 4 of 6\. The 1 punch they shared from this order is off the friend's card too\.$/,
    );
  });
});

describe('the rest of the counter', () => {
  it('says that a code was recorded already when its first result cannot be read', async () => {
    await onShift({
      staff_scan: () => ({ data: scanOf(5, [], { already_recorded: true }) }),
      staff_record_visit: () => LOST,
    });
    await scan();
    expect(await screen.findByText('No connection')).toBeOnTheScreen();
    expect(
      screen.getByText(/^This code was already recorded, and nothing was added twice/),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('problem-retry')).toBeOnTheScreen();
  });

  it('does not say who recorded a code that another counter phone did', async () => {
    await onShift({
      staff_scan: () => ({ data: scanOf(5, [], { already_recorded: true }) }),
      staff_record_visit: () => ({ data: recorded(5, 1, { repeat: true }) }),
    });
    await scan();
    await screen.findByTestId('added-repeat');
    expect(screen.queryByText(/by Bilal$/)).toBeNull();
  });

  it('calls the card by its short name, where the café has one', async () => {
    await onShift({ staff_record_visit: () => ({ data: recorded(5, 1) }) }, 'Larkspur');
    await scan();
    expect(
      await screen.findByText('Larkspur card 4 of 6 · 2 more for a free drink'),
    ).toBeOnTheScreen();
    await press('scan-add');
    await fireEvent.press(await screen.findByTestId('added-undo'));
    expect(screen.getByText(/^Ayesha's Larkspur card goes back to 4 of 6\./)).toBeOnTheScreen();
  });

  it('keeps the torch on from one customer to the next', async () => {
    await onShift();
    await press('scanner-torch');
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-cancel'));
    expect(screen.getByTestId('scanner-camera').props.enableTorch).toBe(true);
  });
});

describe('the digits of a reward', () => {
  const OTHER = { ...REWARD, id: 'r2', reward_text: '8 punches = 1 free cookie' };
  const OPENED = {
    data: { ...scanOf(0, [REWARD, OTHER]), payload: PASS, reward_id: 'r2' },
  };
  const WRONG: RpcAnswer = { data: { status: 'wrong_digits' } };
  const asked = (fake: Awaited<ReturnType<typeof onShift>>, name: string) =>
    fake.rpc.mock.calls.filter(([fn]) => fn === name).map(([, args]) => args);
  async function type(digits: string) {
    for (const digit of digits) await press(`digits-pad-${digit}`);
  }
  async function typing(rpcs: Rpcs) {
    const fake = await onShift(rpcs);
    await press('scanner-digits');
    return fake;
  }
  const said = () => screen.findByTestId('digits-said');

  it('open the reward they belong to, and only a tap on Redeem uses it', async () => {
    const fake = await typing({
      staff_scan_digits: () => OPENED,
      staff_redeem_reward: () => ({ data: { status: 'redeemed', card: card(0, [REWARD]) } }),
    });
    await type('4821');
    expect(await screen.findByTestId('scan-redeem')).toHaveTextContent('Redeem free cookie');
    expect(screen.getByText('Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByText('Add 1 punch instead')).toBeOnTheScreen();
    expect(asked(fake, 'staff_scan_digits')).toEqual([{ p_shift_token: TOKEN, p_digits: '4821' }]);
    expect(asked(fake, 'staff_scan')).toEqual([]);
    expect(asked(fake, 'staff_redeem_reward')).toEqual([]);
    await press('scan-redeem');
    expect(await screen.findByTestId('reward-redeemed')).toBeOnTheScreen();
    expect(asked(fake, 'staff_redeem_reward')).toEqual([
      { p_shift_token: TOKEN, p_payload: PASS, p_reward_id: 'r2' },
    ]);
  });

  it('say one thing for every wrong code, and what to tell the customer', async () => {
    await typing({ staff_scan_digits: () => WRONG });
    await type('1111');
    expect(await said()).toHaveTextContent(digitsCopy.wrong.text);
    expect(digitsCopy.wrong.text).toMatch(/^Nothing was used\..*Ask them to read out/);
    expect(screen.getByTestId('digits-typed')).toHaveAccessibleName('Digits typed: none yet');
    await type('2');
    expect(screen.queryByTestId('digits-said')).toBeNull();
    expect(screen.getByTestId('digits-typed')).toHaveAccessibleName('Digits typed: 2');
  });

  it('wait after too many wrong ones, and scanning still works', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const fake = await typing({
      staff_scan_digits: () => ({ data: { status: 'wait', try_again_in: 90 } }),
    });
    await type('1111');
    expect(await said()).toHaveTextContent(
      'Too many wrong codes. Nothing was used. Scan their code, or type again in 2 minutes.',
    );
    await type('2222');
    expect(asked(fake, 'staff_scan_digits')).toHaveLength(1);
    await act(async () => {
      jest.advanceTimersByTime(92_000);
    });
    expect(screen.queryByTestId('digits-said')).toBeNull();
    await type('2222');
    expect(asked(fake, 'staff_scan_digits')).toHaveLength(2);
    await press('digits-to-scanner');
    await scan();
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
  });

  it('say that nothing was used without a connection', async () => {
    await typing({ staff_scan_digits: () => LOST });
    await type('4821');
    expect(await said()).toHaveTextContent(digitsCopy.network.text);
    expect(digitsCopy.network.text).toContain('Nothing was used.');
  });

  it('that changed before Redeem lead back to typing the new ones', async () => {
    await typing({ staff_scan_digits: () => OPENED, staff_redeem_reward: () => STALE });
    await type('4821');
    await press('scan-redeem');
    expect(await screen.findByTestId('scan-problem')).toBeOnTheScreen();
    expect(screen.getByText(/^The reward was not used\. .* read out the new one\.$/)).toBeTruthy();
    await press('problem-type-again');
    expect(await screen.findByTestId('digits-pad')).toBeOnTheScreen();
  });

  it('can be used at one of two counters only', async () => {
    await typing({
      staff_scan_digits: () => OPENED,
      staff_redeem_reward: () => ({
        data: {
          status: 'already_redeemed',
          redeemed_at: '2026-12-14T07:00:00Z',
          cafe_id: CONFIG.cafeId,
          cafe_name: CONFIG.cafeName,
        },
      }),
    });
    await type('4821');
    await press('scan-redeem');
    expect(await screen.findByTestId('reward-problem')).toHaveTextContent(
      /^Reward used on 14 Dec .*A reward works once\.$/,
    );
    expect(screen.queryByTestId('reward-redeemed')).toBeNull();
  });

  it('end with the shift, and Back goes to the scanner', async () => {
    await typing({ staff_scan_digits: () => ({ error: { code: 'CF003' } }) });
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(await screen.findByTestId('scanner')).toBeOnTheScreen();
    await press('scanner-digits');
    await type('4821');
    expect(await screen.findByText(counterCopy.shiftEndedFirst)).toBeOnTheScreen();
  });

  it('are typed on keys of the PIN pad that the largest text never pushes off', async () => {
    await typing({ staff_scan_digits: () => WRONG });
    const page = within(screen.getByTestId('reward-digits'));
    expect(page.getByTestId('digits-pad-0')).toHaveStyle({ minHeight: 56 });
  });
});

describe('a busy counter', () => {
  it('keeps the buttons out of what scrolls, so the largest text never hides them', async () => {
    await onShift({ staff_record_visit: () => ({ data: recorded(5, 1) }) });
    const apart = (page: string, ...buttons: string[]) => {
      const scrolls = within(screen.getByTestId(page));
      const actions = within(screen.getByTestId('staff-actions'));
      for (const button of buttons) {
        expect(scrolls.queryByTestId(button)).toBeNull();
        expect(actions.getByTestId(button)).toBeOnTheScreen();
      }
    };
    await scan();
    await screen.findByTestId('scan-result');
    apart('scan-result', 'scan-add', 'scan-cancel');
    await press('scan-add');
    await screen.findByTestId('punches-added');
    apart('punches-added', 'added-undo', 'added-next');
  });

  it('drops a scan that is half done after 10 minutes without a touch, and adds nothing', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    const fake = await onShift();
    await scan();
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    await act(async () => {
      jest.advanceTimersByTime(10 * 60_000);
    });
    expect(await screen.findByText(counterCopy.idle)).toBeOnTheScreen();
    expect(recordings(fake)).toHaveLength(0);
    await unlock();
    expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
    expect(screen.queryByTestId('scanner-notice')).toBeNull();
  });

  it('works on a phone whose clock is years off', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
    jest.setSystemTime(new Date('2031-05-01T03:00:00Z'));
    await onShift({ staff_record_visit: () => ({ data: recorded(5, 1) }) });
    await scan();
    await fireEvent.press(await screen.findByTestId('scan-add'));
    expect(await screen.findByText('Undo is available for 10 more minutes')).toBeOnTheScreen();
    // The phone finds the right time while the visit shows: it is still the last one, for 10 minutes.
    jest.setSystemTime(new Date('2026-12-31T12:00:00Z'));
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText('Undo is available for 10 more minutes')).toBeOnTheScreen();
    expect(screen.getByTestId('added-undo')).toBeOnTheScreen();
  });

  it('ends a shift without a connection', async () => {
    await onShift({ counter_lock: () => LOST });
    await press('counter-end-shift');
    expect(await screen.findByText(counterCopy.shiftEnded)).toBeOnTheScreen();
  });

  it('takes an order of more than ten drinks', async () => {
    const fake = await onShift({ staff_record_visit: () => ({ data: recorded(0, 14) }) });
    await scan();
    await screen.findByTestId('scan-result');
    for (let i = 1; i < 14; i++) await press('drinks-more');
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 14 punches. 3 free drinks will be ready.',
    );
    await press('scan-add');
    await screen.findByTestId('punches-added');
    expect(recordings(fake)).toEqual([expect.objectContaining({ p_drinks: 14 })]);
  });
});

describe('what became of a try', () => {
  const read = (data: object) => parseScan(data) as ScanOk;
  const before = read(scanOf(4));
  const tried: Unanswered = {
    ...{ customerName: before.customerName, memberSince: before.memberSince, card: before.card },
    payload: PASS,
    at: 0,
    what: 'add',
    drinks: 9,
  };

  const LATE = NOT_YET_MS;
  const now = (punches: number, more = {}, rewards: object[] = [], payload = NEXT_PASS) => ({
    ...read(scanOf(punches, rewards, more)),
    payload,
  });
  const text = (scan: ReturnType<typeof now>, at = LATE, of: Unanswered = tried) =>
    settle(of, scan, at)?.text;

  it('is read off their visits, whatever the number on the card', () => {
    expect(text(now(1, visited(9), [REWARD]))).toMatch(/the 9 punches are on the card already\.$/);
    expect(text(now(4, visited(9)))).toMatch(/the 9 punches were added already\.$/);
    expect(text(now(4))).toMatch(/^The last try did not go through/);
    // Another visit than the one that was tried, or a server that does not say.
    expect(text(now(5, visited(1)))).toMatch(/^The card has changed/);
    expect(text(now(4, { last_visit: undefined }))).toMatch(/^The card has changed/);
  });

  it('goes by the visit after the one that was there before', () => {
    const seen = { ...tried, lastVisit: { at: '2026-12-14T04:40:00+00:00', drinks: 9 } };
    expect(text(now(4, visited(9, seen.lastVisit.at)), LATE, seen)).toMatch(/did not go through/);
    expect(text(now(4, visited(9, '2026-12-14T04:20:00+00:00')), LATE, seen)).toMatch(/did not/);
    expect(text(now(4, visited(9)), LATE, seen)).toMatch(/went through/);
  });

  it('is not on the card "yet" for the first minute', () => {
    expect(settle(tried, now(4), LATE - 1)).toMatchObject({
      text: 'The 9 punches are not on the card yet.',
      yet: true,
    });
    expect(settle(tried, now(4), LATE)?.yet).toBeUndefined();
    const [reward] = read(scanOf(0, [REWARD])).card.rewards;
    const { payload, at, customerName, memberSince, card: before } = tried;
    const who = { payload, at, customerName, memberSince, card: before };
    const redeem: Unanswered = { ...who, what: 'redeem', reward: reward! };
    expect(text(now(0, {}, [REWARD]), 1000, redeem)).toBe('The reward is not used yet.');
    expect(text(now(0, {}, [REWARD]), LATE, redeem)).toMatch(/The reward was not used\.$/);
  });

  it('is said of the same person only, and not for ever', () => {
    expect(settle(tried, now(4, { customer: { display_name: 'Hira Baig' } }), LATE)).toBeNull();
    const elsewhere = 'caffe1:d0000000-0000-4000-8000-000000000009:111111';
    const namesake = now(4, { member_since: '2026-01-01T00:00:00Z' }, [], elsewhere);
    expect(settle(tried, namesake, LATE)).toBeNull();
    // They signed in on a new phone.
    expect(settle(tried, now(4, {}, [], elsewhere), LATE)).not.toBeNull();
    expect(settle(tried, now(4), UNANSWERED_MS + 1)).toBeNull();
    // Their first visit here made the card, so they had no date before it. Another newcomer is not them.
    const first = { ...tried, memberSince: null, card: read(scanOf(0)).card, drinks: 1 };
    expect(text(now(1, visited(1)), LATE, first)).toMatch(/the 1 punch is on the card already/);
    expect(settle(first, now(1, visited(1), [], elsewhere), LATE)).toBeNull();
  });

  it('asks somebody who signed out to sign in again', () => {
    expect(unsureProblem(tried, 'device').message).toMatch(/They have signed out since\. Ask them/);
  });
});
