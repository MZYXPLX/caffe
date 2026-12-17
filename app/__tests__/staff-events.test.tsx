// The counter during an event (17.2 to 17.4): what a scan says, a check-in with drinks or without,
// and a normal visit when the event is full. On the simulated world, through the boards.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { MARGIN_NOTES_EVENT } from '../src/data/invented';
import { BOARD_SECTIONS, currentWorld, flushWorld } from '../src/data/sim';
import { forgetWorldForTests } from '../src/data/sim/store';
import type { EventScanView } from '../src/data/types';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { CounterProvider } from '../src/lib/counterMode';
import {
  checkedInNotice,
  eventAddLabel,
  eventCustomerLine,
  eventHeader,
  eventNote,
  eventPunches,
  eventSummary,
} from '../src/lib/staffEvents';
import { parseRecord, type CardState } from '../src/lib/staffVisits';
import { openBoard, punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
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
    expect(eventCustomerLine({ ...EVENT, kind: 'full' }, CARD)).toBe(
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

    const full: EventScanView = { ...EVENT, kind: 'full', checksIn: false, perk: 'none', xp: 0 };
    expect(eventPunches(full, 1)).toBe(1);
    expect(eventSummary(full, 'Hira Javed', 1, 3, false)).toEqual({
      lead: 'A normal visit. Hira is not checked in to the event.',
      punches: '1 punch',
      xp: '+10 XP',
    });
    expect(eventAddLabel(full, 1)).toBe('Add 1 punch');
    expect(eventNote(full)?.lead).toBe('Event is full.');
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
    expect(section.boards.map((b) => b.number)).toEqual(['17.2', '17.3', '17.4']);
  });

  it('checks someone going in, with the double punch, in one tap after the scan (17.2)', async () => {
    await openEventBoard('17.2 Event scan, on the list');
    expect(screen.getByText('Margin Notes is on now')).toBeOnTheScreen();
    expect(screen.getByTestId('event-customer-line')).toHaveTextContent(/^Going · Juniper card/);
    const before = punchesOf(live(), 'ayesha', 'juniper');
    await press('event-add');
    expect(await screen.findByText('2 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(attended('ayesha')).toHaveLength(1);
    expect(punchesOf(live(), 'ayesha', 'juniper')).toBe(before + 2);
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

  it('adds a normal visit when the event is full, with no check-in (17.4)', async () => {
    await openEventBoard('17.4 Event scan, event full');
    expect(screen.getByText('Event is full.', { exact: false })).toBeOnTheScreen();
    expect(screen.queryByTestId('event-check-in-only')).toBeNull();
    expect(screen.getByTestId('event-add')).toHaveTextContent('Add 1 punch');
    await press('event-add');
    expect(await screen.findByText('1 punch added for Hira Javed')).toBeOnTheScreen();
    expect(attended('hira')).toHaveLength(0);
  });
});
