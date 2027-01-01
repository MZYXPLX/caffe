// The staff screens on the simulated world (S2, boards 12 to 15 and 21 to 24): a whole shift with
// one phone, what the customer's side then shows, the simulated scan, and every board.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { UpdateGate } from '../src/components/states/UpdateGate';
import { HINA } from '../src/data/invented';
import {
  BOARD_SECTIONS,
  currentWorld,
  flushWorld,
  loadWorld,
  nextBanner,
  playAsCounter,
  playAsCustomer,
  setConnection,
  setOldVersion,
  simCounterSource,
  simSource,
} from '../src/data/sim';
import { homeOf, walletCardAt, type View } from '../src/data/sim/read';
import { readyRewardsOf } from '../src/data/sim/rules/loyalty';
import { forgetWorldForTests } from '../src/data/sim/store';
import { digitsCopy } from '../src/lib/staffCopy';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { counterCopy, saveCounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { addCustomer } from '../src/lib/staffVisits';
import { fakeSupabase } from '../testing/fakeSupabase';
import { openBoard, punchesOf } from '../testing/world';

// Adding a customer by number is switched off (lib/phoneCodes); it is tested for the day it is on.
jest.mock('../src/lib/phoneCodes', () => ({ PHONE_CODES: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

// The version comes from the installed app.
jest.mock('expo-constants', () => {
  const actual = jest.requireActual('expo-constants');
  const expoConfig = { ...actual.default.expoConfig, version: '1.0.0' };
  return {
    ...actual,
    __esModule: true,
    default: Object.create(actual.default, { expoConfig: { value: expoConfig } }),
  };
});

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/counter',
  useLocalSearchParams: () => mockParams,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const GROVE = 'grove-coffee';
const NEW_NUMBER = '300 0000031';

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  forgetWorldForTests();
  mockEnv.mockReturnValue('staging');
  mockParams = {};
});

afterEach(async () => {
  await flushWorld();
});

const App = () => (
  <AuthProvider>
    <CounterProvider>
      <CounterScreen />
      <UpdateGate />
    </CounterProvider>
  </AuthProvider>
);

const live = () => currentWorld()!;
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const ayeshas = () => live().loyalty.visits.filter((v) => v.userId === 'ayesha' && !v.undoneAt);
const xpOf = (userId: string) =>
  live()
    .loyalty.xp.filter((row) => row.userId === userId)
    .reduce((sum, row) => sum + row.delta, 0);
const readyAt = (userId: string) =>
  readyRewardsOf(live().loyalty, userId, 'grove', simCounterSource.now());
const pushesTo = (userId: string) => live().inbox.pushes.filter((p) => p.userId === userId);

/** What the customer's screens read: their side of the same world. */
const customersView = (): View => ({
  world: live(),
  now: simCounterSource.now(),
  position: null,
});

/** Grove's counter phone with Bilal on shift, on the scanner. */
async function onShift() {
  await playAsCounter(GROVE);
  await render(<App />);
  await fireEvent.press(await screen.findByText('Bilal Ahmed'));
  for (const digit of '2222') await press(`pin-pad-${digit}`);
  await screen.findByTestId('scanner');
}

/** Picks a code of the simulated scan. */
async function simulate(label: string) {
  await press('scanner-simulate');
  await fireEvent.press(screen.getByText(label));
}

// ---------------------------------------------------------------------------
describe('a version the server no longer accepts (18.10)', () => {
  const TITLE = 'Update Commotion to carry on';

  it('never covers an open shift, and shows once the phone is back on the name list', async () => {
    await onShift();
    await act(() => setOldVersion(true));
    expect(screen.queryByText(TITLE)).toBeNull();
    await simulate('Ayesha Rana');
    await screen.findByTestId('scan-result');
    await press('scan-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).toBeNull();
    await press('added-next');
    await fireEvent.press(await screen.findByRole('button', { name: 'End shift' }));
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    await act(() => setOldVersion(false));
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.getByText('Bilal Ahmed')).toBeOnTheScreen();
  });
});

describe('a shift with one phone', () => {
  it('goes from scan to done in two taps', async () => {
    await onShift();
    // The scan itself, as the camera hands it over, then Add.
    const ayesha = simCounterSource.simulatedCodes!().find((c) => c.label === 'Ayesha Rana')!;
    const code = await ayesha.read();
    let taps = 0;
    const tap = async (what: () => Promise<unknown>) => {
      taps += 1;
      await what();
    };
    await tap(() =>
      fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', { data: code }),
    );
    await screen.findByTestId('scan-result');
    await tap(() => press('scan-add'));
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(taps).toBe(2);
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(5);
  });

  it("changes the customer's card, history, XP, reward and notifications, and undo takes them back", async () => {
    await loadWorld();
    await playAsCustomer('ayesha');
    const before = {
      card: walletCardAt(customersView(), GROVE),
      visits: ayeshas().length,
      xp: xpOf('ayesha'),
      notes: pushesTo('ayesha').length,
      home: homeOf(customersView()),
    };
    await onShift();
    await simulate('Ayesha Rana');
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    await press('scan-add');
    await screen.findByText('2 punches, card now 6 of 6, 1 reward ready');

    expect(readyAt('ayesha')).toHaveLength(1);
    expect(ayeshas()).toHaveLength(before.visits + 1);
    expect(xpOf('ayesha')).toBe(before.xp + 20);
    const fresh = pushesTo('ayesha').filter((p) => p.waits);
    expect(fresh.length).toBeGreaterThan(0);
    // Nothing shows over the counter: it waits for the customer's side.
    expect(nextBanner(live(), 'counter')).toBeNull();
    await act(() => playAsCustomer('ayesha'));
    expect(walletCardAt(customersView(), GROVE)).not.toEqual(before.card);
    expect(homeOf(customersView())).not.toEqual(before.home);
    // Two drinks landed and a reward is ready: Home counts both as new.
    expect(pushesTo('ayesha').length).toBeGreaterThan(before.notes);
    expect(homeOf(customersView())!.customer.newNotifications).toBeGreaterThan(
      before.home!.customer.newNotifications,
    );

    await act(() => playAsCounter(GROVE));
    await fireEvent.press(await screen.findByTestId('scanner-undo'));
    await press('added-undo');
    await press('undo-yes');
    expect(await screen.findByText("Undone. Ayesha's card is back to 4 of 6.")).toBeOnTheScreen();
    expect(readyAt('ayesha')).toHaveLength(0);
    expect(ayeshas()).toHaveLength(before.visits);
    expect(xpOf('ayesha')).toBe(before.xp);
    expect(pushesTo('ayesha').at(-1)).toMatchObject({ waits: true });
  });

  it('puts the drinks of an order with a redeemed reward on a new card', async () => {
    await onShift();
    await simulate('Ayesha Rana');
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    await press('scan-add');
    await fireEvent.press(await screen.findByTestId('added-next'));

    // Her next code: a window has passed.
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    await simulate('Ayesha Rana');
    expect(await screen.findByText('Reward ready: 1 free drink')).toBeOnTheScreen();
    expect(screen.getByText('Grove card 0 of 6')).toBeOnTheScreen();
    const waiting = pushesTo('ayesha').length;
    await press('scan-redeem');
    expect(await screen.findByText('Reward redeemed: 1 free drink')).toBeOnTheScreen();
    expect(readyAt('ayesha')).toHaveLength(0);
    expect(pushesTo('ayesha')).toHaveLength(waiting + 1);
    expect(pushesTo('ayesha').at(-1)).toMatchObject({ waits: true });
    expect(screen.getByTestId('scan-card-line')).toHaveTextContent(/^Grove card 0 of 6/);

    await press('redeem-add-drinks');
    await fireEvent.press(await screen.findByTestId('drinks-more'));
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(/Card goes to 2 of 6\./);
    await press('scan-add');
    expect(await screen.findByText('2 punches, card now 2 of 6')).toBeOnTheScreen();
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(2);
    expect(readyAt('ayesha')).toHaveLength(0);
    jest.restoreAllMocks();
    mockEnv.mockReturnValue('staging');
  });

  it('adds a customer by number, whose invite waits for their side', async () => {
    await onShift();
    const sent = live().inbox.messages.length;
    await press('scanner-add');
    await fireEvent.changeText(screen.getByTestId('add-phone'), NEW_NUMBER);
    await press('add-drinks-more');
    await press('add-send');
    expect(await screen.findByText('Customer added')).toBeOnTheScreen();
    expect(
      screen.getByText('Their Grove card has 2 punches. A link is on its way to +92 300 ••• 0031.'),
    ).toBeOnTheScreen();

    const account = live().auth.accounts.find((a) => a.phone === '+923000000031')!;
    expect(punchesOf(live(), account.id, 'grove')).toBe(2);
    expect(live().inbox.messages).toHaveLength(sent + 1);
    const invite = live().inbox.messages.at(-1)!;
    expect(invite).toMatchObject({ to: '+923000000031', side: 'customer', channel: 'whatsapp' });
    expect(nextBanner(live(), 'counter')).toBeNull();

    // The same number again the same day: the punches go on, and no second message goes out.
    await press('add-result-next');
    await press('scanner-add');
    await fireEvent.changeText(screen.getByTestId('add-phone'), NEW_NUMBER);
    await press('add-send');
    expect(await screen.findByTestId('add-not-sent')).toBeOnTheScreen();
    expect(punchesOf(live(), account.id, 'grove')).toBe(3);
    expect(live().inbox.messages).toHaveLength(sent + 1);

    // Undone from the scanner, as any other visit.
    await press('add-result-next');
    await press('scanner-undo');
    await press('added-undo');
    await press('undo-yes');
    expect(await screen.findByText('Undone. The card is back to 2 of 6.')).toBeOnTheScreen();
    expect(punchesOf(live(), account.id, 'grove')).toBe(2);
  });

  it('takes no scan without an answer as done, and counts it once when tried again', async () => {
    await onShift();
    const window = Math.floor(Date.now() / 30_000);
    const args = {
      p_shift_token: live().counter.shifts[0]!.token,
      p_payload: (await simSource.checkInPass(GROVE))!.codeFor(window),
      p_drinks: 2,
    };
    const record = () => act(() => simCounterSource.rpc('staff_record_visit', args));
    const before = ayeshas().length;
    await act(() => setConnection('offline'));
    expect(await record()).toEqual({ data: null, error: { code: '' } });
    expect(ayeshas()).toHaveLength(before);

    await act(() => setConnection('online'));
    const first = await record();
    expect(first.error).toBeNull();
    expect(ayeshas()).toHaveLength(before + 1);
    // Taken, but the answer was lost on the way: the same code again is the same visit.
    expect((await record()).data).toMatchObject({
      visit_id: (first.data as { visit_id: string }).visit_id,
    });
    expect(ayeshas()).toHaveLength(before + 1);
  });

  it("answers staff-add-customer in the server's own shapes", async () => {
    await onShift();
    const request = {
      shift_token: live().counter.shifts[0]!.token,
      phone: '+923000000031',
      drinks: 1,
      request_id: 'a0000000-0000-4000-8000-000000000001',
    };
    const ask = (change: object = {}) => simCounterSource.addCustomer({ ...request, ...change });
    const first = await act(() => ask());
    expect(first.data).toMatchObject({
      status: 'added',
      repeat: false,
      customer: { phone: '+923000000031' },
      punches_added: 1,
      rewards_created: [],
      invite_sent: true,
    });
    // The same request again is the same visit, not a second one.
    expect((await act(() => ask())).data).toMatchObject({
      repeat: true,
      visit_id: (first.data as { visit_id: string }).visit_id,
    });
    const other = { request_id: 'a0000000-0000-4000-8000-000000000002' };
    expect((await ask({ ...other, phone: '12' })).data).toEqual({ status: 'invalid_phone' });
    expect((await ask({ ...other, drinks: 21 })).data).toMatchObject({
      status: 'too_many_drinks',
      max_drinks: 20,
    });
    expect((await ask({ ...other, phone: HINA.phone })).data).toEqual({ status: 'staff_here' });
    expect((await ask({ ...other, drinks: 0 })).error?.code).toBe('bad_request');
    expect((await ask({ request_id: 'not a uuid' })).error?.code).toBe('bad_request');
    expect((await ask({ ...other, shift_token: 'gone' })).error?.code).toBe('CF003');
    expect(await addCustomer(simCounterSource, { ...request, shift_token: 'gone' })).toEqual({
      status: 'error',
      kind: 'shiftEnded',
    });
  });
});

// ---------------------------------------------------------------------------
describe('the simulated scan', () => {
  it('lists the customers, not the staff here, and a code scanned twice', async () => {
    await onShift();
    const labels = () => simCounterSource.simulatedCodes!().map((c) => c.label);
    expect(labels()).toEqual(expect.arrayContaining(['Ayesha Rana', 'Works here']));
    expect(labels()).not.toContain('Hina Saleem');
    expect(labels()).not.toContain('Same code again');

    await simulate('Ayesha Rana');
    await fireEvent.press(await screen.findByTestId('scan-add'));
    await fireEvent.press(await screen.findByTestId('added-next'));
    await simulate('Same code again');
    expect(await screen.findByTestId('added-repeat')).toBeOnTheScreen();
    expect(screen.getByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(5);
  });

  it.each([
    ['Not a Commotion code', 'Not a Commotion code'],
    ['Out of date', 'That code is out of date'],
    ['Signed out', 'Signed out of Commotion'],
    ['Used at another café', 'Code already used'],
    ['Undone', 'That punch was undone'],
    ['Works here', 'They work here'],
    ['No connection', 'No connection'],
  ])('reads "%s" the way the camera would, and changes nobody here', async (label, title) => {
    await onShift();
    const cards = () =>
      ['ayesha', 'hira', 'hina'].map((id) => [id, punchesOf(live(), id, 'grove')]);
    const before = cards();
    await simulate(label);
    await screen.findByTestId('scan-problem');
    expect(screen.getByText(title)).toBeOnTheScreen();
    expect(cards()).toEqual(before);

    if (label === 'No connection') {
      await press('problem-retry');
      expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
    } else {
      await press('problem-scan-again');
      // Again within the same 30 seconds: the same answer.
      await simulate(label);
      await screen.findByTestId('scan-problem');
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
  });

  it('is not on the scanner of a production build, nor on the test server', async () => {
    const config = { deviceId: 'd', secret: 's'.repeat(64), cafeId: 'c', cafeName: 'Larkspur' };
    for (const env of ['prod', 'dev'] as const) {
      mockEnv.mockReturnValue(env);
      if (env === 'dev') {
        await loadWorld();
        const { setServices } =
          jest.requireActual<typeof import('../src/data/sim')>('../src/data/sim');
        await setServices('server');
      }
      await saveCounterConfig(config);
      // A board's params, which a production build ignores.
      mockParams =
        env === 'prod'
          ? { staff: 'x', pin: '2222', shift: JSON.stringify({ add: NEW_NUMBER }), at: '1' }
          : {};
      const { client } = fakeSupabase({
        rpcs: {
          counter_staff: () => ({
            data: {
              cafe_name: 'Larkspur',
              staff: [{ id: 'x', display_name: 'Bilal Ahmed', role: 'barista' }],
            },
          }),
          counter_unlock: () => ({
            data: [{ status: 'ok', shift_token: 't', expires_at: '2030-01-01T00:00:00Z' }],
          }),
        },
      });
      await render(
        <AuthProvider client={client}>
          <CounterProvider>
            <CounterScreen />
          </CounterProvider>
        </AuthProvider>,
      );
      await fireEvent.press(await screen.findByText('Bilal Ahmed'));
      for (const digit of '2222') await press(`pin-pad-${digit}`);
      expect(await screen.findByTestId('scanner')).toBeOnTheScreen();
      expect(screen.getByTestId('scanner-camera')).toBeOnTheScreen();
      expect(screen.queryByTestId('scanner-simulate')).toBeNull();
      expect(screen.queryByTestId('add-customer')).toBeNull();
      await screen.unmount();
    }
  });
});

// ---------------------------------------------------------------------------
describe('the staff boards on the preview page', () => {
  const EXPECTED: Record<string, string | RegExp> = {
    '16.1 Scanner': /7 min left/,
    '16.1 Scanner, an event ticket': "That's an event ticket. Ask for their punch card.",
    '16.2 Scanner, camera off': 'Commotion needs the camera to scan codes.',
    '16.3 Scan result': 'Grove card 4 of 6 · 2 more for a drink',
    '16.3 Scan result, past the end of the card':
      'Adds 5 punches. 1 free drink will be ready, and 3 punches go on a new card.',
    '16.3 Scan result, two full cards': 'Adds 14 punches. 3 free drinks will be ready.',
    '16.3 Add, no answer': /^No answer from Commotion\. Tap Add again/,
    '16.3 The next scan, after an Add with no answer':
      'The last try went through: the 2 punches are on the card already.',
    '16.1 Scanner, after an Add with no answer': /^No answer yet for Ayesha\./,
    '16.4 Scan result, reward ready': 'Reward ready: 1 free drink',
    '16.4 Scan result, two rewards ready': '2 rewards ready: 1 free drink each',
    '16.4 Code of a reward, to type': 'The 4 digits under the code on their phone.',
    '16.4 Code of a reward, wrong': digitsCopy.wrong.text,
    '16.4 Code of a reward, too many wrong': /^Too many wrong codes\. .* in 15 minutes\.$/,
    '16.4 Code of a reward, no connection': digitsCopy.network.text,
    '16.5 Code of a reward, changed before Redeem':
      'The reward was not used. It changed after you typed it. Ask them to read out the new one.',
    '16.4 Redeem, no answer': /^No answer from Commotion\. Tap Redeem again/,
    '16.4 Reward redeemed': 'Reward redeemed: 1 free drink',
    '16.9 Punches added': 'Undo is available for 7 more minutes',
    '16.9 Punches added, over the end of the card': '5 punches, 1 reward ready, new card at 3 of 6',
    '16.9 Punches added, the first try counted': /^The first try had gone through with 1 punch/,
    '16.10 Undo, are you sure': 'Undo 2 punches for Ayesha?',
    '16.10 Undone': "Undone. Ayesha's card is back to 4 of 6.",
    '16.10 Undone, with punches that were shared': /off the friend's card too\.$/,
    '16.5 Not a Commotion code': 'Not a Commotion code',
    '16.5 Code out of date': 'That code is out of date',
    '16.5 Signed out of Commotion': 'Signed out of Commotion',
    '16.5 Code used at another café': 'Code already used',
    '16.5 Punch undone': 'That punch was undone',
    '16.5 They work here': 'They work here',
    '16.5 No connection': 'No connection',
    '16.5 The code changed before Add': /^Nothing was added\. It changed after you scanned it/,
    '16.5 It may have been added': 'It may have been added',
    '16.5 The reward may have been used': 'It may have been used',
    '15.10 The shift ended before Add': counterCopy.shiftEndedFirst,
    '16.8 Same code scanned twice': 'This code was already recorded. Nothing was added twice.',
    '16.11 Undo refused, too late': /^More than 10 minutes have passed/,
    '16.11 Undo refused, newer visit': /^They have had a newer visit since/,
    '16.11 Undo refused, reward used': /^A reward from this visit has been used/,
    '16.11 Undo, no answer': /^No answer from Commotion\. Tap Undo again/,
    '16.6 Reward already used': /^Reward used today at .* at Grove Coffee$/,
    '16.6 Reward expired': /^This reward expired on/,
    '16.6 Reward gone with its order': 'This reward is gone',
    '16.12 Add a customer': 'Their card starts with 1 punch.',
    '16.12 Add a customer, number too short': 'Type 10 digits starting with 3.',
    '16.13 Customer added': /A link is on its way to \+92 300 ••• 0031\.$/,
    '16.14 Customer added, no message went out': /^No new message went out/,
    '16.14 Number already on Commotion': 'Already on Commotion',
    '16.14 Number of someone who works here': 'Works at Grove Coffee',
  };

  it('are all checked here', () => {
    const section = BOARD_SECTIONS.find((s) => s.title === 'Staff scan')!;
    const labels = section.boards.map((b) => b.label);
    expect(labels).toEqual(Object.keys(EXPECTED));
  });

  it.each(Object.entries(EXPECTED))('%s', async (label, words) => {
    mockParams = (await openBoard(label)).params!;
    await render(<App />);
    expect(await screen.findByText(words)).toBeOnTheScreen();
  });

  it('open one after another on the same phone, each from the start', async () => {
    mockParams = (await openBoard('16.9 Punches added')).params!;
    await render(<App />);
    expect(await screen.findByTestId('punches-added')).toBeOnTheScreen();
    const next = await act(() => openBoard('16.2 Scanner, camera off'));
    mockParams = next.params!;
    await screen.rerender(<App />);
    expect(await screen.findByTestId('scanner-allow')).toBeOnTheScreen();
    expect(screen.queryByTestId('scanner-undo')).toBeNull();

    // Its own way once: after End shift the same phone opens on the plain scanner.
    await press('counter-end-shift');
    await fireEvent.press(await screen.findByText('Bilal Ahmed'));
    for (const digit of '2222') await press(`pin-pad-${digit}`);
    expect(await screen.findByTestId('scanner-camera')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('scanner-allow')).toBeNull());
  });
});
