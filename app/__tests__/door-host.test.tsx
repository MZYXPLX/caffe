// The door of an event on the host's own phone (11.3 to 11.8, 11.11, 11.12): the scanner and each thing it says,
// marking by hand, and that everything fits on a low phone with the largest text.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import ManageScreen from '../src/app/organiser/[communityId]/event/[eventId]/index';
import MarkScreen from '../src/app/organiser/[communityId]/event/[eventId]/mark';
import PaymentsScreen from '../src/app/organiser/[communityId]/event/[eventId]/payments';
import ScanScreen from '../src/app/organiser/[communityId]/event/[eventId]/scan';
import { doorTimes, opensText, untilWhen } from '../src/components/door/copy';
import { CLOSES_AFTER_MS, SLOW_MS } from '../src/components/door/DoorScanner';
import { refusalText } from '../src/components/organiser/copy';
import type { ScanAnswer } from '../src/data';
import { dataSource } from '../src/data/active';
import { skipAhead } from '../src/data/sim/actions';
import { setConnection } from '../src/data/sim/connection';
import { doorCodes } from '../src/data/sim/scans';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { OUT_OF_SIGHT_MS } from '../src/lib/codeForm';
import { haptics } from '../src/lib/haptics';
import { lahoreMoment } from '../src/lib/lahore';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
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
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const { __setPermission: setPermission } = jest.requireMock('expo-camera') as {
  __setPermission: (next?: { granted: boolean; canAskAgain: boolean }) => void;
};

const EVENT = 'margin-notes';
const HOUR = 3_600_000;
const EVENT_PAGE = {
  pathname: '/organiser/[communityId]/event/[eventId]',
  params: { communityId: 'margin-notes', eventId: EVENT },
};
const wait = (ms = 60) => act(async () => new Promise((done) => setTimeout(done, ms)));
/** Times are held together with a space that does not break. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.flat();

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockPhone, { width: 390, height: 844, fontScale: 1 });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  for (const kind of ['success', 'warning', 'light'] as const) {
    jest.spyOn(haptics, kind).mockImplementation(() => {});
  }
});
afterEach(async () => {
  await setConnection('online');
});

async function show(label: string, Page: () => React.ReactElement | null) {
  const route = await openBoard(label);
  mockParams = route.params ?? {};
  await render(<Page />);
  await wait();
}
const tap = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait();
};
/** The camera sees one of the invented tickets. */
const ticket = async (label: string) => {
  let payload = '';
  await act(async () => {
    payload = await doorCodes(EVENT)
      .find((code) => code.label === label)!
      .read();
  });
  return payload;
};
/** The scanner measures how long a code was out of sight: by this clock, not by how busy the machine is. */
const phoneNow = performance.now;
const holdClock = () => {
  let at = 1_000_000;
  performance.now = () => at;
  return (ms: number) => {
    at += ms;
  };
};
afterEach(() => {
  performance.now = phoneNow;
  setPermission();
});

const see = async (payload: string) => {
  await fireEvent(screen.getByTestId('door-camera'), 'barcodeScanned', { data: payload });
  await wait();
};
const answer = () => screen.getByTestId('door-answer');
const changeEvent = (edit: object) =>
  act(async () =>
    updateWorld(({ communities }) => ({
      communities: {
        ...communities,
        events: communities.events.map((e) => (e.id === EVENT ? { ...e, ...edit } : e)),
      },
    })),
  );

describe('the scanner (11.4 to 11.6)', () => {
  it('lets one guest in after the other without a tap, and reads each code once', async () => {
    const pass = holdClock();
    await show('11.4 The scanner', ScanScreen);
    expect(screen.getByTestId('door-count')).toHaveTextContent('9 of 14 here');
    expect(screen.getByText('Point at their ticket')).toBeOnTheScreen();
    const [first, second] = doorCodes(EVENT).map((code) => code.label);

    const one = await ticket(first!);
    await see(one);
    expect(answer()).toHaveTextContent(`${first} is in`);
    expect(screen.getByTestId('door-frame-good', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('door-count')).toHaveTextContent('10 of 14 here');
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(said()).toEqual([`${first} is in. 10 of 14 here`]);

    // Still held up to the camera.
    pass(60);
    await see(one);
    pass(60);
    await see(one);
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(haptics.warning).not.toHaveBeenCalled();

    await see(await ticket(second!));
    expect(answer()).toHaveTextContent(`${second} is in`);
    expect(screen.getByTestId('door-count')).toHaveTextContent('11 of 14 here');
    expect(haptics.success).toHaveBeenCalledTimes(2);
  });

  it.each([
    [OUT_OF_SIGHT_MS - 1, 'the same showing', 0],
    [OUT_OF_SIGHT_MS, 'shown again', 1],
  ])('a ticket out of sight for %s ms is %s', async (gap, _, warnings) => {
    const pass = holdClock();
    await show('11.4 The scanner', ScanScreen);
    const one = await ticket('Ayesha Rana');
    await see(one);
    pass(gap);
    await see(one);
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(haptics.warning).toHaveBeenCalledTimes(warnings);
  });

  it.each([
    ['already used', /^Already used\s*\d{1,2}(:\d\d)? pm$/, null],
    ['for another event', 'This ticket is for another event', null],
    ['out of date', 'This code is out of date.', 'Ask them to open the ticket again.'],
    ['a punch card', "That's their punch card.", 'Ask for the event ticket.'],
    ['a guest who gave up their place', 'This guest gave up their place', null],
  ])('says it of a ticket %s, in amber with one buzz', async (label, title, line) => {
    await show(`11.6 The scanner, ${label}`, ScanScreen);
    expect(answer()).toHaveTextContent(title);
    if (line) expect(screen.getByText(line)).toBeOnTheScreen();
    expect(screen.getByTestId('door-other')).toBeOnTheScreen();
    expect(screen.getByTestId('door-count')).toHaveTextContent(
      label === 'already used' ? '10 of 14 here' : '9 of 14 here',
    );
    expect(haptics.warning).toHaveBeenCalledTimes(1);
    expect(haptics.success).not.toHaveBeenCalled();
    expect(said()).toHaveLength(1);
    expect(screen.getByTestId('door-camera')).toBeOnTheScreen();
  });

  it('lets a guest in who gave up their place, when there is room', async () => {
    await show('11.6 The scanner, a guest who gave up their place', ScanScreen);
    await tap('door-let-in');
    expect(answer()).toHaveTextContent(/ is in$/);
    expect(screen.getByTestId('door-count')).toHaveTextContent('10 of 15 here');
  });

  it('for a film, two guests come one after the other with no tap between them', async () => {
    jest.useFakeTimers();
    const route = await openBoard('11.5 A good scan, for a film: two guests, one after the other');
    mockParams = route.params ?? {};
    const [one, two] = mockParams.guests!.split('|');
    await render(<ScanScreen />);
    await act(async () => jest.advanceTimersByTimeAsync(4000));
    expect(screen.queryByTestId('door-answer')).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(answer()).toHaveTextContent(`${one} is in`);
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    expect(answer()).toHaveTextContent(`${two} is in`);
    expect(screen.getByTestId('door-count')).toHaveTextContent('11 of 14 here');
    await screen.unmount();
    jest.useRealTimers();
  });

  it('a payment nobody confirmed: the guest is in, and See the proof leads to it', async () => {
    await show('11.6 The scanner, payment not confirmed', ScanScreen);
    expect(answer()).toHaveTextContent(/ is in$/);
    expect(screen.getByText('Payment not confirmed')).toBeOnTheScreen();
    expect(said()[0]).toMatch(/ is in\. Payment not confirmed\. 10 of 14 here$/);
    await tap('door-proof');
    const payment = currentWorld()!.payments.payments.at(-1)!;
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/organiser/[communityId]/event/[eventId]/payments',
      params: { ...EVENT_PAGE.params, first: payment.id },
    });
    // The list of the payments that is there, with Received and Not received.
    await screen.unmount();
    mockParams = { ...EVENT_PAGE.params, first: payment.id };
    await render(<PaymentsScreen />);
    await wait();
    expect(screen.getAllByTestId(/^received-/)[0]).toBe(
      screen.getByTestId(`received-${payment.id}`),
    );
    expect(screen.getByTestId(`not-received-${payment.id}`)).toBeOnTheScreen();
  });

  it('somebody who blocked the host is a guest with a ticket: no name, no picture', async () => {
    await show('11.6 The scanner, somebody who blocked you', ScanScreen);
    expect(answer()).toHaveTextContent('Guest with a ticket is in');
    expect(screen.queryByTestId('door-face')).toBeNull();
  });

  it('has the torch, marking by hand, and a way back to the event', async () => {
    await show('11.4 The scanner', ScanScreen);
    expect(screen.getByTestId('door-camera').props).toMatchObject({ enableTorch: false });
    await tap('door-torch');
    expect(screen.getByTestId('door-camera').props).toMatchObject({ enableTorch: true });
    expect(screen.getByRole('button', { name: 'Turn off the torch' })).toBeSelected();
    await tap('door-mark');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: `${EVENT_PAGE.pathname}/mark`,
      params: EVENT_PAGE.params,
    });
    await tap('door-close');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(EVENT_PAGE);
  });
});

describe('what stands in the way of scanning (11.3)', () => {
  it('no camera allowed: why it is needed, and marking by hand', async () => {
    await show('11.3 The scanner, no camera allowed', ScanScreen);
    expect(screen.getByText('Commotion needs the camera to scan tickets.')).toBeOnTheScreen();
    expect(screen.getByTestId('door-mark')).toBeOnTheScreen();
    expect(screen.queryByTestId('door-camera')).toBeNull();
    await tap('door-allow');
    expect(screen.getByTestId('door-camera')).toBeOnTheScreen();
  });

  it('a phone without a camera: the frame is drawn for its board only, and a picked ticket is read', async () => {
    setPermission({ granted: false, canAskAgain: true });
    await show('11.4 The scanner', ScanScreen);
    expect(screen.getByTestId('door-allow')).toBeOnTheScreen();
    expect(screen.queryByText('Point at their ticket')).toBeNull();
    await screen.unmount();

    await show('11.4 The scanner, a phone without a camera', ScanScreen);
    expect(screen.getByTestId('door-frame', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Point at their ticket')).toBeOnTheScreen();
    expect(screen.queryByTestId('door-no-camera')).toBeNull();
    expect(screen.queryByTestId('door-camera')).toBeNull();
    await screen.unmount();

    await show('11.5 A good scan', ScanScreen);
    expect(answer()).toHaveTextContent(/ is in$/);
    expect(screen.queryByTestId('door-no-camera')).toBeNull();
  });

  it('refused for good: to the settings of the phone', async () => {
    await show('11.3 The scanner, the camera off for good', ScanScreen);
    expect(screen.getByTestId('door-settings')).toBeOnTheScreen();
    expect(screen.queryByTestId('door-allow')).toBeNull();
    expect(screen.getByTestId('door-mark')).toBeOnTheScreen();
  });

  it('no internet: nothing is checked and nothing is kept, and it goes on by itself', async () => {
    await show('11.4 The scanner', ScanScreen);
    const [first] = doorCodes(EVENT).map((code) => code.label);
    const payload = await ticket(first!);
    await act(async () => setConnection('offline'));
    await wait();
    expect(screen.getByTestId('door-offline')).toHaveTextContent(
      /No connection\..*Tickets can't be checked right now\..*You can mark people by hand later\./,
    );
    await see(payload);
    expect(haptics.success).not.toHaveBeenCalled();
    await act(async () => setConnection('online'));
    await wait();
    expect(screen.queryByTestId('door-offline')).toBeNull();
    await see(payload);
    expect(answer()).toHaveTextContent(`${first} is in`);
  });

  it('opened without internet: the same words, and the scanner once there is some', async () => {
    await show('11.3 The scanner, no internet', ScanScreen);
    expect(screen.getByTestId('door-offline')).toBeOnTheScreen();
    expect(screen.queryByTestId('door-camera')).toBeNull();
    await act(async () => setConnection('online'));
    await wait();
    expect(screen.queryByTestId('door-offline')).toBeNull();
    expect(screen.getByTestId('door-camera')).toBeOnTheScreen();
  });

  it('opens by itself 30 minutes before the start, and ends with the event', async () => {
    await openBoard('13.18 Manage one event');
    mockParams = EVENT_PAGE.params;
    await render(<ScanScreen />);
    await wait();
    expect(screen.getByTestId('door-notYet')).toHaveTextContent(/Scanning opens at 8:30 pm/);
    await tap('door-back');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith(EVENT_PAGE);
    await act(async () => skipAhead(3.5 * HOUR));
    await wait();
    expect(screen.getByTestId('door-camera')).toBeOnTheScreen();
    await act(async () => skipAhead(2.5 * HOUR));
    await wait();
    expect(screen.getByTestId('door-over')).toHaveTextContent(
      /This event is over.*You can mark people who weren't scanned until tomorrow, 11 pm\./,
    );
    expect(screen.getByTestId('door-mark')).toBeOnTheScreen();
  });

  it('cancelled meanwhile: it says so and closes to the event', async () => {
    await show('11.4 The scanner', ScanScreen);
    await changeEvent({ status: 'cancelled' });
    await wait();
    expect(screen.getByTestId('door-cancelled')).toHaveTextContent(/This event was cancelled/);
    expect(screen.queryByTestId('door-camera')).toBeNull();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await wait(CLOSES_AFTER_MS + 100);
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(EVENT_PAGE);
  });

  it('an answer that takes long: it says what is going on, and the ticket is not read again', async () => {
    await show('11.4 The scanner', ScanScreen);
    let answered = (_: ScanAnswer) => {};
    const scan = jest
      .spyOn(dataSource().door, 'scan')
      .mockImplementation(() => new Promise((done) => (answered = done)));
    const payload = await ticket('Ayesha Rana');
    await see(payload);
    expect(screen.getByLabelText('Checking the ticket')).toBeOnTheScreen();
    await wait(SLOW_MS + 100);
    expect(screen.getByText('Checking the ticket')).toBeOnTheScreen();
    await see(payload);
    await act(async () => answered({ kind: 'otherEvent' }));
    await wait();
    expect(screen.queryByTestId('door-checking')).toBeNull();
    expect(answer()).toHaveTextContent('This ticket is for another event');
    await see(payload);
    expect(scan).toHaveBeenCalledTimes(1);
    scan.mockRestore();
  });

  it('no host any more: the next ticket says so, and it closes', async () => {
    await show('11.4 The scanner', ScanScreen);
    // The server knows before the phone does.
    const scan = jest
      .spyOn(dataSource().door, 'scan')
      .mockResolvedValue({ kind: 'closed', why: 'notHost' });
    await see(await ticket('Ayesha Rana'));
    expect(scan).toHaveBeenCalledTimes(1);
    scan.mockRestore();
    expect(screen.getByTestId('door-notHost')).toBeOnTheScreen();
    expect(screen.getByText(refusalText('not_organiser'))).toBeOnTheScreen();
    expect(haptics.success).not.toHaveBeenCalled();
    await wait(CLOSES_AFTER_MS + 100);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(EVENT_PAGE);
  });
});

describe('marking by hand (11.7)', () => {
  const rows = () =>
    screen.getAllByTestId(/^guest-/).map((row) => String(row.props.accessibilityLabel));

  it('who was not scanned comes first; a tap marks and a second one takes it back', async () => {
    await show('11.7 Marking by hand', MarkScreen);
    expect(screen.getByText('Who came?')).toBeOnTheScreen();
    expect(screen.getByTestId('mark-until')).toHaveTextContent(
      'You can do this until tomorrow, 11 pm.',
    );
    expect(screen.getByTestId('mark-count')).toHaveTextContent('12 of 14 came');
    const before = rows();
    expect(before).toHaveLength(14);
    expect(before.slice(0, 2).every((label) => label.endsWith(', Not scanned'))).toBe(true);
    expect(before.slice(2).every((label) => /, Scanned at \d/.test(label))).toBe(true);

    const [first] = screen.getAllByRole('checkbox');
    const { testID } = first!.props as { testID: string };
    const names = before.map((label) => label.split(',')[0]);
    await tap(testID);
    expect(screen.getByTestId(testID)).toBeChecked();
    expect(screen.getByTestId(testID)).toHaveTextContent(/Marked by hand/);
    expect(screen.getByTestId('mark-count')).toHaveTextContent('13 of 14 came');
    // Nobody moved under the finger.
    expect(rows().map((label) => label.split(',')[0])).toEqual(names);
    expect(currentWorld()!.communities.attendance.at(-1)).toMatchObject({ how: 'hand' });

    await tap(testID);
    expect(screen.getByTestId(testID)).not.toBeChecked();
    expect(screen.getByTestId('mark-count')).toHaveTextContent('12 of 14 came');
    // A scan is not taken back here.
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('a mark that did not get there goes back and says so', async () => {
    await show('11.7 Marking by hand', MarkScreen);
    const [first] = screen.getAllByRole('checkbox');
    const { testID } = first!.props as { testID: string };
    await act(async () => setConnection('offline'));
    await wait();
    await tap(testID);
    expect(screen.getByTestId(testID)).not.toBeChecked();
    expect(screen.getByTestId(testID)).toHaveTextContent(/Not saved\. Tap to try again\./);
    expect(screen.getByTestId('mark-count')).toHaveTextContent('12 of 14 came');
    await act(async () => setConnection('online'));
    await wait();
    // Nothing waited on the phone to be sent.
    expect(screen.getByTestId(testID)).not.toBeChecked();
    await tap(testID);
    expect(screen.getByTestId(testID)).toBeChecked();
  });

  it('works the next day until the hour the event ended, and then the number is final', async () => {
    await show('11.7 Marking by hand, the next day', MarkScreen);
    expect(screen.getByTestId('mark-until')).toHaveTextContent('You can do this until 11 pm.');
    await tap((screen.getAllByRole('checkbox')[0]!.props as { testID: string }).testID);
    expect(screen.getByTestId('mark-count')).toHaveTextContent('13 of 14 came');
    await act(async () => skipAhead(12 * HOUR));
    await wait();
    expect(screen.getByTestId('mark-closed')).toHaveTextContent(/^The number is final\./);
    expect(screen.queryAllByTestId(/^guest-/)).toHaveLength(0);
    expect(screen.getByTestId('mark-count')).toHaveTextContent('13 of 14 came');
  });

  it('opened before the doors it fills by itself when they open', async () => {
    await openBoard('13.18 Manage one event');
    mockParams = EVENT_PAGE.params;
    await render(<MarkScreen />);
    await wait();
    expect(screen.getByTestId('mark-closed')).toHaveTextContent(
      'You can mark people from 8:30 pm.',
    );
    await act(async () => skipAhead(3.5 * HOUR));
    await wait();
    expect(rows()).toHaveLength(14);
    expect(screen.getByTestId('mark-count')).toHaveTextContent('0 of 14 here');
  });

  it('goes back to where the host came from', async () => {
    await show('11.7 Marking by hand', MarkScreen);
    await tap('top-back');
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('until when, in Lahore’s own days', () => {
  const at = (day: number, hour: number, minute = 0) =>
    lahoreMoment(2026, 11, day, hour) + minute * 60_000;

  it('an event past midnight', () => {
    // Tue 15 Dec, 11 pm to 1 am.
    const { opens, marksUntil } = doorTimes({
      startsAt: new Date(at(15, 23)).toISOString(),
      endsAt: new Date(at(16, 1)).toISOString(),
    });
    expect(plain(opensText(opens, at(15, 17)))).toBe('Scanning opens at 10:30 pm');
    expect(plain(opensText(opens, at(14, 17)))).toBe('Scanning opens tomorrow at 10:30 pm');
    expect(plain(opensText(opens, at(12, 17)))).toBe('Scanning opens on Tue 15 Dec at 10:30 pm');
    expect(plain(untilWhen(marksUntil, at(15, 23, 30)))).toBe('Thu 17 Dec, 1 am');
    expect(plain(untilWhen(marksUntil, at(16, 1, 10)))).toBe('tomorrow, 1 am');
    expect(plain(untilWhen(marksUntil, at(17, 0, 30)))).toBe('1 am');
  });

  it('an evening, on the day and on the next', () => {
    const { marksUntil } = doorTimes({
      startsAt: new Date(at(15, 21)).toISOString(),
      endsAt: new Date(at(15, 23)).toISOString(),
    });
    expect(plain(untilWhen(marksUntil, at(15, 23, 20)))).toBe('tomorrow, 11 pm');
    expect(plain(untilWhen(marksUntil, at(16, 9)))).toBe('11 pm');
  });
});

describe('as the boards draw it, on a phone of 390 by 844', () => {
  const at = (testID: string) =>
    layOut(find(screen.toJSON() as unknown as Json, 'door-scanner')!, mockPhone).find(
      (box) => box.node.props.testID === testID,
    )!;

  it.each([
    ['already used', 'danger'],
    ['for another event', 'danger'],
    ['out of date', 'caution'],
    ['a punch card', 'caution'],
    ['a guest who gave up their place', 'caution'],
  ])('%s: a %s sign, and the card as high and as far from the buttons', async (label, tone) => {
    await show(`11.6 The scanner, ${label}`, ScanScreen);
    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId(`door-sign-${tone}`, hidden)).toHaveStyle({
      backgroundColor: tone === 'danger' ? '#FF8F8F' : '#F2B66D',
      width: 88,
      height: 88,
    });
    const card = at('door-other');
    expect(card.height).toBeGreaterThanOrEqual(168);
    expect(at('door-mark').y - (card.y + card.height)).toBe(24);
  });

  it('a good scan: 168 high, 24 above the buttons', async () => {
    await show('11.5 A good scan', ScanScreen);
    const card = at('door-in');
    expect(card.height).toBe(168);
    expect(at('door-mark').y - (card.y + card.height)).toBe(24);
  });

  it('no internet: a card with an amber sign, in the same place', async () => {
    await show('11.3 The scanner, no internet', ScanScreen);
    expect(screen.getByTestId('door-sign-caution', { includeHiddenElements: true })).toBeTruthy();
    const card = at('door-offline');
    expect([card.x, card.width]).toEqual([16, 358]);
    // The buttons' room: 56, 16 under them and the 24 between.
    expect(844 - (card.y + card.height)).toBe(96);
  });

  it('the words under the frame and the question for the camera stand where the board has them', async () => {
    // The board's phone less its status bar (48) and the room under the buttons that is the phone's own (16).
    Object.assign(mockPhone, { height: 780 });
    await show('11.4 The scanner', ScanScreen);
    const words = layOut(find(screen.toJSON() as unknown as Json, 'door-scanner')!, mockPhone).find(
      (box) => box.node.children?.[0] === 'Point at their ticket',
    )!;
    expect(Math.round(words.y) + 48).toBe(556);
    await screen.unmount();
    await show('11.3 The scanner, no camera allowed', ScanScreen);
    expect(Math.round(at('door-allow').y) + 48).toBe(250 + 60 + 20);
  });

  it.each([390, 360])(
    'the words of a payment nobody confirmed are in the middle of their band, %s wide',
    async (width) => {
      Object.assign(mockPhone, { width });
      await show('11.6 The scanner, payment not confirmed', ScanScreen);
      const all = layOut(find(screen.toJSON() as unknown as Json, 'door-scanner')!, mockPhone);
      const says = (text: string) => all.find((box) => box.node.children?.[0] === text)!;
      const band = all.find((box) => box.node.props.testID === 'door-proof')!;
      const [first, last] = [says('Payment not confirmed'), says('See the proof')];
      const under = band.y + band.height - (last.y + last.height);
      expect(Math.abs(first.y - band.y - under)).toBeLessThanOrEqual(1);
    },
  );

  it('a scan has a quiet tick, a mark by hand a white circle', async () => {
    await show('11.7 Marking by hand', MarkScreen);
    const hidden = { includeHiddenElements: true };
    expect(screen.getAllByTestId('tick-scan', hidden)[0]).toHaveStyle({
      borderColor: 'transparent',
    });
    expect(screen.queryByTestId('tick-hand', hidden)).toBeNull();
    await tap(screen.getAllByTestId(/^guest-/)[0]!.props.testID as string);
    expect(screen.getByTestId('tick-hand', hidden)).toHaveStyle({ backgroundColor: '#F3F5F6' });
  });
});

describe('on a phone of 360 by 640, also with the largest text', () => {
  const SCANNER = [
    '11.4 The scanner',
    '11.4 The scanner, a phone without a camera',
    '11.5 A good scan',
    '11.6 The scanner, already used',
    '11.6 The scanner, payment not confirmed',
    '11.6 The scanner, for another event',
    '11.6 The scanner, out of date',
    '11.6 The scanner, a punch card',
    '11.6 The scanner, a guest who gave up their place',
    '11.6 The scanner, somebody who blocked you',
    '11.3 The scanner, no camera allowed',
    '11.3 The scanner, the camera off for good',
    '11.3 The scanner, no internet',
  ];
  const both = (labels: string[]) => labels.flatMap((l) => [[l, 1] as const, [l, 2] as const]);

  function boxes(root: string) {
    const page = find(screen.toJSON() as unknown as Json, root)!;
    const all = layOut(page, mockPhone);
    const of = (testID: string) => all.find((box) => box.node.props.testID === testID);
    const words = all.filter((box) => box.node.type === 'Text');
    expect(words.length).toBeGreaterThan(1);
    for (const box of words) {
      expect(box.x).toBeGreaterThanOrEqual(-0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(360.5);
    }
    return { of };
  }

  it.each(both(SCANNER))('%s at %s times the text size', async (label, fontScale) => {
    Object.assign(mockPhone, { width: 360, height: 640, fontScale });
    await show(label, ScanScreen);
    const { of } = boxes('door-scanner');
    if (label.endsWith('no internet')) {
      const words = of('door-offline')!;
      const frame = of('door-frame')!;
      expect(words.y).toBeGreaterThanOrEqual(frame.y + frame.height);
      expect(words.y + words.height).toBeLessThanOrEqual(640 - 72);
      expect(of('door-mark')).toBeUndefined();
      return;
    }
    const foot = of('door-mark')!;
    expect(foot.y + foot.height).toBeLessThanOrEqual(640);
    const card = of('door-in') ?? of('door-other');
    if (card) {
      // Under the frame, and whole above the buttons without scrolling.
      const frame = of('door-frame') ?? of('door-frame-good')!;
      expect(card.y).toBeGreaterThanOrEqual(frame.y + frame.height);
      expect(card.y + card.height).toBeLessThanOrEqual(foot.y);
    }
  });

  it.each(
    both([
      '11.7 Marking by hand',
      '11.7 Marking by hand, somebody marked',
      '11.7 Marking by hand, no longer',
    ]),
  )('%s at %s times the text size', async (label, fontScale) => {
    Object.assign(mockPhone, { width: 360, height: 640, fontScale });
    await show(label, MarkScreen);
    boxes('mark-guests');
  });

  it.each(
    both([
      '13.18 Manage one event',
      '13.18 Manage one event, the doors are open',
      '13.7 Manage one event, while it is on',
      '11.8 The event is over',
    ]),
  )('%s at %s times the text size', async (label, fontScale) => {
    Object.assign(mockPhone, { width: 360, height: 640, fontScale });
    await show(label, ManageScreen);
    const { of } = boxes('manage-event');
    const button = of('manage-scan') ?? of('manage-mark')!;
    expect(button.y + button.height).toBeLessThanOrEqual(640);
    // What the page says keeps room above the numbers and the button.
    const numbers = of('manage-opens') ?? of('manage-here') ?? of('manage-came')!;
    expect(numbers.y).toBeGreaterThan(260);
  });
});
