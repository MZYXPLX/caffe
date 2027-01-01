// Somebody at an event, at the counter (17.2): the host has scanned their ticket, and the first 3 drinks get 2
// punches each. The barista does nothing more than set the drinks. And an event's ticket in front of the
// counter's camera: nothing is sent, and the camera goes on.
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { AccessibilityInfo } from 'react-native';

import CounterScreen from '../src/app/counter';
import { ScanResult } from '../src/components/staff/ScanResult';
import { MARGIN_NOTES_EVENT } from '../src/data/invented';
import { currentWorld, flushWorld } from '../src/data/sim';
import { forgetWorldForTests } from '../src/data/sim/store';
import type { StaffEvent } from '../src/data/types/door';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { saveCounterConfig, type CounterConfig } from '../src/lib/counter';
import { CounterProvider } from '../src/lib/counterMode';
import { haptics } from '../src/lib/haptics';
import { eventLine, punchesFor, ticketHere } from '../src/lib/staffCopy';
import { parseScan, type ScanOk } from '../src/lib/staffVisits';
import { perkHelp } from '../src/lib/staffEvents';
import { fakeSupabase } from '../testing/fakeSupabase';
import { openBoard, punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/counter',
  useLocalSearchParams: () => mockParams,
}));

let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.restoreAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  forgetWorldForTests();
  mockEnv.mockReturnValue('staging');
  mockParams = {};
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
});

afterEach(async () => {
  await flushWorld();
});

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const read = (data: string) =>
  fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', { type: 'qr', data });

const octoberRead: StaffEvent = {
  id: 'e1',
  title: 'October read, open discussion',
  communityName: 'Margin Notes',
  initials: 'MN',
  doubledLeft: 3,
};
const TICKET = `CT1.${'0123456789ABCDEF'.repeat(2)}`;

// ---------------------------------------------------------------------------
describe('what the counter says of a guest', () => {
  it.each([
    [3, 1, 'Here for the October read. 2 punches for each drink.'],
    [3, 3, 'Here for the October read. 2 punches for each drink.'],
    [3, 4, 'Here for the October read. 2 punches each for 3 drinks.'],
    [2, 5, 'Here for the October read. 2 punches each for 2 drinks.'],
    [1, 1, 'Here for the October read. 2 punches for each drink.'],
    [1, 2, 'Here for the October read. 2 punches for 1 drink.'],
  ])('with %i left, for %i drinks', (doubledLeft, drinks, line) => {
    expect(eventLine({ ...octoberRead, doubledLeft }, drinks)).toBe(line.replace('. ', '.\n'));
  });

  it.each([
    ['Board games night', 'the Board games night'],
    ['An hour in the garden', 'An hour in the garden'],
    ['The long table', 'The long table'],
    ['Drawing the garden at Fernhouse', 'Drawing the garden at Fernhouse'],
    ['Writing hour', 'the Writing hour'],
  ])('names %s', (title, named) => {
    expect(eventLine({ ...octoberRead, title }, 1)).toBe(
      `Here for ${named}.\n2 punches for each drink.`,
    );
  });

  it('adds a second punch to the drinks that are left, and to no more', () => {
    expect(punchesFor(5, { doubledLeft: 3 })).toBe(8);
    expect(punchesFor(2, { doubledLeft: 3 })).toBe(4);
    expect(punchesFor(2, { doubledLeft: 1 })).toBe(3);
    expect(punchesFor(5)).toBe(5);
  });

  it('promises the café’s guests no more than that', () => {
    expect(perkHelp('double_punch')).toBe(
      "Each guest's first 3 drinks at the event get 2 punches.",
    );
  });
});

// ---------------------------------------------------------------------------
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
const card = (punches: number) => ({
  brand_name: 'Larkspur',
  slots: 8,
  reward_text: '8 punches = 1 free drink',
  punches,
  rewards: [],
});
/** As `staff_scan` answers for a guest whose ticket was scanned (supabase/README.md). */
const guest = {
  status: 'ok',
  customer: { id: 'u1', display_name: 'Hira Javed' },
  card: card(3),
  is_staff_here: false,
  already_recorded: false,
  max_drinks: 20,
  phone_masked: null,
  member_since: null,
  event: {
    id: 'e1',
    title: 'October read, open discussion',
    community_id: 'cm1',
    community_name: 'Margin Notes',
    kind: 'book',
    mark: null,
    doubled_left: 3,
  },
};

describe('a guest on the server', () => {
  const recordVisit = jest.fn();
  const scan = jest.fn();

  async function onShift() {
    mockEnv.mockReturnValue('prod');
    recordVisit.mockReset();
    scan.mockReset().mockReturnValue({ data: guest });
    await saveCounterConfig(CONFIG);
    const { client } = fakeSupabase({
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
        staff_scan: scan,
        staff_record_visit: recordVisit,
        staff_undo_visit: () => ({ data: { status: 'undone', card: card(3) } }),
      },
    });
    await render(
      <AuthProvider client={client}>
        <CounterProvider>
          <CounterScreen />
        </CounterProvider>
      </AuthProvider>,
    );
    await fireEvent.press(await screen.findByText('Bilal'));
    for (const digit of '1111') await press(`pin-pad-${digit}`);
    await screen.findByTestId('scanner');
  }

  it('is read as the server sends it', () => {
    expect((parseScan(guest) as ScanOk).event).toEqual({
      ...octoberRead,
      communityId: 'cm1',
    });
    expect((parseScan({ ...guest, event: null }) as ScanOk).event).toBeUndefined();
  });

  it('5 drinks add 8, only the drinks are sent, and undo takes all 8 back', async () => {
    await onShift();
    await read(PASS);
    expect(await screen.findByTestId('scan-event')).toHaveTextContent(
      'MNHere for the October read. 2 punches for each drink.',
    );
    expect(screen.getByTestId('scan-add')).toHaveTextContent('Add 2 punches');
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 2 punches. Card goes to 5 of 8.',
    );
    // No drinks is not an order: nobody is checked in here.
    expect(screen.getByTestId('drinks-less')).toBeDisabled();
    for (let i = 0; i < 4; i++) await press('drinks-more');
    expect(
      screen.getByLabelText(
        'Margin Notes. Here for the October read. 2 punches each for 3 drinks.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('scan-preview')).toHaveTextContent(
      'Adds 8 punches. 1 free drink will be ready, and 3 punches go on a new card.',
    );
    recordVisit.mockReturnValue({
      data: {
        status: 'recorded',
        repeat: false,
        visit_id: '10000000-0000-4000-8000-000000000001',
        customer: { display_name: 'Hira Javed' },
        punches_added: 8,
        rewards_created: [{ id: 'r1', expires_at: '2027-03-01', slots: 8 }],
        card: card(3),
        event: { title: 'October read, open discussion', doubled: 3, bonus_punches: 3 },
      },
    });
    await press('scan-add');
    expect(await screen.findByText('8 punches added for Hira Javed')).toBeOnTheScreen();
    expect(recordVisit.mock.calls.map(([args]) => args)).toEqual([
      { p_shift_token: TOKEN, p_payload: PASS, p_drinks: 5 },
    ]);
    await press('added-undo');
    expect(screen.getByText('Undo 8 punches for Hira?')).toBeOnTheScreen();
    expect(screen.getByText(/^Hira's Larkspur card goes back to 3 of 8/)).toBeOnTheScreen();
    await press('undo-yes');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      "Undone. Hira's card is back to 3 of 8.",
    );
  });

  it('a try with no answer is asked about by its punches', async () => {
    await onShift();
    await read(PASS);
    await screen.findByTestId('scan-event');
    recordVisit.mockReturnValue({ data: null, error: { code: '' } });
    await press('scan-add');
    await screen.findByTestId('scan-error');
    await press('scan-close');
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(
      'No answer yet for Hira. Scan their code again to see if the 2 punches are on the card.',
    );
  });

  it('a second try that asks for the same drinks is an ordinary add', async () => {
    await onShift();
    await read(PASS);
    await screen.findByTestId('scan-event');
    recordVisit.mockReturnValueOnce({ data: null, error: { code: '' } });
    await press('scan-add');
    await screen.findByTestId('scan-error');
    recordVisit.mockReturnValue({
      data: {
        status: 'recorded',
        repeat: true,
        visit_id: '10000000-0000-4000-8000-000000000001',
        customer: { display_name: 'Hira Javed' },
        punches_added: 2,
        rewards_created: [],
        card: card(5),
        event: { title: 'October read, open discussion', doubled: 1, bonus_punches: 1 },
      },
    });
    await press('scan-add');
    expect(await screen.findByText('2 punches added for Hira Javed')).toBeOnTheScreen();
    expect(screen.queryByTestId('added-note')).toBeNull();
  });

  it('a ticket is told by the phone: nothing is sent, it says so once, and the camera goes on', async () => {
    const warning = jest.spyOn(haptics, 'warning');
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await onShift();
    const camera = screen.getByTestId('scanner-camera');
    await read(TICKET);
    await read(TICKET);
    expect(await screen.findByTestId('scanner-notice')).toHaveTextContent(ticketHere);
    expect(ticketHere).toBe("That's an event ticket. Ask for their punch card.");
    expect(warning).toHaveBeenCalledTimes(1);
    expect(spoken).toHaveBeenCalledWith(ticketHere);
    expect(scan).not.toHaveBeenCalled();
    // The same camera, still reading: their punch card is next.
    expect(screen.getByTestId('scanner-camera')).toBe(camera);
    await read(PASS);
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
    expect(scan).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
describe('a guest in the invented world', () => {
  async function open(label: string) {
    mockParams = (await openBoard(label)).params!;
    await render(
      <AuthProvider>
        <CounterProvider>
          <CounterScreen />
        </CounterProvider>
      </AuthProvider>,
    );
  }
  const ayeshas = () => punchesOf(currentWorld()!, 'ayesha', 'juniper') ?? 0;
  const came = () =>
    currentWorld()!.communities.attendance.filter(
      (a) => a.eventId === MARGIN_NOTES_EVENT && a.userId === 'ayesha',
    );

  it('has the line, and the drinks past the limit count once', async () => {
    await open('17.2 Scan, somebody at the event: 5 drinks');
    expect(await screen.findByTestId('scan-event')).toHaveTextContent(
      /Here for the \w+ read\. 2 punches each for 3 drinks\.$/,
    );
    expect(screen.getByTestId('scan-add')).toHaveTextContent('Add 8 punches');
  });

  it('counts what an earlier order used', async () => {
    await open('17.2 Scan, somebody at the event: 1 drink left');
    expect(await screen.findByTestId('scan-event')).toHaveTextContent(
      /\. 2 punches for 1 drink\.$/,
    );
    const before = ayeshas();
    await press('scan-add');
    expect(await screen.findByText('3 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(ayeshas()).toBe((before + 3) % 8);
  });

  it('stands over a reward that waits as well', async () => {
    await open('17.2 Scan, somebody at the event: reward ready');
    expect(await screen.findByTestId('reward-bar')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-event')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-add')).toHaveTextContent('Add 2 punches instead');
  });

  it('undo gives the 3 drinks back, and leaves who came', async () => {
    await open('16.9 Punches added, somebody at the event');
    expect(await screen.findByText('8 punches added for Ayesha Rana')).toBeOnTheScreen();
    expect(came()).toHaveLength(1);
    await press('added-undo');
    await press('undo-yes');
    await screen.findByTestId('scanner-notice');
    expect(ayeshas()).toBe(0);
    expect(came()).toHaveLength(1);
    expect(currentWorld()!.loyalty.visits.filter((v) => v.doubled && !v.undoneAt)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('on a low phone', () => {
  const nothing = () => {};
  const shown = (over: Partial<ScanOk> = {}, startDrinks = 5) =>
    render(
      <ScanResult
        cafeName="Larkspur Coffee"
        moves={false}
        onActivity={nothing}
        startDrinks={startDrinks}
        scan={{ ...(parseScan(guest) as ScanOk), ...over }}
        onAdd={async () => undefined}
        onRedeem={async () => ({ redeemed: null })}
        onAddDrinks={nothing}
        onDone={nothing}
      />,
    );

  it.each([1, 2])(
    'with text %i times as large, Add stays in reach under the line',
    async (fontScale) => {
      mockWindow = { width: 360, height: 640, scale: 2, fontScale };
      await shown();
      const pinned = within(screen.getByTestId('staff-actions'));
      expect(pinned.getByTestId('scan-add')).toHaveTextContent('Add 8 punches');
      expect(pinned.queryByTestId('scan-event')).toBeNull();
      const line = screen.getByText('Here for the October read. 2 punches each for 3 drinks.');
      // Never cut: it wraps beside the mark.
      expect(line.props.numberOfLines).toBeUndefined();
      expect(screen.getByTestId('scan-preview')).toBeOnTheScreen();
    },
  );

  it('after a reward was redeemed the line speaks of the drinks to come', async () => {
    const reward = { id: 'r1', item: '1 free drink', expiresAt: '2027-03-01' };
    const scan = parseScan(guest) as ScanOk;
    await shown({ card: { ...scan.card, rewards: [reward] } });
    expect(screen.getByText(/ for 3 drinks\.$/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('scan-redeem'));
    expect(await screen.findByTestId('reward-redeemed')).toBeOnTheScreen();
    expect(
      screen.getByText('Here for the October read. 2 punches for each drink.'),
    ).toBeOnTheScreen();
  });
});
