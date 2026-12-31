// The counter phone and events: a scan while one is on is an ordinary scan, and an owner on shift answers
// event requests (17.1). On the simulated world, through the boards.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CounterScreen from '../src/app/counter';
import { BOOK_SWAP_EVENT, MARGIN_NOTES_EVENT, STAFF } from '../src/data/invented';
import { BOARD_SECTIONS, currentWorld, flushWorld, playAsCounter } from '../src/data/sim';
import { forgetWorldForTests, updateWorld } from '../src/data/sim/store';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { CounterProvider } from '../src/lib/counterMode';
import { lahoreMoment } from '../src/lib/lahore';
import { answerByLine, requestWhen } from '../src/lib/staffEvents';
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
      '17.2',
      '17.2',
      '17.2',
      '16.9',
      '16.3',
      '16.3',
    ]);
  });

  it.each([
    ['16.3 Scan result, while an event is on', 'ayesha', 'Ayesha Rana'],
    ['16.3 Scan during an event, not verified', 'hira', 'Hira Javed'],
  ])('is an ordinary scan, and marks nobody as there: %s', async (label, userId, name) => {
    mockParams = (await openBoard(label)).params!;
    await render(<App />);
    expect(await screen.findByTestId('scan-result')).toBeOnTheScreen();
    expect(screen.getByText(name)).toBeOnTheScreen();
    expect(screen.getByTestId('drinks-less')).toBeDisabled();
    expect(screen.getByTestId('scan-add')).toHaveTextContent('Add 1 punch');
    expect(screen.queryByText(/Margin Notes|December read|event|verif|walk-in|XP/i)).toBeNull();
    const before = punchesOf(live(), userId, 'juniper') ?? 0;
    await press('scan-add');
    expect(await screen.findByText(`1 punch added for ${name}`)).toBeOnTheScreen();
    expect(attended(userId)).toHaveLength(0);
    expect(punchesOf(live(), userId, 'juniper')).toBe(before + 1);
  });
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
    const start = new Date(lahoreMoment(2026, 9, 29, 21, 0)).toISOString();
    const end = new Date(lahoreMoment(2026, 9, 29, 23, 0)).toISOString();
    expect(requestWhen(start, end)).toBe('Thu 29 Oct · 9 to 11\u00a0pm');
    expect(answerByLine(new Date(lahoreMoment(2026, 9, 24, 18, 0)).toISOString())).toBe(
      'Answer by Sat 24 Oct, 6\u00a0pm, or the request lapses.',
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

  it('a request that ran out under the owner says that no answer means no', async () => {
    await openRequestBoard();
    await act(async () => {
      updateWorld((world) => ({
        communities: {
          ...world.communities,
          events: world.communities.events.map((e) =>
            e.id === BOOK_SWAP_EVENT ? { ...e, answerBy: new Date(0).toISOString() } : e,
          ),
        },
      }));
    });
    await press('request-accept');
    expect(await screen.findByText(/No answer means no\.$/)).toBeOnTheScreen();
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
