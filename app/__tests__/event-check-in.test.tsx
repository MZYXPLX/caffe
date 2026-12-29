// Board 9.4: checked in at an event. The barista's scan at the host café during an event shows
// the event, the punches (doubled by the café's perk), and the event's XP and the drinks' apart; a
// scan with no drinks still counts; an organiser earns no event XP and the line says why. And
// D73: within 150 m, from 30 minutes before the start to the end, "Check in" works even while the
// café shows as closed.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import CheckInScreen from '../src/app/check-in';
import { eventHeadline, eventPunchLine, eventXpLine, noEventXpLine } from '../src/lib/checkIn';
import { currentWorld } from '../src/data/sim';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
import { exploreOf, type View } from '../src/data/sim/read';
import { SCAN_FROM_MS } from '../src/data/sim/rules/communities';
import { seedWorld } from '../src/data/sim/seed';
import { POSITION, spotAt } from '../src/data/invented';
import { getAppEnv } from '../src/lib/appEnv';
import {
  EVENT_CHECK_IN_FROM_MINUTES,
  eventOnForCheckIn,
  isHere,
  mainAction,
  mainActionLabel,
} from '../src/lib/cafe';
import { eventsAt } from '../src/lib/map/cafes';
import { BOARD_START, openBoard } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRouter.replace(href);
    return null;
  },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers({ now: 1_800_000_000_000 });
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  reduceMotion.mockResolvedValue(false);
  mockParams = {};
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** Opens the board's pass, lets the barista scan it, and lets the punches land and XP count. */
async function scanned(board: string) {
  mockParams = (await openBoard(board)).params ?? {};
  await render(<CheckInScreen />);
  await pass(0);
  expect(screen.getByTestId('check-in-pass')).toBeTruthy();
  await pass(COUNTER_DELAY_MS);
  await pass(3000);
}

const xpAdded = () => {
  const { props } = screen.getByTestId('event-xp-added', hidden);
  return (props.jestAnimatedProps?.value?.text ?? props.defaultValue) as string;
};
const text = (id: string) => screen.getByTestId(id, hidden).props.children as string;

describe('9.4: the words', () => {
  it('names the event and the café', () => {
    expect(eventHeadline('Margin Notes', 'Juniper')).toBe('Checked in to Margin Notes at Juniper');
  });

  it('says a double punch, and what a scan with no drinks means', () => {
    expect(eventPunchLine(1, 1)).toBe('2 punches for 1 drink, double punch at this event.');
    expect(eventPunchLine(3, 3)).toBe('6 punches for 3 drinks, double punch at this event.');
    expect(eventPunchLine(2, 0)).toBeNull();
    expect(eventPunchLine(0, 0)).toBe(
      'No drinks on this scan, so no punches. Being there still counts.',
    );
  });

  it('keeps the event XP and the drinks XP apart', () => {
    expect(eventXpLine({ event: 30, drinks: 10, drinkCount: 1, firstVisit: 0 })).toBe(
      '30 for the event, 10 for your drink',
    );
    expect(eventXpLine({ event: 30, drinks: 20, drinkCount: 2, firstVisit: 40 })).toBe(
      '30 for the event, 20 for your 2 drinks, 40 for your first visit here',
    );
    expect(eventXpLine({ event: 30, drinks: 0, drinkCount: 0, firstVisit: 0 })).toBe(
      '30 for the event',
    );
    const challenge = { event: 30, drinks: 10, drinkCount: 1, firstVisit: 0, challenges: 50 };
    expect(eventXpLine(challenge)).toBe('30 for the event, 10 for your drink, 50 for a challenge');
    expect(eventXpLine({ event: 0, drinks: 0, drinkCount: 0, firstVisit: 0 })).toBeNull();
  });

  it('says why an organiser, the host staff or a third event earn no event XP', () => {
    expect(noEventXpLine('organiser', 'Margin Notes', 'Juniper')).toBe(
      'No event XP: you organise Margin Notes, and organisers earn none at their own events.',
    );
    expect(noEventXpLine('staff', 'Margin Notes', 'Juniper')).toBe(
      'No event XP: you work at Juniper, and its staff earn none at its events.',
    );
    expect(noEventXpLine('daily_limit', 'Margin Notes', 'Juniper')).toMatch(/2 events a day/);
    expect(noEventXpLine(null, 'Margin Notes', 'Juniper')).toBeNull();
  });
});

describe('9.4: the screen', () => {
  it('shows the event, the doubled punches, and event XP apart from drink XP', async () => {
    await scanned('9.4 At an event, one drink');
    expect(screen.getByTestId('check-in-event')).toBeTruthy();
    expect(screen.getByText('Checked in to Margin Notes at Juniper', hidden)).toBeTruthy();
    expect(screen.getByText('Confirmed at the counter · 9:12 pm', hidden)).toBeTruthy();
    // One drink, two punches: 3 of 8 before.
    expect(screen.getByText('5 of 8 punches', hidden)).toBeTruthy();
    expect(screen.getAllByText('Now', hidden)).toHaveLength(2);
    expect(text('event-punch-line')).toBe('2 punches for 1 drink, double punch at this event.');
    expect(screen.getByText('3 more for your reward', hidden)).toBeTruthy();
    await pass(500);
    expect(xpAdded()).toBe('+40 XP');
    expect(text('event-xp-split')).toBe('30 for the event, 10 for your drink');
    expect(screen.getByTestId('event-xp-added', hidden)).toHaveStyle({ color: '#74E4DF' });
    expect(screen.queryByTestId('event-no-xp', hidden)).toBeNull();
    expect(
      screen.getByText('Counts toward Margin Notes on the community board.', hidden),
    ).toBeTruthy();
    // Written once, with the visit: one attendance for the event.
    const attendance = currentWorld()!.communities.attendance.filter(
      (a) => a.eventId === 'margin-notes' && a.userId === 'ayesha',
    );
    expect(attendance).toHaveLength(1);
  });

  it('leads to the Juniper card and back to the event', async () => {
    await scanned('9.4 At an event, one drink');
    await fireEvent.press(screen.getByText('See my Juniper card'));
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/wallet/juniper');
    await fireEvent.press(screen.getByText('Back to the event'));
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/communities/event/margin-notes');
  });

  it('counts a scan with no drinks as being there: event XP, no punches', async () => {
    await scanned('9.4 At an event, no drinks');
    expect(screen.getByText('Checked in to Margin Notes at Juniper', hidden)).toBeTruthy();
    expect(screen.getByText('3 of 8 punches', hidden)).toBeTruthy();
    expect(screen.queryAllByText('Now', hidden)).toHaveLength(0);
    expect(text('event-punch-line')).toBe(
      'No drinks on this scan, so no punches. Being there still counts.',
    );
    await pass(500);
    expect(xpAdded()).toBe('+30 XP');
    expect(text('event-xp-split')).toBe('30 for the event');
  });

  it('pays an organiser no event XP, and says why', async () => {
    await scanned('9.4 At an event, as its co-host');
    await pass(500);
    expect(xpAdded()).toBe('+10 XP');
    expect(text('event-xp-split')).toBe('10 for your drink');
    expect(text('event-no-xp')).toBe(
      'No event XP: you organise Margin Notes, and organisers earn none at their own events.',
    );
    // The café's perk still doubles the punches.
    expect(screen.getByText('5 of 8 punches', hidden)).toBeTruthy();
  });

  it('shows 9.3 for a visit with no event on', async () => {
    await scanned('9.3 Success, one drink');
    expect(screen.getByTestId('check-in-success')).toBeTruthy();
    expect(screen.queryByTestId('check-in-event')).toBeNull();
  });
});

describe('D73: checking in at an event past the café hours', () => {
  /** The world at a time on the board day, Ayesha at Juniper (closes 10 pm; the read is 9 to 11). */
  const at = (hour: number, minute = 0, place = spotAt('juniper')) => {
    const now = new Date(2026, 11, 15, hour, minute).getTime();
    const view: View = { world: seedWorld(BOARD_START, 0), now, position: place };
    const explore = exploreOf(view);
    const juniper = explore.cafes.find((c) => c.id === 'juniper')!;
    const clock = hour * 60 + minute;
    return {
      action: mainAction(place, juniper, clock, eventsAt(explore, 'juniper')),
      juniper,
      clock,
    };
  };

  it('keeps the window the world counts scans in', () => {
    expect(EVENT_CHECK_IN_FROM_MINUTES * 60_000).toBe(SCAN_FROM_MS);
  });

  it('offers Check in while Juniper is closed and the event is on', () => {
    const { action, juniper } = at(22, 15);
    expect(action).toBe('checkIn');
    expect(mainActionLabel(action, juniper)).toBe('Check in at Juniper');
  });

  it('waits for opening time after the event is over', () => {
    expect(at(23, 0).action).toBe('checkInLater');
    expect(at(23, 30).action).toBe('checkInLater');
  });

  it('counts from 30 minutes before the start, on today only', () => {
    const events = [{ cafeId: 'juniper', day: 0, starts: 21 * 60, ends: 23 * 60 }];
    expect(eventOnForCheckIn(events, 'juniper', 20 * 60 + 29)).toBe(false);
    expect(eventOnForCheckIn(events, 'juniper', 20 * 60 + 30)).toBe(true);
    expect(eventOnForCheckIn(events, 'juniper', 22 * 60 + 59)).toBe(true);
    expect(eventOnForCheckIn(events, 'juniper', 23 * 60)).toBe(false);
    expect(eventOnForCheckIn([{ ...events[0]!, day: 1 }], 'juniper', 22 * 60)).toBe(false);
    expect(eventOnForCheckIn(events, 'grove-coffee', 22 * 60)).toBe(false);
  });

  it('still routes from further than 150 m, event or not', () => {
    expect(isHere(POSITION, at(22, 15).juniper)).toBe(false);
    expect(at(22, 15, POSITION).action).toBe('route');
  });

  it('leaves a closed café with no event waiting for opening time', () => {
    const grove = spotAt('grove-coffee');
    const now = new Date(2026, 11, 15, 19).getTime();
    const view: View = { world: seedWorld(BOARD_START, 0), now, position: grove };
    const explore = exploreOf(view);
    const cafe = explore.cafes.find((c) => c.id === 'grove-coffee')!;
    expect(mainAction(grove, cafe, 19 * 60, eventsAt(explore, 'grove-coffee'))).toBe(
      'checkInLater',
    );
  });
});
