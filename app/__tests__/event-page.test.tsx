// An event's page (12.6, 12.7, 12.12 to 12.14, 12.25, 12.26): every board that opens it, through the
// screen itself. One burgundy button at most, always at the bottom, and it all fits a small phone.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { View } from 'react-native';

import CafePageScreen from '../src/app/(tabs)/explore/cafe/[id]';
import HomeScreen from '../src/app/(tabs)/home';
import EventScreen from '../src/app/communities/event/[id]';
import { noticeHref } from '../src/components/account/notices';
import { communitiesData } from '../src/data';
import { AYESHA, MARGIN_NOTES_EVENT, NIGHT_SKETCH_EVENT } from '../src/data/invented';
import { playSignedOut } from '../src/data/sim/actions';
import { BOARD_SECTIONS } from '../src/data/sim/boards';
import { setConnection } from '../src/data/sim/connection';
import { targetOf } from '../src/data/sim/read/notifications';
import { cancelEvent, TEAM } from '../src/data/sim/rules/communities';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import type { SimCommunityEvent } from '../src/data/sim/types';
import { colors } from '../src/theme';
import { find, layOut, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
const mockPhone = { width: 360, height: 780, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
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

const ME = AYESHA.id;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 60)));
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
};
const page = () =>
  render(
    <View testID="page">
      <EventScreen />
    </View>,
  );
async function show(label: string, before?: () => unknown) {
  mockParams = (await openBoard(label)).params ?? {};
  await before?.();
  await page();
  await settle();
}
const part = () => currentWorld()!.communities;
const mine = (eventId = MARGIN_NOTES_EVENT) =>
  part().rsvps.find((r) => r.eventId === eventId && r.userId === ME)?.status;
const change = (id: string, edit: Partial<SimCommunityEvent>) =>
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      events: communities.events.map((e) => (e.id === id ? { ...e, ...edit } : e)),
    },
  }));

/** The boxes painted burgundy. */
function burgundy(json: Json): Json[] {
  const style = [json.props.style].flat(Infinity) as ({ backgroundColor?: string } | null)[];
  const own = style.some((s) => s?.backgroundColor === colors.action) ? [json] : [];
  return [
    ...own,
    ...(json.children ?? []).flatMap((c) => (typeof c === 'string' ? [] : burgundy(c))),
  ];
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPhone.fontScale = 1;
});

/** Every board that opens this page, but its outlines. */
const LABELS = BOARD_SECTIONS.flatMap(({ boards }) => boards)
  .map(({ label }) => label)
  .filter((label) =>
    /^(12\.(6|7|12|13|14|25|26) |11\.3 Event page|A\d+ (Event|Women)|P\d+ Event page)/.test(label),
  );

describe('every board', () => {
  it('is in the list', () => expect(LABELS.length).toBeGreaterThan(35));

  it.each(LABELS)('%s', async (label) => {
    await show(label);
    const json = find(screen.toJSON() as unknown as Json, 'page')!;
    expect(burgundy(json).length).toBeLessThanOrEqual(1);
    // The one button is in the bar, never in what scrolls. With nothing to show there is no bar.
    const scrolls = find(json, 'event-page') ?? find(json, 'event-locked');
    if (scrolls && screen.queryByTestId('event-bar')) expect(burgundy(scrolls)).toHaveLength(0);
    // The door is the host's: nothing of a barista or the counter, and no XP anywhere.
    expect(screen.queryByText(/barista|at the counter|\bXP\b/i)).toBeNull();
    expect(screen.queryByText(/[!—]/)).toBeNull();
    for (const scale of [1, 2]) {
      mockPhone.fontScale = scale;
      await screen.rerender(
        <View testID="page">
          <EventScreen />
        </View>,
      );
      const wide = layOut(find(screen.toJSON() as unknown as Json, 'page')!, mockPhone)
        .filter(({ node }) => node.type === 'Text')
        .filter((box) => box.x < -0.5 || box.x + box.width > 360.5)
        .map((box) => ({
          scale,
          words: JSON.stringify(box.node.children),
          x: box.x,
          w: box.width,
        }));
      expect(wide).toEqual([]);
    }
  });
});

describe('whoever runs it', () => {
  it('has no place and no Going: Manage this event leads to the hosts’ page', async () => {
    await show('12.6 Event page: you run it');
    expect(screen.queryByTestId('event-button')).toBeNull();
    expect(screen.queryByTestId('show-my-name')).toBeNull();
    // Not in the number and not among the names.
    expect(screen.getByText(/^14 of 20 going/)).toBeOnTheScreen();
    expect(within(screen.getByTestId('who-is-going')).queryByText(/Zara|Omar/)).toBeNull();
    await fireEvent.press(screen.getByTestId('event-manage'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/event/[eventId]',
      params: { communityId: 'margin-notes', eventId: MARGIN_NOTES_EVENT },
    });
  });
});

describe('a café without a card', () => {
  it('has the same page and the same Going', async () => {
    await show('12.6 Event page at a café without a card');
    expect(screen.getByText(/^Fernhouse, /)).toBeOnTheScreen();
    expect(screen.queryByText(/card|partner/i)).toBeNull();
    expect(screen.getByText('6 of 15 going · open to all')).toBeOnTheScreen();
    await press('Going');
    expect(mine(NIGHT_SKETCH_EVENT)).toBe('going');
    await press(/^Cancel my place/);
    expect(mine(NIGHT_SKETCH_EVENT)).toBe('cancelled');
  });
});

describe('a café without a card, elsewhere in the app', () => {
  it('its page has Walk in while the event is on, as at any café', async () => {
    mockParams = (await openBoard('8.14 Café page without a card, walk in')).params ?? {};
    await render(<CafePageScreen />);
    await settle();
    await fireEvent.press(screen.getByTestId(`walk-in-button-${NIGHT_SKETCH_EVENT}`));
    await settle();
    expect(mine(NIGHT_SKETCH_EVENT)).toBe('going');
    // A place and a ticket at once.
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/ticket/[id]',
      params: { id: NIGHT_SKETCH_EVENT },
    });
    expect(screen.getByRole('button', { name: /^Open my ticket/ })).toBeOnTheScreen();
  });

  it('Home has it first, as any other tonight', async () => {
    mockParams =
      (await openBoard('7.36 Home, your event is at a café without a card')).params ?? {};
    await render(<HomeScreen />);
    await settle();
    await fireEvent.press(screen.getByTestId('home-first-event'));
    expect(JSON.stringify([mockRouter.push.mock.calls, mockRouter.navigate.mock.calls])).toContain(
      NIGHT_SKETCH_EVENT,
    );
  });
});

describe('somebody not verified', () => {
  /** Everything to read or to hear. */
  const words = () =>
    JSON.stringify(screen.toJSON(), (key, value: unknown) =>
      key === 'style' || key === 'props'
        ? (value as { accessibilityLabel?: string }).accessibilityLabel
        : value,
    );

  it('reads the title, the community, the day and the area, and nothing more', async () => {
    await show('12.26 Event page: not verified');
    expect(screen.getByRole('header', { name: /read, open discussion$/ })).toBeOnTheScreen();
    expect(screen.getByText('A café in Gulberg III')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Once, with a picture and a short video. Then you see where and when, and can join.',
      ),
    ).toBeOnTheScreen();
    expect(words()).not.toMatch(/Juniper|\d (am|pm)|going|places|Tonight/);
    await press('Verify to see where');
    expect(mockRouter.push).toHaveBeenCalledWith('/verify');
  });

  it('reads the same late in the evening, while it is on and after', async () => {
    await show('12.26 Event page: not verified, with a place');
    const before = words();
    await screen.unmount();
    await show('12.26 Event page: not verified, late the same evening');
    expect(words()).toBe(before);
  });

  it('a title that names the café says only whose event it is', async () => {
    await show('12.26 Event page: a title that names the café');
    expect(screen.getByRole('header', { name: 'An event by Night Sketch' })).toBeOnTheScreen();
    expect(words()).not.toMatch(/Fernhouse/);
  });

  it('back from verifying, the whole event is there', async () => {
    await show('A1 Event link, not verified');
    const { setMyVerification } = jest.requireActual('../src/data/sim/verificationSource');
    await act(async () =>
      setMyVerification({ state: 'approved', verified: true, saysWoman: true }),
    );
    await settle();
    expect(screen.queryByTestId('event-locked')).toBeNull();
    expect(screen.getByTestId('event-button')).toBeOnTheScreen();
  });

  it('signed out: signs in and comes back to this event', async () => {
    await show('12.6 Event page', playSignedOut);
    await press('Sign in to see where');
    expect(JSON.stringify(mockRouter.push.mock.calls)).toContain(
      encodeURIComponent(`/communities/event/${MARGIN_NOTES_EVENT}`),
    );
  });
});

describe('called off', () => {
  it('by our team: says so, and nothing of why', async () => {
    await show('12.7 Event button: cancelled by our team');
    expect(screen.getByText('Cancelled by Commotion')).toBeOnTheScreen();
    expect(screen.queryByText(/asked us to stop/)).toBeNull();
    expect(screen.queryByTestId('event-button')).toBeNull();
  });

  it('tells whoever had a place, and the notice opens this page', async () => {
    await show('12.25 Event page: you are going');
    updateWorld((world) => {
      const now = Date.now() + world.clock.offsetMs;
      const { part: communities, inbox } = cancelEvent(
        world.communities,
        world.inbox,
        MARGIN_NOTES_EVENT,
        TEAM,
        'It breaks our rules.',
        'one',
        now,
      );
      return { communities, inbox: inbox! };
    });
    await settle();
    expect(screen.getByText('Cancelled by Commotion')).toBeOnTheScreen();
    const push = currentWorld()!.inbox.pushes.find(
      (p) => p.userId === ME && / is cancelled$/.test(p.title),
    )!;
    expect(push.body).not.toMatch(/breaks our rules/);
    expect(noticeHref(targetOf(push.link)!)).toBe(`/communities/event/${MARGIN_NOTES_EVENT}`);
  });

  it('while the page is open: Going says it is cancelled, and no second line does', async () => {
    await show('12.6 Event page: Going, and the question about the name');
    change(MARGIN_NOTES_EVENT, {
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      cancelledBy: 'zara',
    });
    await settle();
    expect(screen.getByText('This event is cancelled')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-button')).toBeNull();
    expect(screen.queryByTestId('who-is-going')).toBeNull();
  });
});

describe('the last place', () => {
  it('goes to somebody else first: on the waitlist at once, and why', async () => {
    await show('12.6 Event page: Going, and the question about the name');
    const source = communitiesData();
    const going = source.rsvp;
    const rsvp = jest.spyOn(source, 'rsvp').mockImplementationOnce(async (id) => {
      const event = part().events.find((e) => e.id === id)!;
      change(id, { others: { ...event.others, going: event.capacity } });
      return going(id);
    });
    await press('Going');
    rsvp.mockRestore();
    expect(mine()).toBe('waitlist');
    expect(screen.getByText("You're 1st on the waitlist")).toBeOnTheScreen();
    expect(screen.getByText(/went to somebody else just before you/)).toBeOnTheScreen();
    expect(screen.queryByTestId('name-ask')).toBeNull();
  });
});

describe('no internet', () => {
  it('at Going: says so, keeps the page, and the same tap works later', async () => {
    await show('12.6 Event page: Going, and the question about the name');
    await act(() => setConnection('offline'));
    await press('Going');
    expect(within(screen.getByTestId('event-bar')).getByRole('alert')).toBeOnTheScreen();
    expect(mine()).toBeUndefined();
    await act(() => setConnection('online'));
    await settle();
    await press('Going');
    expect(mine()).toBe('going');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the ticket', () => {
  const TICKET = { pathname: '/communities/ticket/[id]', params: { id: MARGIN_NOTES_EVENT } };
  const perk = () => screen.queryByTestId('event-perk');

  it('is promised before you join, and there once you are going', async () => {
    await show('12.6 Event page: Going, and the question about the name');
    expect(screen.getByText(/^You get a ticket for the.door\.$/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open my ticket' })).toBeNull();
    await press('Going');
    expect(screen.getByText(/The hosts see the name on your.ticket\./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('name-show'));
    await settle();
    await press('Open my ticket');
    expect(mockRouter.push).toHaveBeenCalledWith(TICKET);
  });

  it('is there with what the café gives for the scan', async () => {
    await show('12.25 Event page: you are going');
    await press('Open my ticket');
    expect(mockRouter.push).toHaveBeenCalledWith(TICKET);
    expect(perk()).toHaveTextContent(
      /^Double punch at Juniper\. Once the host has scanned your ticket, your first 3 drinks get 2 punches.each\.$/,
    );
  });

  it('says nothing of punches at a café without a card, or without a double punch', async () => {
    await show('12.6 Event page at a café without a card', () =>
      change(NIGHT_SKETCH_EVENT, { perk: 'double_punch' }),
    );
    expect(perk()).toBeNull();
    await screen.unmount();
    await show('12.25 Event page: you are going', () =>
      change(MARGIN_NOTES_EVENT, { perk: 'none' }),
    );
    expect(perk()).toBeNull();
  });

  it('walking in gives a place and opens the ticket', async () => {
    await show('12.12 Event page: on now, walk in');
    expect(screen.getByText(/^Walk-ins welcome\. \d+ places.left\.$/)).toBeOnTheScreen();
    await press('Walk in');
    expect(mine()).toBe('going');
    expect(mockRouter.push).toHaveBeenCalledWith(TICKET);
  });

  it("once scanned: You're in, with nothing left to tap", async () => {
    await show('11.3 Event page: you are in');
    const bar = within(screen.getByTestId('event-bar'));
    expect(bar.getByText("You're in")).toBeOnTheScreen();
    expect(bar.getByText(/^On now, until 11.pm$/)).toBeOnTheScreen();
    expect(bar.queryByRole('button')).toBeNull();
    // Nobody can give the place back any more.
    expect(screen.queryByText('Cancel my place')).toBeNull();
    // How many are here is the hosts' to know until it is over.
    expect(screen.queryByText(/came/)).toBeNull();
  });
});

describe('over', () => {
  it('says that you were there, and how many came', async () => {
    await show('12.13 Event page: over');
    expect(screen.getByText('You were there')).toBeOnTheScreen();
    expect(screen.getByText('15 people came')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-perk')).toBeNull();
    expect(screen.queryByText(/ticket/i)).toBeNull();
  });

  it('says what to do for somebody the host missed', async () => {
    await show('12.13 Event page: over, not scanned');
    expect(screen.getByText("We didn't see you there")).toBeOnTheScreen();
    expect(screen.getByText(/^If you came, ask the host to mark.you\.$/)).toBeOnTheScreen();
  });
});
