// The counter during an event (17.2 to 17.4): what a scan says, a check-in with drinks or without,
// and a normal visit when the event is full. On the simulated world, through the boards.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { BOOK_SWAP_EVENT, MARGIN_NOTES_EVENT, STAFF } from '../src/data/invented';
import { BOARD_SECTIONS, currentWorld, flushWorld, playAsCounter } from '../src/data/sim';
import { forgetWorldForTests } from '../src/data/sim/store';
import type { EventScanView } from '../src/data/types';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { CounterProvider } from '../src/lib/counterMode';
import {
  answerByLine,
  checkedInNotice,
  eventAddLabel,
  eventCustomerLine,
  eventHeader,
  eventNote,
  eventPunches,
  eventSummary,
  requestWhen,
} from '../src/lib/staffEvents';
import { parseRecord, type CardState } from '../src/lib/staffVisits';
import { openBoard, punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
// The words and switches about pushes as they are built, for the day pushes work (D111).
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
const mockEnv = jest.mocked(getAppEnv);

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
    </CounterProvider>
  </AuthProvider>
);

const live = () => currentWorld()!;
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const attended = (userId: string) =>
  live().communities.attendance.filter(
    (a) => a.eventId === MARGIN_NOTES_EVENT && a.userId === userId,
  );

const EVENT: EventScanView = {
  eventId: 'e1',
  title: 'December read',
  community: { id: 'c1', name: 'Margin Notes', kind: 'Book circle', initials: 'MN' },
  kind: 'listed',
  checksIn: true,
  perk: 'double_punch',
  xp: 30,
  noXp: null,
  going: 14,
  checkedIn: 9,
  walkIns: 2,
  placesLeft: 6,
};
const CARD: CardState = { brandName: 'Juniper', slots: 8, punches: 3, rewards: [] };

async function openEventBoard(label: string) {
  mockParams = (await openBoard(label)).params!;
  await render(<App />);
  await screen.findByTestId('event-scan');
}

// ---------------------------------------------------------------------------
describe('event scan words', () => {
  it('says who is in, and where this person stands', () => {
    expect(eventHeader(EVENT)).toEqual({
      title: 'Margin Notes is on now',
      line: '9 of 14 going checked in · 2 walk-ins',
    });
    expect(eventHeader({ ...EVENT, walkIns: 1 }).line).toMatch(/1 walk-in$/);
    expect(eventCustomerLine(EVENT, CARD)).toBe('Going · Juniper card 3 of 8');
    expect(eventCustomerLine({ ...EVENT, kind: 'walkIn' }, CARD)).toBe('Walk-in · 6 places left');
    expect(eventCustomerLine({ ...EVENT, kind: 'walkIn', placesLeft: 1 }, CARD)).toBe(
      'Walk-in · 1 place left',
    );
    expect(eventCustomerLine({ ...EVENT, kind: 'notOnList' }, CARD)).toBe(
      'Not on the list · Juniper card 3 of 8',
    );
  });

  it('adds the perk and event XP only at a check-in (17.2, 17.4)', () => {
    expect(eventPunches(EVENT, 1)).toBe(2);
    expect(eventSummary(EVENT, 'Hira Javed', 1, 3, false)).toEqual({
      lead: 'Checks Hira in to Margin Notes.',
      punches: '2 punches (double punch)',
      xp: '+40 XP',
    });
    expect(eventAddLabel(EVENT, 1)).toBe('Check in, add 2 punches');

    const full: EventScanView = {
      ...EVENT,
      kind: 'notOnList',
      checksIn: false,
      perk: 'none',
      xp: 0,
    };
    expect(eventPunches(full, 1)).toBe(1);
    expect(eventSummary(full, 'Hira Javed', 1, 3, false)).toEqual({
      lead: 'A normal visit. Hira is not checked in to the event.',
      punches: '1 punch',
      xp: '+10 XP',
    });
    expect(eventAddLabel(full, 1)).toBe('Add 1 punch');
    expect(eventNote(full)?.lead).toBe('Not on the list for this event.');
    expect(eventNote(EVENT)).toBeNull();
  });

  it('says why there is no event XP', () => {
    const organiser = { ...EVENT, xp: 0, noXp: 'organiser' as const };
    expect(eventSummary(organiser, 'Zara Malik', 1, 3, false).xp).toBe(
      '+10 XP · no event XP for an organiser',
    );
    expect(eventSummary({ ...organiser, noXp: 'daily_limit' }, 'Zara', 1, 0, false).xp).toBe(
      'No XP · 2 events a day count for XP',
    );
    expect(checkedInNotice('Ayesha Rana', 'Margin Notes')).toBe(
      'Ayesha is checked in to Margin Notes.',
    );
  });

  it('takes a visit with no punches only when it checked someone in', () => {
    const answer = {
      status: 'recorded',
      visit_id: 'v1',
      punches_added: 0,
      xp_added: 30,
      card: { brand_name: 'Juniper', slots: 8, punches: 3, rewards: [] },
      customer: { display_name: 'Ayesha Rana' },
    };
    expect(parseRecord(answer).status).toBe('error');
    const withEvent = parseRecord({ ...answer, event: { event_id: 'e1', walk_in: false } });
    expect(withEvent).toMatchObject({
      status: 'recorded',
      punchesAdded: 0,
      checkedIn: { eventId: 'e1', walkIn: false },
    });
  });
});

// ---------------------------------------------------------------------------
describe('the counter during an event', () => {
  it('has a board for each scan', () => {
    const section = BOARD_SECTIONS.find((s) => s.title === 'Staff events')!;
    expect(section.boards.map((b) => b.number)).toEqual([
      '17.1',
      '17.1',
      '17.1',
      '17.1',
      '17.2',
      '17.3',
      '17.4',
      '17.4',
    ]);
  });

  it('checks someone going in, with the double punch, in one tap after the scan (17.2)', async () => {
    await openEventBoard('17.2 Event scan, on the list');
    expect(screen.getByText('Margin Notes is on now')).toBeOnTheScreen();
    expect(screen.getByTestId('event-customer-line')).toHaveTextContent(/^Going · Juniper card/);
    const before = punchesOf(live(), 'ayesha', 'juniper');
    await press('event-add');
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(attended('ayesha')).toHaveLength(1);
    expect(punchesOf(live(), 'ayesha', 'juniper')).toBe((before ?? 0) + 2);
  });

  it('checks someone in without a drink, back on the scanner (17.2)', async () => {
    await openEventBoard('17.2 Event scan, on the list');
    const before = punchesOf(live(), 'ayesha', 'juniper');
    await press('event-check-in-only');
    expect(await screen.findByTestId('scanner')).toBeOnTheScreen();
    expect(screen.getByTestId('scanner-notice')).toHaveTextContent(
      'Ayesha is checked in to Margin Notes.',
    );
    expect(attended('ayesha')).toHaveLength(1);
    expect(punchesOf(live(), 'ayesha', 'juniper') ?? 0).toBe(before ?? 0);
  });

  it('checks a walk-in in while there is room (17.3)', async () => {
    await openEventBoard('17.3 Event scan, walk-in');
    expect(screen.getByTestId('event-customer-line')).toHaveTextContent(
      /^Walk-in · \d+ places? left$/,
    );
    await press('event-add');
    expect(await screen.findByText('2 punches added for Hira Javed')).toBeOnTheScreen();
    expect(attended('hira')).toEqual([expect.objectContaining({ walkIn: true })]);
  });

  it.each(['17.4 Event scan, event full', '17.4 Event scan, a person who is not verified'])(
    'adds a normal visit, with no check-in and the same words: %s',
    async (label) => {
      await openEventBoard(label);
      expect(
        screen.getByText('Not on the list for this event.', { exact: false }),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/full|verif/i)).toBeNull();
      expect(screen.queryByTestId('event-check-in-only')).toBeNull();
      expect(screen.getByTestId('event-add')).toHaveTextContent('Add 1 punch');
      await press('event-add');
      expect(await screen.findByText('1 punch added for Hira Javed')).toBeOnTheScreen();
      expect(attended('hira')).toHaveLength(0);
    },
  );
});

// ---------------------------------------------------------------------------
describe('event requests on the counter phone (17.1)', () => {
  const bookSwap = () => live().communities.events.find((e) => e.id === BOOK_SWAP_EVENT)!;

  async function openRequestBoard(label = '17.1 Event request') {
    mockParams = (await openBoard(label)).params!;
    await render(<App />);
    await screen.findByTestId('event-request');
  }

  /** Juniper's counter phone, with this person on shift. */
  async function onShiftAtJuniper(name: string, pin: string) {
    await playAsCounter('juniper');
    await render(<App />);
    await fireEvent.press(await screen.findByText(name));
    for (const digit of pin) await press(`pin-pad-${digit}`);
    await screen.findByTestId('scanner');
  }

  it('words the time and the deadline', () => {
    const start = new Date(2026, 9, 29, 21, 0).toISOString();
    const end = new Date(2026, 9, 29, 23, 0).toISOString();
    expect(requestWhen(start, end)).toBe('Thu 29 Oct · 9 to 11 pm');
    expect(answerByLine(new Date(2026, 9, 24, 18, 0).toISOString())).toBe(
      'Answer by Sat 24 Oct, 6 pm, or the request lapses.',
    );
  });

  it('shows the request to an owner on shift, never to a barista', async () => {
    await onShiftAtJuniper('Nadia Karim', '9999');
    expect(await screen.findByTestId('scanner-request')).toHaveTextContent(
      'Event request: Margin Notes',
    );
    await press('scanner-request');
    expect(await screen.findByTestId('event-request')).toBeOnTheScreen();
    expect(screen.getByText('Book swap evening')).toBeOnTheScreen();
  });

  it('shows no request to a barista', async () => {
    const barista = STAFF.find((s) => s.cafeId === 'juniper' && s.role === 'barista')!;
    await onShiftAtJuniper(barista.name, barista.pin!);
    expect(screen.queryByTestId('scanner-request')).toBeNull();
  });

  it('accepts with the perk the café picks, and goes back to the scanner', async () => {
    await openRequestBoard();
    await press('request-perk-none');
    await press('request-perk-double_punch');
    await press('request-accept');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      'Event accepted. Margin Notes has been told.',
    );
    expect(bookSwap()).toMatchObject({ status: 'confirmed', perk: 'double_punch' });
  });

  it('asks for a reason before it declines', async () => {
    await openRequestBoard();
    await press('request-decline');
    expect(screen.getByTestId('request-decline-send')).toBeDisabled();
    await fireEvent.press(screen.getByText('We are fully booked then'));
    await press('request-decline-send');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      'Event declined. Margin Notes has been told.',
    );
    expect(bookSwap()).toMatchObject({
      status: 'declined',
      declineReason: 'We are fully booked then',
    });
  });

  it('says who answered first, with no buttons to answer again', async () => {
    await openRequestBoard('17.1 Event request, already answered');
    expect(screen.getByTestId('request-answered')).toHaveTextContent(/Nadia Karim accepted this/);
    expect(screen.queryByTestId('request-accept')).toBeNull();
  });
});
