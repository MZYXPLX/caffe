// The organiser's screens (boards 13.1 to 13.12), each opened from its board in the simulated world
// with Zara Iqbal on the phone, and the one rule they add: an event only inside the café's hours.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import AnnounceScreen from '../src/app/organiser/[communityId]/announce';
import EditScreen from '../src/app/organiser/[communityId]/edit';
import EventsScreen from '../src/app/organiser/[communityId]/index';
import PostedScreen from '../src/app/organiser/[communityId]/posted';
import ChangeScreen from '../src/app/organiser/[communityId]/event/[eventId]/change';
import ManageScreen from '../src/app/organiser/[communityId]/event/[eventId]/index';
import RequestsScreen from '../src/app/organiser/[communityId]/event/[eventId]/requests';
import { endChoices, firstTimes, midnight, startChoices } from '../src/components/organiser/when';
import { changeText } from '../src/components/organiser/ChangeEventView';
import { shareText } from '../src/components/organiser/shareEvent';
import { CITY_CAFES } from '../src/data/invented';
import { skipAhead } from '../src/data/sim/actions';
import { worldNow } from '../src/data/sim/counter';
import { postEvent, timeProblem } from '../src/data/sim/rules/communities';
import { currentWorld } from '../src/data/sim/store';
import { getAppEnv } from '../src/lib/appEnv';
import { insideHours } from '../src/lib/eventHours';
import { lahoreMoment } from '../src/lib/lahore';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
// The words and switches about pushes as they are built, for the day pushes work (D111).
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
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
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///picked.jpg' }],
  })),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

async function show(label: string, Screen: () => React.ReactElement | null) {
  const route = await openBoard(label);
  mockParams = route.params ?? {};
  await render(<Screen />);
  await act(async () => {});
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
const tap = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const world = () => currentWorld()!;
const part = () => world().communities;
const now = () => worldNow(world());
const HOUR = 3_600_000;
const JUNIPER = 'juniper';

describe('the café hours rule, kept in one place (13.5, D73)', () => {
  const cafe = { opens: 8 * 60, closes: 23 * 60 };
  const day = lahoreMoment(2026, 11, 20);

  it('allows an event inside the hours and refuses one outside', () => {
    expect(insideHours(cafe, day + 21 * HOUR, day + 23 * HOUR)).toBe(true);
    expect(insideHours(cafe, day + 7 * HOUR, day + 9 * HOUR)).toBe(false);
    expect(insideHours(cafe, day + 22 * HOUR, day + 24 * HOUR)).toBe(false);
    expect(insideHours({ opens: 8 * 60, closes: 25 * 60 }, day + 23 * HOUR, day + 25 * HOUR)).toBe(
      true,
    );
  });

  it('the data rule refuses what the picker greys out', async () => {
    await openBoard('13.6 Your events');
    const juniper = CITY_CAFES.find((c) => c.id === JUNIPER)!;
    const t = now();
    const tomorrow = midnight(t) + 24 * HOUR;
    const starts = startChoices(tomorrow, juniper, t);
    const closed = starts.find((c) => !c.open)!;
    const open = starts.find((c) => c.open)!;
    expect(timeProblem(JUNIPER, closed.at, closed.at + HOUR / 2, t)).toBe('cafe_closed');
    expect(timeProblem(JUNIPER, open.at, open.at + HOUR / 2, t)).toBeNull();
    for (const end of endChoices(open.at, juniper)) {
      expect(timeProblem(JUNIPER, open.at, end.at, t) === null).toBe(end.open);
    }
  });

  it('suggests a first time the café is open', async () => {
    await openBoard('13.6 Your events');
    const juniper = CITY_CAFES.find((c) => c.id === JUNIPER)!;
    const t = now();
    const first = firstTimes(juniper, t);
    expect(insideHours(juniper, first.start, first.end)).toBe(true);
    expect(first.start).toBeGreaterThan(t);
  });
});

describe('13.1 the community page with the organiser tools', () => {
  it('shows the Organiser chip and opens each tool', async () => {
    await show('13.1 Community page: organiser view', CommunityScreen);
    expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
    expect(screen.getByText(/86 members/)).toBeOnTheScreen();
    const tools = within(screen.getByTestId('organiser-tools'));
    for (const [label, pathname] of [
      ['Post an event', '/organiser/[communityId]/post'],
      ['Edit page', '/organiser/[communityId]/edit'],
      ['Announce', '/organiser/[communityId]/announce'],
      ['Manage your events', '/organiser/[communityId]'],
    ] as const) {
      await fireEvent.press(tools.getByRole('button', { name: label }));
      expect(mockRouter.push).toHaveBeenLastCalledWith({
        pathname,
        params: { communityId: 'margin-notes' },
      });
    }
  });
});

describe('13.2 Edit the page', () => {
  it('saves what you are, About and a new photo at once; the name is fixed', async () => {
    await show('13.2 Edit the page', EditScreen);
    expect(screen.getByText('Zara Iqbal (you)')).toBeOnTheScreen();
    expect(screen.getByText('3 of 6')).toBeOnTheScreen();
    expect(screen.getByTestId('edit-name').props.editable).toBe(false);
    await fireEvent.changeText(screen.getByTestId('edit-kind'), 'Reading group');
    await tap('edit-photo-add');
    expect(screen.getByText('4 of 6')).toBeOnTheScreen();
    await tap('edit-save');
    const c = part().communities.find((x) => x.id === 'margin-notes')!;
    expect(c.kind).toBe('Reading group');
    expect(c.photos).toHaveLength(4);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('says when the link is not a WhatsApp group link', async () => {
    await show('13.2 Edit the page', EditScreen);
    await fireEvent.changeText(screen.getByTestId('edit-whatsapp'), 'https://example.com/group');
    await tap('edit-save');
    expect(screen.getByText(/This is not a WhatsApp group link/)).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('asks before closing with changes', async () => {
    await show('13.2 Edit the page', EditScreen);
    await fireEvent.changeText(screen.getByTestId('edit-about'), 'Changed');
    await tap('top-back');
    expect(screen.getByTestId('leave-sheet')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});

describe('13.3 and 13.4 announcements', () => {
  it('posts once a day, with who it reaches, and can be deleted', async () => {
    await show('13.3 Write an announcement', AnnounceScreen);
    expect(screen.getByText('97 of 300')).toBeOnTheScreen();
    expect(screen.getByTestId('announce-event')).toBeOnTheScreen();
    expect(screen.getByText(/Goes to 86 members and \d+ followers/)).toBeOnTheScreen();
    await tap('announce-post');
    // It names the café: a warning first, and nothing is posted until "Send anyway".
    const mine = () => part().announcements.filter((a) => a.authorId === 'p:zara' && !a.deletedAt);
    expect(screen.getByTestId('where-warning')).toBeOnTheScreen();
    expect(mine()).toHaveLength(1);
    await tap('where-send');
    const posted = mine();
    expect(posted).toHaveLength(2);
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/posted',
      params: { communityId: 'margin-notes', id: posted[1]!.id },
    });

    // The same day again: the button is off and says when.
    await render(<AnnounceScreen />);
    await settle();
    expect(screen.getByText(/You can post again tomorrow/)).toBeOnTheScreen();
    expect(screen.getByTestId('announce-one-a-day')).toBeOnTheScreen();
  });

  it('13.4 deletes it from the page', async () => {
    await show('13.4 Announcement posted', PostedScreen);
    expect(screen.getByText('Announcement posted')).toBeOnTheScreen();
    await tap('posted-delete');
    await tap('delete-confirm');
    expect(part().announcements.find((a) => a.id === mockParams.id)!.deletedAt).not.toBeNull();
    expect(screen.getByText('Announcement deleted')).toBeOnTheScreen();
  });
});

describe('13.5 the rule for a run', () => {
  it('a repeating event makes a run the café answers once', async () => {
    await openBoard('13.6 Your events');
    const juniper = CITY_CAFES.find((c) => c.id === JUNIPER)!;
    const t = now();
    const at = firstTimes(juniper, t);
    const { result } = postEvent(
      part(),
      {
        communityId: 'margin-notes',
        cafeId: JUNIPER,
        title: 'Weekly read',
        description: '',
        startsAt: at.start,
        endsAt: at.end,
        capacity: 12,
        audience: 'open',
        repeat: 'weekly',
        note: '',
      },
      'p:zara',
      t,
    );
    expect(result.ok && result.eventIds).toHaveLength(4);
  });
});

describe('13.6 Your events', () => {
  it('lists every event, soonest first, with where it stands', async () => {
    await show('13.6 Your events', EventsScreen);
    expect(screen.getByText('Accepted · 14 of 20 going')).toBeOnTheScreen();
    expect(screen.getByText(/^Waiting for Juniper, until /)).toBeOnTheScreen();
    expect(screen.getByText('3 people want to join')).toBeOnTheScreen();
    expect(screen.getByText('Declined by Nightjar')).toBeOnTheScreen();
    const ids = screen
      .getAllByTestId(/^organiser-event-/)
      .map((n) => String(n.props.testID).replace('organiser-event-', ''));
    // Over or cancelled ones are under all that are still to come.
    const events = part().events.filter((e) => ids.includes(e.id));
    const starts = ids.map((id) => Date.parse(events.find((e) => e.id === id)!.startsAt));
    const coming = starts.filter((at) => at > now());
    expect(coming).toEqual([...coming].sort((a, b) => a - b));
    expect(starts.slice(0, coming.length)).toEqual(coming);
    expect(ids.slice(0, 2)).toEqual(['margin-notes', 'late-reading']);
  });

  it('opens the event, who wants to join, and the form again for a declined one', async () => {
    await show('13.6 Your events', EventsScreen);
    const goes = (pathname: string, more: Record<string, string>) =>
      expect(mockRouter.push).toHaveBeenLastCalledWith({
        pathname,
        params: { communityId: 'margin-notes', ...more },
      });
    await tap('organiser-event-margin-notes');
    goes('/organiser/[communityId]/event/[eventId]', { eventId: 'margin-notes' });
    await tap('organiser-event-womens-reading');
    goes('/organiser/[communityId]/event/[eventId]', { eventId: 'womens-reading' });
    await tap('organiser-people-womens-reading');
    goes('/organiser/[communityId]/event/[eventId]/requests', { eventId: 'womens-reading' });
    await tap('organiser-again-late-reading');
    goes('/organiser/[communityId]/post', { from: 'late-reading' });
    await tap('events-post');
    goes('/organiser/[communityId]/post', {});
  });
});

describe('13.7, 13.9, 13.18 and 11.8 Manage one event and cancel it', () => {
  it('before the doors: how many are going, when scanning opens, and a door QR that only opens the community', async () => {
    await show('13.18 Manage one event', ManageScreen);
    expect(screen.getByText('14 of 20 going')).toBeOnTheScreen();
    expect(screen.queryByTestId('manage-on')).toBeNull();
    expect(screen.getByTestId('manage-perk')).toHaveTextContent(
      'Juniper gives a double punch at this event.',
    );
    expect(screen.getByTestId('manage-opens')).toHaveTextContent('Scanning opens at 8:30 pm');
    expect(screen.getByRole('button', { name: 'Scan tickets' })).toBeDisabled();
    expect(screen.queryByTestId('manage-here')).toBeNull();
    expect(screen.getByTestId('manage-cancel')).toBeOnTheScreen();
    await tap('manage-qr');
    expect(screen.getByTestId('door-qr')).toBeOnTheScreen();
    expect(screen.getByText(/It does not mark anyone as here/)).toBeOnTheScreen();
  });

  it('from 30 minutes before the start: who is here already, and it can still be cancelled', async () => {
    await show('13.18 Manage one event', ManageScreen);
    // The page does it by itself while it stays open.
    await act(async () => skipAhead(3.5 * HOUR));
    await settle();
    expect(screen.getByTestId('manage-going')).toHaveTextContent('14 of 20 going');
    expect(screen.getByTestId('manage-here')).toHaveTextContent('0 of 14 here');
    expect(screen.queryByTestId('manage-opens')).toBeNull();
    expect(screen.getByRole('button', { name: 'Scan tickets' })).toBeEnabled();
    expect(screen.getByTestId('manage-cancel')).toBeOnTheScreen();
  });

  it('while it is on: until when, how many are here, and no way to cancel it any more', async () => {
    await show('13.7 Manage one event, while it is on', ManageScreen);
    expect(screen.getByText('On now, until 11 pm')).toBeOnTheScreen();
    expect(screen.getByTestId('manage-here')).toHaveTextContent('9 of 14 here');
    expect(screen.queryByTestId('manage-going')).toBeNull();
    expect(screen.queryByTestId('manage-cancel')).toBeNull();
    await tap('manage-scan');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/organiser/[communityId]/event/[eventId]/scan',
      params: { communityId: 'margin-notes', eventId: 'margin-notes' },
    });
  });

  it('after it: how many came, until when people can be marked, and only what still makes sense', async () => {
    await show('11.8 The event is over', ManageScreen);
    expect(screen.getByTestId('manage-over')).toHaveTextContent('This event is over');
    expect(screen.getByTestId('manage-came')).toHaveTextContent('12 of 14 came');
    expect(screen.getByTestId('manage-marks')).toHaveTextContent(
      "You can mark people who weren't scanned until tomorrow, 11 pm.",
    );
    const gone = ['manage-scan', 'manage-cancel', 'manage-change', 'manage-qr', 'manage-perk'];
    for (const id of gone) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByTestId('manage-announce')).toBeOnTheScreen();
    expect(screen.getByTestId('manage-page')).toBeOnTheScreen();
    await tap('manage-mark');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/organiser/[communityId]/event/[eventId]/mark',
      params: { communityId: 'margin-notes', eventId: 'margin-notes' },
    });
  });

  it('24 hours after the end the number is final, and the button is gone', async () => {
    await show('11.8 The event is over, the number is final', ManageScreen);
    expect(screen.getByTestId('manage-came')).toHaveTextContent('12 of 14 came');
    expect(screen.queryByTestId('manage-marks')).toBeNull();
    expect(screen.queryByTestId('manage-mark')).toBeNull();
    await tap('manage-page');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/communities/event/[id]',
      params: { communityId: 'margin-notes', id: 'margin-notes' },
    });
  });

  it('left open, the page says by itself that it is over, and then that the number is final', async () => {
    await show('13.7 Manage one event, while it is on', ManageScreen);
    await act(async () => skipAhead(1.5 * HOUR));
    await settle();
    expect(screen.getByTestId('manage-came')).toHaveTextContent('9 of 14 came');
    expect(screen.getByTestId('manage-mark')).toBeOnTheScreen();
    await act(async () => skipAhead(24 * HOUR));
    await settle();
    expect(screen.getByTestId('manage-came')).toHaveTextContent('9 of 14 came');
    expect(screen.queryByTestId('manage-mark')).toBeNull();
  });

  it('sent to the café: until when it can answer, and nothing to announce', async () => {
    await show('13.18 Manage one event, sent to the café', ManageScreen);
    expect(screen.getByTestId('manage-state')).toHaveTextContent(/^Waiting for Juniper, until /);
    for (const id of ['manage-announce', 'manage-page', 'manage-qr', 'manage-again']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.getByTestId('manage-change')).toBeOnTheScreen();
    expect(screen.getByTestId('manage-cancel')).toBeOnTheScreen();
  });

  it('nobody answered: it says so by itself, and another café can be picked', async () => {
    await show('13.18 Manage one event, sent to the café', ManageScreen);
    const event = part().events.find((e) => e.id === 'book-swap')!;
    await act(async () => skipAhead(Date.parse(event.answerBy!) - now() + 60_000));
    await settle();
    expect(screen.getByTestId('manage-state')).toHaveTextContent('No answer from Juniper');
    expect(screen.queryByTestId('manage-cancel')).toBeNull();
    await tap('manage-again');
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/organiser/[communityId]/post',
      params: { communityId: 'margin-notes', from: 'book-swap' },
    });
  });

  it('declined: in red words, with another café', async () => {
    await show('13.18 Manage one event, declined', ManageScreen);
    expect(screen.getByTestId('manage-state')).toHaveTextContent('Declined by Nightjar');
    expect(screen.getByTestId('manage-again')).toBeOnTheScreen();
    expect(screen.queryByTestId('manage-change')).toBeNull();
  });

  it('cancels after asking, and everyone going gets a push', async () => {
    await show('13.9 Cancel an event', ManageScreen);
    expect(screen.getByText(/All 14 people going and Juniper get a push/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('cancel-reason'), 'Juniper lost power');
    await tap('cancel-confirm');
    expect(part().events.find((e) => e.id === 'margin-notes')!.status).toBe('cancelled');
    const pushes = world().inbox.pushes.filter((p) => p.about === 'margin-notes');
    expect(pushes.some((p) => p.body === 'Juniper lost power')).toBe(true);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]',
      params: { communityId: 'margin-notes' },
    });
  });

  it('Keep event leaves it as it is', async () => {
    await show('13.9 Cancel an event', ManageScreen);
    await tap('cancel-keep');
    expect(part().events.find((e) => e.id === 'margin-notes')!.status).toBe('confirmed');
  });
});

describe('13.8 Change an event', () => {
  it('a new time warns and goes to the café as a new request; the old time stands', async () => {
    await show('13.8 Change an event', ChangeScreen);
    expect(screen.getByTestId('change-warning')).toBeOnTheScreen();
    expect(screen.getByText(/You changed the date and the start time/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send to Juniper' })).toBeOnTheScreen();
    const before = part().events.find((e) => e.id === 'margin-notes')!.startsAt;
    await tap('change-save');
    const event = part().events.find((e) => e.id === 'margin-notes')!;
    expect(event.startsAt).toBe(before);
    expect(event.change).not.toBeNull();
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('only places changed: the button says Save and it changes at once', async () => {
    await openBoard('13.18 Manage one event');
    mockParams = { communityId: 'margin-notes', eventId: 'margin-notes' };
    await render(<ChangeScreen />);
    await settle();
    await fireEvent.changeText(screen.getByTestId('change-places'), '24');
    expect(screen.getByRole('button', { name: 'Save' })).toBeOnTheScreen();
    await tap('change-save');
    expect(part().events.find((e) => e.id === 'margin-notes')!.capacity).toBe(24);
  });

  it('never fewer places than people going', async () => {
    await openBoard('13.18 Manage one event');
    mockParams = { communityId: 'margin-notes', eventId: 'margin-notes' };
    await render(<ChangeScreen />);
    await settle();
    await fireEvent.changeText(screen.getByTestId('change-places'), '10');
    await tap('change-save');
    expect(screen.getByText('Never fewer than the 14 people already going.')).toBeOnTheScreen();
  });

  it('in the last 3 hours time and café are locked', async () => {
    await show('13.8 Change an event, less than 3 hours to go', ChangeScreen);
    expect(screen.getByTestId('change-locked')).toBeOnTheScreen();
    expect(screen.getByTestId('pick-start').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('change-cafe').props.accessibilityState.disabled).toBe(true);
    // The rest still changes at once.
    await tap('change-walk-ins');
    await tap('walk-ins-no');
    await tap('walk-ins-done');
    await tap('change-save');
    expect(part().events.find((e) => e.id === 'margin-notes')!.walkIns).toBe(false);
  });

  it('another café with a card is asked; one without a card is not', async () => {
    await openBoard('13.18 Manage one event');
    mockParams = { communityId: 'margin-notes', eventId: 'margin-notes' };
    await render(<ChangeScreen />);
    await settle();
    await tap('change-cafe');
    await tap('cafe-lantern');
    expect(screen.getByRole('button', { name: 'Send to Lantern' })).toBeOnTheScreen();
    expect(screen.getByTestId('change-warning')).toHaveTextContent(
      /^You changed the café\. Lantern gets a new request and has 48 hours to accept\. The old time and café stand until it does\.$/,
    );
    await tap('change-cafe');
    await tap('cafe-fernhouse');
    expect(screen.getByRole('button', { name: 'Save' })).toBeOnTheScreen();
    expect(screen.getByTestId('change-warning')).toHaveTextContent(
      /^You changed the café\. It changes as soon as you save, and everyone going gets a push\.$/,
    );
    // Back at its own café nothing has changed.
    await tap('change-cafe');
    await tap('cafe-juniper');
    expect(screen.queryByTestId('change-warning')).toBeNull();
  });

  it('one that waits for a café goes on as soon as it is at one without a card', () => {
    const waits = { accepted: false, cafeChanged: true, going: 0, pushes: true };
    expect(changeText('the café', { name: 'Fernhouse', asked: false }, waits)).toEqual({
      bold: 'You changed the café.',
      rest: ' It is on as soon as you save, and people can join.',
    });
    // Nothing stands yet, so nothing is said to stand.
    expect(changeText('the café', { name: 'Grove', asked: true }, waits).rest).toBe(
      ' Grove gets a new request and has 48 hours to accept.',
    );
  });

  it('asks before what was changed is lost', async () => {
    await show('13.8 Change an event', ChangeScreen);
    await tap('top-back');
    expect(screen.getByTestId('leave-sheet')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});

it('what a host sends to people never names the café or the time', () => {
  const words = shareText(
    {
      title: 'October read',
      startsAt: '2026-10-27T16:00:00.000Z',
      endsAt: '2026-10-27T18:00:00.000Z',
    },
    { name: 'Margin Notes' },
    'Lahore',
    'https://thecommotion.app/i/ABC',
  );
  expect(words).toMatch(/^.+, Margin Notes\. .+, Lahore\. On Commotion\. https:\S+$/);
  expect(words).not.toMatch(/\d ?pm/);
});

describe('13.10 to 13.12 Approve people', () => {
  it('Approve makes them going, with a push; Decline too', async () => {
    await show('13.10 Approve people', RequestsScreen);
    expect(screen.getByText('Came to 3 of your events')).toBeOnTheScreen();
    expect(screen.getByText('First time at one of your events')).toBeOnTheScreen();
    expect(screen.queryByText(/\+92/)).toBeNull();
    await tap('approve-p:fatima');
    await tap('decline-p:zainab');
    const rsvp = (u: string) =>
      part().rsvps.find((r) => r.eventId === 'womens-reading' && r.userId === u)!.status;
    expect(rsvp('p:fatima')).toBe('going');
    expect(rsvp('p:zainab')).toBe('declined');
    expect(
      world().inbox.pushes.filter((p) => ['p:fatima', 'p:zainab'].includes(p.userId)),
    ).toHaveLength(2);
  });

  it('full: Waitlist in place of Approve, in the order approved', async () => {
    await show('13.11 Approve people: event full', RequestsScreen);
    expect(screen.getByTestId('approve-full')).toBeOnTheScreen();
    expect(screen.getByText('20 of 20 going')).toBeOnTheScreen();
    await tap('waitlist-hira');
    expect(
      part().rsvps.find((r) => r.eventId === 'womens-reading' && r.userId === 'hira')!.status,
    ).toBe('waitlist');
  });

  it('nobody waiting: how many are going and Share the event', async () => {
    await show('13.12 Approve people: nobody waiting', RequestsScreen);
    expect(screen.getByText('17 of 20 going')).toBeOnTheScreen();
    expect(screen.getByTestId('approve-none')).toBeOnTheScreen();
    expect(screen.getByTestId('approve-share')).toBeOnTheScreen();
  });
});
