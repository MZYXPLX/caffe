// Printed one-time cards (docs/contracts/one-time-cards.md): the counter switches one on, a customer
// uses it once, and what each side says when it does not work. One phone plays both sides.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import CardLink from '../src/app/c/[code]';
import ScanCard from '../src/app/scan-card';
import CounterScreen from '../src/app/counter';
import { dataSource } from '../src/data';
import {
  currentWorld,
  flushWorld,
  playAsCounter,
  playAsCustomer,
  playSignedOut,
  setConnection,
} from '../src/data/sim';
import { beforeNext } from '../src/data/sim/meanwhile';
import { printedLink } from '../src/data/sim/printedCards';
import { forgetWorldForTests } from '../src/data/sim/store';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider } from '../src/lib/auth';
import { CounterProvider } from '../src/lib/counterMode';
import { cardCodeOf, cardProblem } from '../src/lib/printedCard';
import { canUndoCard, parseCards, parseLook, untilText } from '../src/lib/staffCards';
import { openBoard, punchesOf } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/counter',
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const GROVE = 'grove-coffee';
const CARD = printedLink(GROVE, 1);
const CODE = cardCodeOf(CARD)!;

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  forgetWorldForTests();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  mockParams = {};
});
afterEach(async () => {
  await flushWorld();
});

const live = () => currentWorld()!;
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const scan = (data: string) =>
  fireEvent(screen.getByTestId('scanner-camera'), 'barcodeScanned', { data });
const cardVisits = () => live().loyalty.visits.filter((v) => v.method === 'card');

async function onShift() {
  await playAsCounter(GROVE);
  const view = await render(
    <AuthProvider>
      <CounterProvider>
        <CounterScreen />
      </CounterProvider>
    </AuthProvider>,
  );
  await fireEvent.press(await screen.findByText('Bilal Ahmed'));
  for (const digit of '2222') await press(`pin-pad-${digit}`);
  await screen.findByTestId('scanner');
  return view;
}

/** The counter switches card 1 on for this many drinks, and is put down. */
async function switchedOn(drinks: number) {
  const view = await onShift();
  await scan(CARD);
  await screen.findByTestId('printed-card');
  for (let i = 1; i < drinks; i += 1) await press('drinks-more');
  await press('printed-switch-on');
  await screen.findByTestId('printed-on');
  await view.unmount();
}

async function openLink(code: string) {
  mockParams = { code };
  return render(
    <AuthProvider>
      <CardLink />
    </AuthProvider>,
  );
}

describe('the code', () => {
  it('is read from the link or alone, in capitals or not, and from nothing else', () => {
    expect(cardCodeOf(` ${CARD.toUpperCase()}/ `)).toBe(CODE);
    expect(cardCodeOf(`${CARD}?from=qr`)).toBe(CODE);
    expect(cardCodeOf(CODE)).toBe(CODE);
    expect(cardCodeOf('caffe1:00000000-0000-4000-8000-000000000000:123456')).toBeNull();
    expect(cardCodeOf(`https://example.com/c/${CODE}`)).toBeNull();
    expect(cardCodeOf('https://thecommotion.app/i/margin-notes')).toBeNull();
    expect(cardCodeOf(undefined)).toBeNull();
  });
});

describe('at the counter', () => {
  it('goes on in two taps with the scanner for customers, and off again', async () => {
    await onShift();
    await scan(CARD);
    expect(await screen.findByText('Printed card 1')).toBeOnTheScreen();
    await press('drinks-more');
    await press('printed-switch-on');
    expect(await screen.findByText('Printed card 1 is on for 2 drinks')).toBeOnTheScreen();
    expect(
      screen.getByText('Hand it out with the bill. It works once, until midnight.'),
    ).toBeOnTheScreen();
    await press('printed-switch-off');
    expect(await screen.findByTestId('scanner-notice')).toBeOnTheScreen();
    expect(cardVisits()).toEqual([]);

    // On again the same day, with another number of drinks.
    await scan(CARD);
    expect(await screen.findByText(/^Switched off\./)).toBeOnTheScreen();
    await press('drinks-more');
    await press('printed-switch-on');
    expect(await screen.findByText('Printed card 1 is on for 3 drinks')).toBeOnTheScreen();
  });

  it('is never kept for later without a connection', async () => {
    await onShift();
    await act(() => setConnection('offline'));
    await scan(CARD);
    expect(await screen.findByText('No connection')).toBeOnTheScreen();
    await act(() => setConnection('online'));
    expect(live().loyalty.printed).toBeUndefined();
    await press('problem-retry');
    expect(await screen.findByTestId('printed-card')).toBeOnTheScreen();
    beforeNext('staff_switch_on_card', 'answerLost');
    await press('printed-switch-on');
    expect(await screen.findByTestId('printed-error')).toBeOnTheScreen();
    await press('printed-switch-on');
    expect(await screen.findByText('Printed card 1 is on for 1 drink')).toBeOnTheScreen();
  });

  it('locks when the shift ended meanwhile', async () => {
    await onShift();
    await scan(CARD);
    await screen.findByTestId('printed-card');
    beforeNext('staff_switch_on_card', (world) => ({ counter: { ...world.counter, shifts: [] } }));
    await press('printed-switch-on');
    expect(await screen.findByText('Bilal Ahmed')).toBeOnTheScreen();
    expect(live().loyalty.printed).toBeUndefined();
  });

  it('finds a used card in the list, and takes its punches back', async () => {
    await switchedOn(1);
    await playAsCustomer('ayesha');
    await dataSource().takePrintedCard(CODE);
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(5);

    await onShift();
    await press('scanner-printed');
    await fireEvent.press(await screen.findByTestId('printed-undo-1'));
    expect(await screen.findByText('Undo 1 punch for Ayesha?')).toBeOnTheScreen();
    await press('printed-undo-yes');
    await screen.findByTestId('scanner-notice');
    expect(punchesOf(live(), 'ayesha', 'grove')).toBe(4);
    // It stays used.
    await scan(CARD);
    expect(await screen.findByText('Card already used')).toBeOnTheScreen();
  });

  it.each([
    ['16.21 Printed card, switched on', 'Printed card 1 is on for 3 drinks'],
    ['16.22 Printed card, on already', 'Change to 3 drinks'],
    ['16.23 Printed card, used', 'Card already used'],
    ['16.23 Printed card, out of date', 'Card is out of date'],
    ['16.23 Printed card, withdrawn', 'Card was withdrawn'],
    ["16.23 Printed card, another café's", "Another café's card"],
    ['16.24 Printed cards, on and used', 'On now'],
  ])('board %s', async (label, words) => {
    mockParams = (await openBoard(label)).params!;
    await render(
      <AuthProvider>
        <CounterProvider>
          <CounterScreen />
        </CounterProvider>
      </AuthProvider>,
    );
    expect(await screen.findByText(words)).toBeOnTheScreen();
  });

  it('reads the server’s answers, and says when a card stops', () => {
    expect(parseLook({ status: 'ok', card: { id: 'a', number: 1, state: 'odd' } }).status).toBe(
      'error',
    );
    expect(parseLook({ status: 'other_cafe' })).toEqual({ status: 'other_cafe' });
    const listed = parseCards({
      on: [],
      used: [
        {
          id: 'a',
          number: 2,
          state: 'used',
          drinks: 2,
          used_at: '2026-12-15T12:00:00Z',
          visit_id: 'v',
        },
      ],
    });
    if (listed.status !== 'ok') throw new Error('no list');
    const used = Date.parse('2026-12-15T12:00:00Z');
    expect(canUndoCard(listed.used[0]!, used + 9 * 60_000)).toBe(true);
    expect(canUndoCard(listed.used[0]!, used + 10 * 60_000)).toBe(false);
    expect(untilText(new Date(2026, 11, 16, 0, 0).toISOString())).toBe('midnight');
    expect(untilText(new Date(2026, 11, 16, 2, 0).toISOString())).toBe('2 am');
  });
});

describe('the customer', () => {
  it('opens the link and gets the punches, the reward and a line in the history', async () => {
    await switchedOn(2);
    await playAsCustomer('ayesha');
    await openLink(CODE);
    expect(await screen.findByTestId('check-in-success')).toBeOnTheScreen();
    expect(screen.getByText('2 punches added at Grove Coffee')).toBeOnTheScreen();
    expect(screen.getByText(/^From a printed card/)).toBeOnTheScreen();
    expect(cardVisits()).toHaveLength(1);
    const card = await dataSource().walletCard(GROVE);
    expect(card!.rewards).toHaveLength(1);
    expect(card!.history![0]).toMatchObject({ punches: 2, printed: true, joined: false });
  });

  it('gets the first answer again after a lost one, and nothing twice', async () => {
    await switchedOn(2);
    await playAsCustomer('ayesha');
    beforeNext('use_card', 'answerLost');
    await openLink(CODE);
    expect(await screen.findByText('No answer yet')).toBeOnTheScreen();
    expect(cardVisits()).toHaveLength(1);
    await press('card-retry');
    expect(await screen.findByText('2 punches added at Grove Coffee')).toBeOnTheScreen();
    expect(cardVisits()).toHaveLength(1);

    // Somebody else with the same card is told only that it was used.
    await playAsCustomer('hira');
    expect(await dataSource().takePrintedCard(CODE)).toEqual({
      status: 'used',
      cafeName: 'Grove Coffee',
    });
  });

  it('signs in first, and comes back to the card', async () => {
    await playSignedOut();
    await openLink(CODE);
    await act(async () => {});
    expect(mockRedirect).toHaveBeenLastCalledWith(
      `/sign-in?next=${encodeURIComponent(`/c/${CODE}`)}`,
    );
    expect(cardVisits()).toEqual([]);
  });

  it.each([
    ['9.12 Printed card, not switched on', 'This card is not switched on'],
    ['9.12 Printed card, already used', 'This card was already used'],
    ['9.12 Printed card, out of date', 'This card is out of date'],
    ['9.12 Printed card, withdrawn', 'This card no longer works'],
    ['9.12 Printed card, taken back', 'These punches were taken back'],
    ['9.12 Printed card, you work here', 'You work here'],
    ['9.12 Printed card, a wrong code', 'This is not a card we know'],
    ['9.12 Printed card, too many tries', 'Too many tries'],
    ['9.12 Printed card, no answer', 'No answer yet'],
  ])('board %s', async (label, title) => {
    const { pathname } = await openBoard(label);
    await openLink(pathname.split('/').pop()!);
    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  it('scans a card inside the app, and tells a wrong code from a card', async () => {
    await openBoard('9.10 Scan a printed card');
    await render(<ScanCard />);
    const camera = await screen.findByTestId('scan-card-camera');
    await fireEvent(camera, 'barcodeScanned', { data: 'https://example.com/menu' });
    expect(screen.getByTestId('scan-card-wrong')).toBeOnTheScreen();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await fireEvent(camera, 'barcodeScanned', { data: CARD });
    await fireEvent(camera, 'barcodeScanned', { data: CARD });
    expect(mockRouter.replace.mock.calls).toEqual([[`/c/${CODE}`]]);
  });

  it('never says who used a card', () => {
    const { title, body } = cardProblem({ status: 'used', cafeName: 'Grove Coffee' });
    expect(`${title} ${body}`).not.toMatch(/Ayesha|Hira|by /);
  });
});
