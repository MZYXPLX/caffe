// The counter on the server during an event: staff_scan still names the events on now, and the counter
// phone takes no notice. Every scan is an ordinary visit, and nothing about an event is sent.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { AuthProvider } from '../src/lib/auth';
import { saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { parseRecord } from '../src/lib/staffVisits';
import { fakeSupabase, type FakeOptions } from '../testing/fakeSupabase';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/counter',
  useLocalSearchParams: () => ({}),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

// Invented café, people and communities.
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
  brand_name: 'Larkspur',
  slots: 6,
  punches,
  rewards,
});
const event = (over: object = {}) => ({
  id: 'e1',
  title: 'December read',
  community_name: 'Margin Notes',
  starts_at: '2026-12-22T14:00:00+00:00',
  ends_at: '2026-12-22T16:00:00+00:00',
  going: false,
  attended: false,
  can_check_in: true,
  ...over,
});
const scanAnswer = (events?: object[], over: object = {}) => ({
  status: 'ok',
  customer: { id: 'u1', display_name: 'Ayesha Rana' },
  card: card(3),
  is_staff_here: false,
  already_recorded: false,
  max_drinks: 20,
  phone_masked: null,
  member_since: null,
  xp_drinks_left: 3,
  first_visit: false,
  events,
  ...over,
});
const recorded = (drinks: number) => ({
  status: 'recorded',
  repeat: false,
  visit_id: VISIT,
  customer: { display_name: 'Ayesha Rana' },
  punches_added: drinks,
  rewards_created: [],
  card: card(3 + drinks),
  xp_added: drinks * 10,
});

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
});

/** On shift, with a code scanned: what the scan says, and what recording answers. */
async function scanned(scan: object, record: object, rpcs: FakeOptions['rpcs'] = {}) {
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
        data: [{ status: 'ok', shift_token: TOKEN, expires_at: '2026-12-23T08:00:00Z' }],
      }),
      staff_scan: () => ({ data: scan }),
      staff_record_visit: () => ({ data: record }),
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
  for (const digit of '1111') await press(`pin-pad-${digit}`);
  await screen.findByTestId('scanner');
  await rescan();
  return () =>
    fake.rpc.mock.calls.filter(([fn]) => fn === 'staff_record_visit').map(([, args]) => args);
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const rescan = () =>
  fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', { type: 'qr', data: PASS });

const PLAIN = { p_shift_token: TOKEN, p_payload: PASS, p_drinks: 1 };
const EVENT_WORDS = /Margin Notes|December read|event|on the list|walk-in|check-in|checked in/i;

describe('a scan on the server during an event', () => {
  it.each([
    ['no event on', scanAnswer([])],
    ['an answer that says nothing of events', scanAnswer(undefined)],
    [
      'someone going to the event on now',
      scanAnswer([event({ going: true, perk: 'double_punch' })]),
    ],
    ['someone who could walk in', scanAnswer([event()])],
    ['a full event', scanAnswer([event({ can_check_in: false, has_room: false })])],
    ['two events on', scanAnswer([event({ going: true }), event({ id: 'e2' })])],
  ])('is an ordinary scan with %s', async (_, scan) => {
    const calls = await scanned(scan, recorded(1));
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
    expect(screen.queryByText(EVENT_WORDS)).toBeNull();
    expect(screen.getByTestId('drinks-less')).toBeDisabled();
    await press('scan-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.queryByText(EVENT_WORDS)).toBeNull();
    expect(calls()).toEqual([PLAIN]);
  });

  it('undoes the punches, and says nothing of the event', async () => {
    const calls = await scanned(scanAnswer([event({ going: true })]), recorded(2), {
      staff_undo_visit: () => ({ data: { status: 'undone', card: card(3) } }),
    });
    await screen.findByTestId('scan-result');
    await press('drinks-more');
    await press('scan-add');
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(calls()).toEqual([{ ...PLAIN, p_drinks: 2 }]);

    await press('added-undo');
    expect(
      screen.getByText(
        "Ayesha's Larkspur card goes back to 3 of 6. Punches they shared from this order go too. You cannot redo this.",
      ),
    ).toBeOnTheScreen();
    await press('undo-yes');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      "Undone. Ayesha's card is back to 3 of 6.",
    );
  });

  it('offers a reward that is ready while an event is on', async () => {
    const reward = { id: 'r1', reward_text: '6 punches = 1 free drink', expires_at: '2027-03-01' };
    await scanned(scanAnswer([event({ going: true })], { card: card(0, [reward]) }), recorded(1));
    expect(await screen.findByTestId('scan-redeem')).toBeOnTheScreen();
  });

  it('takes an answer with no punches as one it cannot read', () => {
    expect(parseRecord(recorded(0))).toEqual({ status: 'error', kind: 'unread' });
  });
});
