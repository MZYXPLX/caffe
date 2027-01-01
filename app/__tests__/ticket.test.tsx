// A guest's ticket (11.1, 11.2, 11.9, 11.10): the code, whose it is and how long it is new for, the scan
// that turns it into "You're in", and what stands there without a ticket. Each on a low phone, with the
// usual and with the largest text.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, View } from 'react-native';

import TicketScreen from '../src/app/communities/ticket/[id]';
import { ticketFrame } from '../src/components/tickets/frame';
import { ticketDay } from '../src/components/tickets/words';
import * as data from '../src/data';
import { AYESHA, MARGIN_NOTES_EVENT, TUESDAY_BOARDS_EVENT } from '../src/data/invented';
import { BOARD_SECTIONS } from '../src/data/sim/boards';
import { hostScansTicket } from '../src/data/sim/doorSource';
import type { MyTicket } from '../src/data/useTicket';
import { haptics } from '../src/lib/haptics';
import { lahoreMoment } from '../src/lib/lahore';
import { colors } from '../src/theme';
import { find, layOut, type Box, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
let mockSignedOut = false;
const mockAuth = () => ({ status: mockSignedOut ? 'signedOut' : 'signedIn' });
jest.mock('../src/lib/auth', () => ({
  ...jest.requireActual<object>('../src/lib/auth'),
  useAuth: () => mockAuth(),
  useAuthIfAny: () => mockAuth(),
}));
/** What the ticket's hook answers in place of the world, for a moment the world cannot stop at. */
let mockTicket: MyTicket | null = null;
jest.mock('../src/data/useTicket', () => {
  const actual = jest.requireActual<{ useTicket: (id: string) => MyTicket }>(
    '../src/data/useTicket',
  );
  return {
    ...actual,
    useTicket: (id: string) => {
      const real = actual.useTicket(id);
      return mockTicket ?? real;
    },
  };
});
/** Their own page did not come: no internet, and none was saved. */
let mockNoPage = false;
jest.mock('../src/data/usePeople', () => {
  const actual = jest.requireActual<{ useOwnPage: () => object }>('../src/data/usePeople');
  return {
    ...actual,
    useOwnPage: () => {
      const real = actual.useOwnPage();
      return mockNoPage ? { ...real, status: 'error', data: null } : real;
    },
  };
});
const mockBright = jest.fn();
jest.mock('../src/lib/brightness', () => ({
  ...jest.requireActual('../src/lib/brightness'),
  useBrightScreen: (on: boolean) => mockBright(on),
}));
const mockPhone = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
}));
/** The phone's own bars, as an Android phone of this size has them. */
const mockBars = { top: 24, bottom: 24, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => mockBars,
}));

const settle = () => act(async () => new Promise((done) => setTimeout(done, 80)));
const page = () => (
  <View testID="page">
    <TicketScreen />
  </View>
);
async function show(label: string) {
  mockSignedOut = /signed out/.test(label);
  mockParams = (await openBoard(label)).params ?? {};
  await render(page());
  await settle();
}
const boxes = () => layOut(find(screen.toJSON() as unknown as Json, 'page')!, mockPhone);
const at = (all: Box[], testID: string) => all.find((b) => b.node.props.testID === testID)!;
/** The phone says how high the words and the buttons are, and the scene makes room for them. */
async function measured() {
  const all = boxes();
  for (const { node, height } of all) {
    const id = String(node.props.testID ?? '');
    if (!/-(words|foot)$/.test(id)) continue;
    const layout = { x: 0, y: 0, width: 360, height };
    await fireEvent(screen.getByTestId(id), 'layout', { nativeEvent: { layout } });
  }
  return boxes();
}
const below = (box: Box) => box.y + box.height;
/** Where the phone's own bar begins: nothing to read lies on it. */
const bar = () => mockPhone.height - mockBars.bottom;

/** The ticket hook answers this, over a world that is as the board has it. */
function answer(is: Partial<MyTicket>) {
  mockTicket = { ticket: null, secondsLeft: null, saved: false, refused: null, ...is };
}
const event = {
  id: MARGIN_NOTES_EVENT,
  startsAt: lahoreMoment(2026, 11, 15, 21, 0),
  endsAt: lahoreMoment(2026, 11, 15, 23, 0),
};
/** The ticket the board's own event has, as the server would send it. */
async function ready(over: object = {}) {
  const known = await data.communitiesData().event(MARGIN_NOTES_EVENT);
  return {
    state: 'ready' as const,
    code: 'CT1.abc',
    freshFor: 120,
    name: 'Ayesha Khan',
    event: known as never,
    opensAt: new Date(event.startsAt - 30 * 60_000).toISOString(),
    ...over,
  };
}

beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockTicket = null;
  mockNoPage = false;
  mockPhone.height = 640;
  mockPhone.fontScale = 1;
});

const LABELS = BOARD_SECTIONS.flatMap(({ boards }) => boards)
  .map(({ label }) => label)
  .filter((label) => /^11\.\d+ Your ticket/.test(label));

describe('every state', () => {
  it('is in the list', () => expect(LABELS.length).toBeGreaterThan(12));

  it.each(LABELS)('%s', async (label) => {
    await show(label);
    expect(screen.queryByText(/[!—]|\bXP\b|\bcard\b/)).toBeNull();
    for (const scale of [1, 2]) {
      mockPhone.fontScale = scale;
      await screen.rerender(page());
      const wide = boxes()
        .filter(({ node }) => node.type === 'Text')
        .filter((box) => box.x < -0.5 || box.x + box.width > 360.5)
        .map((box) => ({ scale, words: JSON.stringify(box.node.children), x: box.x }));
      expect(wide).toEqual([]);
    }
  });
});

describe('the ticket', () => {
  it('has the code, whose it is, and what to do with it', async () => {
    await show('11.1 Your ticket');
    expect(screen.getByRole('header', { name: /^\w+.read, open.discussion$/ })).toBeOnTheScreen();
    expect(screen.getByText(/^Tonight, 9 to 11.pm, at Juniper$/)).toBeOnTheScreen();
    expect(screen.getByText(AYESHA.name)).toBeOnTheScreen();
    expect(screen.getByText('Show this to the host.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Your ticket code')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^New code in 2 minutes|^New code in 1 minute 5\d seconds/),
    ).toBeOnTheScreen();
    expect(mockBright).toHaveBeenLastCalledWith(true);
    // White, never pink: pink is the punch card's.
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.pink);
    await fireEvent.press(screen.getByRole('button', { name: 'Close the ticket' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('says the minutes and seconds left', async () => {
    await show('11.1 Your ticket');
    const ticket = await ready();
    answer({
      ticket: { ...ticket, event: ticket.event },
      secondsLeft: 102,
    });
    await screen.rerender(page());
    expect(screen.getByLabelText('New code in 1 minute 42 seconds')).toBeOnTheScreen();
    expect(screen.getByText('1:42')).toBeOnTheScreen();
  });

  it.each([1, 2])(
    'fits a low phone at %sx text, and the code never gets smaller',
    async (scale) => {
      mockPhone.fontScale = scale;
      await show('11.1 Your ticket');
      const all = boxes();
      const bubble = at(all, 'ticket-bubble');
      expect(bubble.width).toBe(ticketFrame.size);
      expect(bubble.height).toBe(ticketFrame.size);
      // All of the code is in view without a scroll.
      expect(below(bubble)).toBeLessThanOrEqual(mockPhone.height);
      // Nothing lies over anything else, from the top down.
      const order = scale === 1 ? ['ticket-what', 'ticket-timer'] : ['ticket-timer'];
      const rest = scale === 1 ? ['ticket-whose'] : ['ticket-what', 'ticket-whose'];
      const down = [...order, 'ticket-bubble', 'ticket-ground', ...rest].map((id) => at(all, id));
      down
        .slice(1)
        .forEach((box, i) => expect(box.y).toBeGreaterThanOrEqual(below(down[i]!) - 0.5));
      // With the usual text all of it is in view.
      if (scale === 1) expect(below(at(all, 'ticket-whose'))).toBeLessThanOrEqual(bar());
    },
  );

  it('keeps the last one without internet, and says what the host can do', async () => {
    await show('11.1 Your ticket');
    answer({ ticket: await ready({ saved: true }), saved: true });
    for (const scale of [1, 2]) {
      mockPhone.fontScale = scale;
      await screen.rerender(page());
      expect(screen.getByText('Saved')).toBeOnTheScreen();
      expect(screen.getByText('No connection. The host can mark you by hand.')).toBeOnTheScreen();
      expect(screen.queryByTestId('ticket-timer')).toBeNull();
      expect(screen.queryByText(/offline|without internet/i)).toBeNull();
      if (scale === 1) expect(below(at(boxes(), 'ticket-whose'))).toBeLessThanOrEqual(bar());
    }
  });

  it("keeps the name clear of the phone's bar under a title of two lines too", async () => {
    await show('11.1 Your ticket');
    const ticket = await ready();
    const title = 'October read, open discussion';
    const long = { ...ticket, event: { ...(ticket.event as object), title } as never };
    for (const saved of [false, true]) {
      answer({ ticket: { ...long, saved }, secondsLeft: saved ? null : 120, saved });
      await screen.rerender(page());
      expect(below(at(boxes(), 'ticket-whose'))).toBeLessThanOrEqual(bar());
    }
  });

  it('has the initial in the circle when their own page did not come', async () => {
    await show('11.1 Your ticket');
    mockNoPage = true;
    answer({ ticket: await ready({ saved: true }), saved: true });
    await screen.rerender(page());
    const { name } = await ready();
    expect(screen.getByText(name.charAt(0), { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('has its outline while it loads, and can be closed', async () => {
    await show('11.1 Your ticket');
    mockTicket = { ticket: null, secondsLeft: null, saved: false, refused: null };
    await screen.rerender(page());
    expect(screen.getByTestId('ticket-loading')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close the ticket' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('the scan', () => {
  it("turns the ticket into You're in by itself, with one buzz, and says it", async () => {
    await show('11.1 Your ticket, at the door');
    const buzz = jest.spyOn(haptics, 'success').mockImplementation(() => {});
    const say = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const ticket = await ready();
    answer({ ticket, secondsLeft: 60 });
    await screen.rerender(page());
    expect(screen.getByTestId('ticket')).toBeOnTheScreen();
    answer({ ticket: { state: 'in', at: new Date().toISOString(), event: ticket.event } });
    await screen.rerender(page());
    await settle();
    expect(screen.getByRole('header', { name: "You're in" })).toBeOnTheScreen();
    expect(screen.queryByTestId('ticket')).toBeNull();
    expect(buzz).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledTimes(1);
    await screen.rerender(page());
    expect(buzz).toHaveBeenCalledTimes(1);
  });

  it('comes by itself in the board for a film, after a new code', async () => {
    jest.useFakeTimers();
    mockParams =
      (await openBoard('11.1 Your ticket, for a film: a new code, then the host scans it'))
        .params ?? {};
    await render(page());
    const seen = async (ms: number) => {
      await act(async () => jest.advanceTimersByTimeAsync(ms));
      return screen.queryByTestId('ticket-timer');
    };
    expect(within((await seen(500))!).getByText(/^0:1[0-2]$/)).toBeOnTheScreen();
    expect(within((await seen(13_000))!).getByText(/^1:5\d$/)).toBeOnTheScreen();
    expect(await seen(10_000)).toBeNull();
    expect(screen.getByTestId('ticket-in')).toBeOnTheScreen();
    await screen.unmount();
    jest.useRealTimers();
  });

  it('is seen within two seconds when a host scans the code that shows', async () => {
    const buzz = jest.spyOn(haptics, 'success').mockImplementation(() => {});
    await show('11.1 Your ticket, at the door');
    expect(screen.getByTestId('ticket-qr')).toBeOnTheScreen();
    await act(() => hostScansTicket(MARGIN_NOTES_EVENT));
    expect(await screen.findByTestId('ticket-in', {}, { timeout: 2_000 })).toBeOnTheScreen();
    expect(buzz).toHaveBeenCalledTimes(1);
  });

  it('is no news to somebody who opens it later', async () => {
    const buzz = jest.spyOn(haptics, 'success').mockImplementation(() => {});
    await show('11.2 Your ticket: you are in');
    expect(screen.getByText(/^\w+.read, open.discussion, until.11.pm$/)).toBeOnTheScreen();
    expect(buzz).not.toHaveBeenCalled();
    // On with the evening: the event's page.
    await fireEvent.press(screen.getByRole('button', { name: /^Close/ }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(`/communities/event/${MARGIN_NOTES_EVENT}`);
  });
});

describe('no ticket', () => {
  const words = async (label: string, title: string, button: string) => {
    await show(label);
    expect(screen.getByTestId('no-ticket-title')).toHaveTextContent(title);
    expect(screen.queryByTestId('ticket-bubble')).toBeNull();
    // Its one button is in view on a low phone.
    expect(below(at(await measured(), 'no-ticket-button'))).toBeLessThanOrEqual(bar());
    await fireEvent.press(screen.getByRole('button', { name: button }));
  };

  it.each([
    ['11.1 Your ticket: the event is cancelled', 'This event is cancelled'],
    ['11.1 Your ticket: your place is gone', 'You have no place at this event'],
    ['11.1 Your ticket: the event is over', 'This event is over'],
    ['11.1 Your ticket: on the waitlist', "You're on the waitlist"],
  ])('%s', async (label, title) => {
    await words(label, title, 'See the event');
    const id = label.includes('waitlist') ? TUESDAY_BOARDS_EVENT : MARGIN_NOTES_EVENT;
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(`/communities/event/${id}`);
  });

  it('while a place is not paid for: the payment', async () => {
    await words('11.1 Your ticket: not paid yet', 'Your place is held', 'Pay for your place');
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/communities\/pay\//));
  });

  it('while the hosts look at the payment: when it opens', async () => {
    await words(
      '11.1 Your ticket: the hosts look at your payment',
      "Your payment isn't confirmed yet",
      'See your payment',
    );
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/communities\/pay\//));
  });

  it('says that it needs the internet where none was saved', async () => {
    await show('11.1 Your ticket: no internet, none saved');
    answer({ refused: 'offline' });
    await screen.rerender(page());
    expect(
      within(screen.getByTestId('ticket-failed')).getByText('Your ticket needs the internet.'),
    ).toBeOnTheScreen();
  });

  it('asks somebody signed out to sign in, and comes back here', async () => {
    await show('11.1 Your ticket: signed out');
    expect(screen.getByText('Sign in to open your ticket')).toBeOnTheScreen();
    expect(screen.queryByTestId('ticket')).toBeNull();
  });
});

describe('its day', () => {
  const at9 = {
    startsAt: new Date(event.startsAt).toISOString(),
    endsAt: new Date(event.endsAt).toISOString(),
  };
  it.each([
    [lahoreMoment(2026, 11, 15, 10, 0), 'Tonight, 9 to 11 pm'],
    [lahoreMoment(2026, 11, 14, 23, 50), 'Tomorrow, 9 to 11 pm'],
    [lahoreMoment(2026, 11, 1, 10, 0), 'Tue 15 Dec, 9 to 11 pm'],
  ])('from %s', (now, says) =>
    expect(ticketDay(at9, new Date(now))).toBe(says.replace(/ pm/, '\u00a0pm')),
  );
});
