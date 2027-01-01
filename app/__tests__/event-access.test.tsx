// Who sees what of an event, women-only events and walk-ins (docs/contracts/events-access.md): the
// boards A1 to A15 through their real screens, and what the phone may keep.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import CafePageScreen from '../src/app/(tabs)/explore/cafe/[id]';
import EventScreen from '../src/app/communities/event/[id]';
import ChangeEventScreen from '../src/app/organiser/[communityId]/event/[eventId]/change';
import { whereText } from '../src/components/organiser/WhereWarning';
import { withoutPlaces } from '../src/data/copies';
import { simCommunities } from '../src/data/sim/communitySource';
import { setTimeOfDay } from '../src/data/sim/actions';
import { hostScansTicket, simDoor } from '../src/data/sim/doorSource';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { setMyVerification } from '../src/data/sim/verificationSource';
import { getAppEnv } from '../src/lib/appEnv';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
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
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
async function show(label: string, Screen: () => React.ReactElement | null) {
  mockParams = (await openBoard(label)).params ?? {};
  await render(<Screen />);
  await settle();
}

const TONIGHT = 'margin-notes';
/** The hosts' own page of it. */
const MANAGE = `/organiser/margin-notes/event/${TONIGHT}`;
const NOT_AVAILABLE = "This event isn't available to you.";
const pushes = () => currentWorld()!.inbox.pushes;

describe('an event for somebody who is not verified', () => {
  it('has the community and the day, never the time or the café', async () => {
    await show('A1 Event link, not verified', EventScreen);
    expect(screen.getByTestId('event-locked')).toBeOnTheScreen();
    expect(screen.queryByText(/Juniper| pm/)).toBeNull();
    await fireEvent.press(screen.getByTestId('locked-verify'));
    await settle();
    expect(mockRouter.push).toHaveBeenCalledWith('/verify');
    // Verified meanwhile: the whole event is there on the way back.
    await act(() => setMyVerification({ state: 'approved', verified: true, saysWoman: true }));
    await settle();
    expect(screen.queryByTestId('event-locked')).toBeNull();
    expect(screen.getByText(/9 to 11 pm/)).toBeOnTheScreen();
  });

  it('says that our team is checking, in place of the button', async () => {
    await show('A2 Event link, waiting for our team', EventScreen);
    expect(screen.getByTestId('locked-waiting')).toBeOnTheScreen();
    expect(screen.queryByTestId('locked-verify')).toBeNull();
  });

  it('keeps a place that was there, and can give it up', async () => {
    await show('A3 Event page, not verified and holding a place', EventScreen);
    expect(screen.getByText('You have a place')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('locked-cancel'));
    await settle();
    expect(screen.queryByText('You have a place')).toBeNull();
  });

  it('asks somebody who is signed out to sign in', async () => {
    await show('A4 Event link, signed out', EventScreen);
    expect(screen.getByTestId('locked-sign-in')).toBeOnTheScreen();
  });

  it('can be reported by them, from what they see', async () => {
    await openBoard('A1 Event link, not verified');
    expect(await simCommunities.reportTarget('event', TONIGHT)).toMatchObject({ id: TONIGHT });
    const event = { kind: 'event', id: TONIGHT } as const;
    expect(await simCommunities.report(event, 'Selling or spam', '')).toEqual({ ok: true });
  });

  it('gives them no place, and says why', async () => {
    await openBoard('A1 Event link, not verified');
    expect(await simCommunities.rsvp(TONIGHT)).toEqual({ ok: false, reason: 'verify' });
    expect(await simCommunities.walkIn(TONIGHT)).toEqual({ ok: false, reason: 'verify' });
  });
});

describe('a women-only event', () => {
  it('says so to a woman, and is not there for anybody else', async () => {
    await show('A8 Women-only event, a verified woman', EventScreen);
    expect(screen.getByText(/women only/)).toBeOnTheScreen();
    await screen.unmount();
    await show('A9 Women-only event, anybody else', EventScreen);
    expect(screen.getByText(NOT_AVAILABLE)).toBeOnTheScreen();
    expect(await simCommunities.rsvp('womens-reading')).toEqual({ ok: false, reason: 'not_found' });
    // Nor can they report it, with the same answer as for one that never was.
    for (const event of ['womens-reading', 'there-is-no-such-event']) {
      expect(await simCommunities.reportTarget('event', event)).toBeNull();
      expect(
        await simCommunities.report({ kind: 'event', id: event }, 'Selling or spam', ''),
      ).toEqual({ ok: false, reason: 'not_found' });
    }
    await screen.unmount();
    mockParams = { id: 'there-is-no-such-event' };
    await render(<EventScreen />);
    await settle();
    expect(screen.getByText(NOT_AVAILABLE)).toBeOnTheScreen();
  });
});

describe('walking in', () => {
  it('from the café’s page, and the organisers hear who it is', async () => {
    await show('A10 Café page, walk in', CafePageScreen);
    await fireEvent.press(screen.getByTestId(`walk-in-button-${TONIGHT}`));
    await settle();
    // A place and a ticket at once: it opens, and the card has it from now on.
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/ticket/[id]',
      params: { id: TONIGHT },
    });
    expect(screen.getByRole('button', { name: 'Open my ticket' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Walk in' })).toBeNull();
    const told = pushes().filter((p) => p.title === 'Ayesha is walking in');
    expect(told.map((p) => p.link)).toEqual([MANAGE, MANAGE]);
    // Once the host has scanned it there is nothing left to open.
    const card = within(screen.getByTestId(`walk-in-${TONIGHT}`));
    expect(card.getByText('You have a place.')).toBeOnTheScreen();
    await act(async () => void (await simDoor.openTicket(TONIGHT)));
    await act(() => hostScansTicket(TONIGHT));
    await settle();
    expect(card.getByText("You're in")).toBeOnTheScreen();
    expect(card.queryByText('You have a place.')).toBeNull();
    expect(card.queryByRole('button')).toBeNull();
  });

  it('is on the event’s own card from half an hour before, while there is room', async () => {
    const EARLY = '8.14 Café page, walk in, half an hour before';
    await show(EARLY, CafePageScreen);
    const card = within(screen.getByTestId(`walk-in-${TONIGHT}`));
    expect(card.getByRole('button', { name: 'Walk in' })).toBeOnTheScreen();
    await screen.unmount();
    // Ten minutes earlier it is not there yet.
    mockParams = (await openBoard(EARLY)).params ?? {};
    await setTimeOfDay(20 * 60 + 25);
    await render(<CafePageScreen />);
    await settle();
    expect(screen.queryByTestId(`walk-in-${TONIGHT}`)).toBeNull();
    await screen.unmount();
    // Nor with every place taken.
    mockParams = (await openBoard(EARLY)).params ?? {};
    updateWorld(({ communities }) => ({
      communities: {
        ...communities,
        events: communities.events.map((e) =>
          e.id === TONIGHT ? { ...e, others: { ...e.others, going: e.capacity } } : e,
        ),
      },
    }));
    await render(<CafePageScreen />);
    await settle();
    expect(screen.queryByTestId(`walk-in-${TONIGHT}`)).toBeNull();
    await screen.unmount();
    // Nor for somebody not verified.
    mockParams = (await openBoard(EARLY)).params ?? {};
    await setMyVerification({});
    await render(<CafePageScreen />);
    await settle();
    expect(screen.queryByText(/Walk in|Margin Notes/)).toBeNull();
  });

  it('can be given back', async () => {
    await show('A12 Event page, walked in', EventScreen);
    await fireEvent.press(screen.getByRole('button', { name: /^Cancel my place/ }));
    await settle();
    expect(screen.getByRole('button', { name: 'Walk in' })).toBeOnTheScreen();
  });
});

describe('an organiser', () => {
  it('who is not verified verifies before changing the details', async () => {
    await show('A15 Change an event, organiser not verified', ChangeEventScreen);
    expect(screen.getByTestId('verify-first')).toBeOnTheScreen();
    expect(screen.queryByText(/Juniper/)).toBeNull();
  });

  it('is told when the words name the café, and by which of them', async () => {
    await openBoard('13.18 Manage one event');
    const about = { cafeId: 'juniper' };
    const warned = (text: string) => simCommunities.textWarnings(TONIGHT, text, about);
    expect(await warned("Upstairs at Juniper's")).toEqual(['cafe']);
    expect(await warned('Bring a book')).toEqual([]);
    expect(whereText(['title', 'description'], 'Margin Notes')).toHaveLength(2);
    expect(whereText([], 'Margin Notes')).toEqual([]);
  });
});

test('a copy on the phone has no time, café or women-only event', async () => {
  await openBoard('12.1 Communities tab');
  const page = (await simCommunities.community(TONIGHT))!;
  // What the community says of itself is its organisers' own words, for everybody to read.
  const events = { ...page, community: { ...page.community, about: '' } };
  expect(JSON.stringify(events)).toMatch(/Juniper/);
  expect(JSON.stringify(events)).toMatch(/Women's reading/);
  const kept = JSON.stringify(withoutPlaces(events));
  expect(kept).not.toMatch(/Juniper|Women's reading/);
  expect(kept).toMatch(/Margin Notes/);
});
