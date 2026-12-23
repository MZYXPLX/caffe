// The counter on the server during an event (B2): staff_scan names the events on now, and the visit
// that checks someone in names the event. The words and boards of 17.2 to 17.4 are in staff-events.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { AuthProvider } from '../src/lib/auth';
import { saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { haptics } from '../src/lib/haptics';
import { scanProblem } from '../src/lib/staffCopy';
import { parseRecord, parseScan } from '../src/lib/staffVisits';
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
const recorded = (drinks: number, marked?: object) => ({
  status: 'recorded',
  repeat: false,
  visit_id: VISIT,
  customer: { display_name: 'Ayesha Rana' },
  punches_added: drinks,
  rewards_created: [],
  card: card(3 + drinks),
  xp_added: drinks * 10 + (marked ? 30 : 0),
  ...(marked && {
    event: {
      id: 'e1',
      title: 'December read',
      community_name: 'Margin Notes',
      attendance: true,
      xp: 30,
      no_xp_reason: null,
      ...marked,
    },
  }),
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

describe('a scan on the server during an event', () => {
  it.each([
    ['no event on', scanAnswer([])],
    ['an answer that says nothing of events', scanAnswer(undefined)],
  ])('is as ever with %s', async (_, scan) => {
    const calls = await scanned(scan, recorded(1));
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-scan')).toBeNull();
    await press('scan-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.queryByText('Event')).toBeNull();
    expect(calls()).toEqual([PLAIN]);
  });

  it('checks someone going in with their drinks, and undoes both', async () => {
    const calls = await scanned(scanAnswer([event({ going: true })]), recorded(2, {}), {
      staff_undo_visit: () => ({
        data: { status: 'undone', card: card(3), event: { id: 'e1', title: 'December read' } },
      }),
    });
    expect(await screen.findByText('Margin Notes is on now')).toBeOnTheScreen();
    expect(screen.getByText('December read')).toBeOnTheScreen();
    expect(screen.getByTestId('event-customer-line')).toHaveTextContent(
      'Going · Larkspur card 3 of 6',
    );
    await press('drinks-more');
    expect(screen.getByTestId('event-summary')).toHaveTextContent(
      /\+20 XP, and up to 30 for the event$/,
    );
    await press('event-add');
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(screen.getByText('Checked in to Margin Notes, +30 XP')).toBeOnTheScreen();
    expect(calls()).toEqual([{ ...PLAIN, p_drinks: 2, p_event_id: 'e1' }]);

    await press('added-undo');
    expect(
      screen.getByText(
        "Ayesha's Larkspur card goes back to 3 of 6, the check-in to Margin Notes is removed and the 50 XP from this visit is taken off. You cannot redo this.",
      ),
    ).toBeOnTheScreen();
    await press('undo-yes');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      "Undone. Ayesha's card is back to 3 of 6 and the check-in to Margin Notes is removed.",
    );
  });

  it('counts the double punch before Add and after it, for a check-in only', async () => {
    const perk = event({ going: true, perk: 'double_punch' });
    await scanned(scanAnswer([perk]), {
      ...recorded(2, { bonus_punches: 2 }),
      punches_added: 4,
      card: card(1),
      rewards_created: [{ id: 'r1', expires_at: '2027-03-01', slots: 6 }],
    });
    await screen.findByTestId('event-scan');
    await press('drinks-more');
    expect(screen.getByTestId('event-summary')).toHaveTextContent(
      /4 punches \(double punch\)\+20 XP, and up to 30 for the event$/,
    );
    expect(screen.getByText('Check in, add 4 punches')).toBeOnTheScreen();
    await press('event-add');
    expect(await screen.findByText('4 punches added for Ayesha Rana')).toBeOnTheScreen();
    await press('added-undo');
    expect(screen.getByText(/card goes back to 3 of 6/)).toBeOnTheScreen();

    const already = parseScan(scanAnswer([{ ...perk, attended: true }]));
    expect(already).toMatchObject({ events: [{ perk: 'none' }] });
  });

  it('checks a walk-in in without a drink, and the last visit is a check-in', async () => {
    const calls = await scanned(
      scanAnswer([event()]),
      recorded(0, { xp: 0, no_xp_reason: 'organiser' }),
    );
    expect(await screen.findByTestId('event-customer-line')).toHaveTextContent(
      'Walk-in · Larkspur card 3 of 6',
    );
    await press('event-check-in-only');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      'Ayesha is checked in to Margin Notes, no event XP for an organiser.',
    );
    expect(calls()).toEqual([{ ...PLAIN, p_drinks: 0, p_event_id: 'e1' }]);

    expect(screen.getByTestId('scanner-undo')).toHaveTextContent(/^Undo last check-in ·/);
    await press('scanner-undo');
    expect(await screen.findByText('Ayesha Rana is checked in')).toBeOnTheScreen();
    expect(screen.getByText('No punches, card at 3 of 6')).toBeOnTheScreen();
    await press('added-undo');
    expect(screen.getByText('Undo the check-in for Ayesha?')).toBeOnTheScreen();
    expect(screen.getByText(/^Ayesha's check-in to Margin Notes is removed/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Keep the check-in' })).toBeOnTheScreen();
  });

  it.each([
    [
      'not theirs',
      { can_check_in: false, reason: 'not_on_list' },
      'Not on the list for this event.',
    ],
    ['already checked in to', { going: true, attended: true }, 'Already checked in.'],
  ])('is a normal visit when the event is %s', async (_, over, note) => {
    const calls = await scanned(scanAnswer([event(over)]), recorded(1));
    expect(await screen.findByText(note, { exact: false })).toBeOnTheScreen();
    expect(screen.queryByTestId('event-check-in-only')).toBeNull();
    // Never says they are not checked in when they are.
    const lead =
      'can_check_in' in over ? 'is not checked in' : 'is checked in to the event already';
    expect(screen.getByText(lead, { exact: false })).toBeOnTheScreen();
    await press('event-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(calls()).toEqual([PLAIN]);
  });

  it('goes to the reward when the event has nothing for them', async () => {
    const reward = { id: 'r1', reward_text: '6 punches = 1 free drink', expires_at: '2027-03-01' };
    await scanned(
      scanAnswer([event({ attended: true })], { card: card(0, [reward]) }),
      recorded(1),
    );
    expect(await screen.findByTestId('scan-redeem')).toBeOnTheScreen();
  });

  it('does not name an event for women over someone not on its list, and adds a normal visit', async () => {
    const calls = await scanned(
      scanAnswer([
        event({ title: null, community_name: null, has_room: false, reason: 'not_on_list' }),
      ]),
      recorded(1),
    );
    expect(await screen.findByText('An event is on now')).toBeOnTheScreen();
    expect(screen.getByText('Not on the list · Larkspur card 3 of 6')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Not on the list for this event\. Add their drinks/),
    ).toBeTruthy();
    expect(screen.queryByText(/Margin Notes|December read|full/)).toBeNull();
    expect(screen.queryByTestId('event-check-in-only')).toBeNull();
    await press('event-add');
    expect(await screen.findByText('1 punch added for Ayesha Rana')).toBeOnTheScreen();
    expect(calls()).toEqual([PLAIN]);
  });

  it('names every other event, with the same words for whoever is not on its list', async () => {
    await scanned(scanAnswer([event({ has_room: false, reason: 'not_on_list' })]), recorded(1));
    expect(await screen.findByText('Margin Notes is on now')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Not on the list for this event\./)).toBeTruthy();
    expect(screen.queryByText(/Event is full/)).toBeNull();
  });

  it('lets the barista pick between two events, opening on the one they are going to', async () => {
    const other = event({ id: 'e2', title: 'Chess night', community_name: 'Knight Shift' });
    const calls = await scanned(
      scanAnswer([other, event({ going: true })]),
      recorded(1, { id: 'e2', community_name: 'Knight Shift' }),
    );
    expect(await screen.findByText('Which event are they here for?')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-header')).toBeNull();
    expect(screen.getByText('December read · Going')).toBeOnTheScreen();
    expect(screen.getByTestId('event-choice-e1')).toBeChecked();
    expect(screen.getByTestId('event-choice-e2')).not.toBeChecked();
    await press('event-choice-e2');
    expect(screen.getByTestId('event-choice-e2')).toBeChecked();
    expect(screen.getByText('Checks Ayesha in to Knight Shift.')).toBeOnTheScreen();
    await press('event-add');
    expect(await screen.findByText('Checked in to Knight Shift, +30 XP')).toBeOnTheScreen();
    expect(calls()).toEqual([{ ...PLAIN, p_event_id: 'e2' }]);
  });

  it('says they are not on the list with the warning haptic when the last place went meanwhile', async () => {
    const warning = jest.spyOn(haptics, 'warning');
    await scanned(scanAnswer([event()]), { status: 'not_on_list' });
    await screen.findByTestId('event-scan');
    await press('event-add');
    expect(await screen.findByTestId('scan-problem')).toBeOnTheScreen();
    expect(screen.getByText('Not on the list')).toBeOnTheScreen();
    expect(warning).toHaveBeenCalledTimes(1);
    await act(async () => {});
  });
});

describe('the server’s answers about events', () => {
  it('reads no events, and leaves out one it cannot read', () => {
    expect(parseScan(scanAnswer([]))).toMatchObject({ events: [] });
    expect(parseScan(scanAnswer())).toMatchObject({ events: null });
    expect(parseScan(scanAnswer([{ title: 'No id' }]))).toMatchObject({ events: [] });
  });

  it('knows drinks added for someone an earlier scan had checked in', () => {
    const answer = recorded(1, { attendance: false, xp: 0, no_xp_reason: 'already_attended' });
    expect(parseRecord(answer)).toMatchObject({ checkedIn: { already: true, xp: 0, noXp: null } });
  });

  const at = (hour: number) => new Date(2026, 11, 22, hour).toISOString();
  const outside = { status: 'event_outside_window', opens_at: at(18), ends_at: at(21) };
  const AGAIN = 'Nothing was added. Scan again to add their drinks.';
  it.each([
    [
      { status: 'not_on_list' },
      'Not on the list',
      `They are not on the list for this event. ${AGAIN}`,
    ],
    [{ status: 'event_not_here' }, 'Event is not at this café', `It may have moved. ${AGAIN}`],
    [{ status: 'event_not_confirmed' }, 'Event is not on', `It was cancelled or changed. ${AGAIN}`],
    [outside, 'Event has ended', `It ended at 9:00 pm. ${AGAIN}`],
    [
      { ...outside, opens_at: at(23) },
      'Check-in is not open yet',
      `It opens at 11:00 pm. ${AGAIN}`,
    ],
    [
      { status: 'already_attended' },
      'Already checked in',
      'They were checked in to this event before. Nothing was added twice.',
    ],
  ])('words the refusal %j', (answer, title, message) => {
    const refused = parseRecord(answer);
    expect(refused.status).toBe(answer.status);
    expect(scanProblem(refused as Parameters<typeof scanProblem>[0], Date.parse(at(22)))).toEqual({
      kind: 'event',
      title,
      message,
    });
  });
});
