// The community and event screens (boards 12.1 to 12.14), each opened from its board in the
// simulated world and driven through its route: what shows, and what a tap writes.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import CommunitiesScreen from '../src/app/(tabs)/communities';
import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import CommunitySettingsScreen from '../src/app/communities/[id]/settings';
import EventScreen from '../src/app/communities/event/[id]';
import ReportCommunityScreen from '../src/app/communities/report';
import { offersGoing } from '../src/components/communities/CommunityPageView';
import { signInHref } from '../src/components/SignInGate';
import { playSignedOut } from '../src/data/sim/actions';
import { communitiesData } from '../src/data';
import { simCommunities } from '../src/data/sim/communitySource';
import { getAppEnv } from '../src/lib/appEnv';
import { ENOUGH_FOR_TODAY } from '../src/lib/dayLimit';
import { MARGIN_NOTES_EVENT } from '../src/data/invented';
import { currentWorld, updateWorld } from '../src/data/sim/store';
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
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/communities',
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.mocked(getAppEnv).mockReturnValue('dev');
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

/** Opens a board and renders its screen with the board's params. */
async function show(label: string, Screen: () => React.ReactElement | null) {
  const route = await openBoard(label);
  mockParams = route.params ?? {};
  await render(<Screen />);
  await act(async () => {});
}

/** Lets a write land and the screen read again. */
const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const world = () => currentWorld()!.communities;
const ME = 'ayesha';

describe('12.1 and 12.2 the Communities tab', () => {
  it('shows tonight on the street, later this week, yours and the rest', async () => {
    await show('12.1 Communities tab', CommunitiesScreen);
    expect(screen.getByRole('header', { name: 'Communities' })).toBeOnTheScreen();
    expect(screen.getByText('Tonight at Juniper')).toBeOnTheScreen();
    expect(screen.getByText('Later this week')).toBeOnTheScreen();
    expect(screen.getByText('Your communities')).toBeOnTheScreen();
    expect(screen.getByText('Others to discover')).toBeOnTheScreen();
  });

  it('says what to do with nothing joined', async () => {
    await show('12.2 Communities tab: nothing joined', CommunitiesScreen);
    expect(screen.getByText("You haven't joined a community yet")).toBeOnTheScreen();
    expect(screen.getByText('Communities to join')).toBeOnTheScreen();
  });

  // Nothing that says where or when: only the day and the area (D125).
  for (const label of [
    '12.22 Communities tab: not verified',
    '12.22 Communities tab: not verified, nothing joined',
    '12.22 Communities tab: our team is checking',
    '12.22 Communities tab: signed out',
  ]) {
    it(`${label}: today and the area, no time, no café, no number`, async () => {
      await show(label, CommunitiesScreen);
      expect(screen.getByTestId('top-when')).toHaveTextContent(/^Today in Gulberg/);
      expect(screen.getByTestId('top-line')).toHaveTextContent('Margin Notes');
      expect(screen.queryByText(/Tonight|Juniper|\d.(am|pm)\b| going\b|on the map/)).toBeNull();
      expect(screen.queryAllByRole('button', { name: /Juniper|\d.(am|pm)\b|women only/ })).toEqual(
        [],
      );
    });
  }

  it('12.22: the one way in, until our team has the video', async () => {
    await show('12.22 Communities tab: not verified', CommunitiesScreen);
    await press('Verify to see where');
    expect(mockRouter.push).toHaveBeenCalledWith('/verify');
    await show('12.22 Communities tab: our team is checking', CommunitiesScreen);
    expect(screen.queryByTestId('top-verify')).toBeNull();
    expect(screen.getByTestId('top-checking')).toBeOnTheScreen();
  });

  it('12.23: the next one with its day when nothing is on tonight', async () => {
    await show('12.23 Communities tab: nothing on tonight', CommunitiesScreen);
    expect(screen.queryByText(/^(Tonight|Today)/)).toBeNull();
    expect(screen.getByTestId('top-when')).toHaveTextContent(/ at /);
  });

  it('12.23: no street and no week with no event planned', async () => {
    await show('12.23 Communities tab: no event planned', CommunitiesScreen);
    expect(screen.queryByTestId('event-street')).toBeNull();
    expect(screen.queryByTestId('later-this-week')).toBeNull();
    expect(screen.getByTestId('your-communities')).toBeOnTheScreen();
  });
});

describe('12.3 to 12.5 and 12.8 the community page', () => {
  it('not joined: Join counts you, Follow only hears about events', async () => {
    await show('12.3 Community page', CommunityScreen);
    expect(screen.getByRole('header', { name: 'Margin Notes' })).toBeOnTheScreen();
    expect(
      screen.getByText('Join to count as a member. Follow to hear about events only.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Hosted by Zara Iqbal and Omar Siddiqui/)).toBeOnTheScreen();
    expect(screen.getByText('14 of 20 going')).toBeOnTheScreen();
    // Nothing about a double punch until the counter gives it (piece 5b).
    expect(screen.queryByText('Double punch')).toBeNull();
    await fireEvent.press(screen.getByTestId('join'));
    await settle();
    expect(
      world().memberships.find((m) => m.userId === ME && m.communityId === 'margin-notes')?.kind,
    ).toBe('member');
    expect(screen.getByTestId('joined')).toBeOnTheScreen();
  });

  it('not verified: an announcement that says where or when is not read out (A6)', async () => {
    await show('A6 Community page, not verified', CommunityScreen);
    expect(
      screen.getByText('It says where or when an event is. Verify to read it.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/on the shelf by the window/)).toBeNull();
  });

  it('joined: Joined and the alerts line open the settings', async () => {
    await show('12.4 Community page: joined', CommunityScreen);
    expect(screen.getByText('Event alerts on')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('alerts-change'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/[id]/settings',
      params: { id: 'margin-notes' },
    });
  });

  it('from an invite: the welcome line, and Going on the next event', async () => {
    await show('12.5 Community page: from an invite', CommunityScreen);
    expect(screen.getByTestId('community-welcome')).toBeOnTheScreen();
    expect(screen.getByTestId('welcome-going')).toBeOnTheScreen();
  });

  describe('the next event offers Going only to a member who can simply go', () => {
    /** Changes Margin Notes' next event in the world, then shows the board again. */
    async function withEvent(label: string, change: { capacity?: number; approval?: boolean }) {
      const route = await openBoard(label);
      updateWorld((w) => ({
        communities: {
          ...w.communities,
          events: w.communities.events.map((e) =>
            e.id === MARGIN_NOTES_EVENT ? { ...e, ...change } : e,
          ),
        },
      }));
      mockParams = route.params ?? {};
      await render(<CommunityScreen />);
      await act(async () => {});
    }

    for (const label of ['12.4 Community page: joined', '12.5 Community page: from an invite']) {
      it(`${label}: a member who has not answered sees Going, which opens the event`, async () => {
        await show(label, CommunityScreen);
        await fireEvent.press(screen.getByTestId('welcome-going'));
        expect(mockRouter.push).toHaveBeenCalledWith(
          expect.objectContaining({ params: { id: MARGIN_NOTES_EVENT } }),
        );
      });

      it(`${label}: a full event shows See the event`, async () => {
        await withEvent(label, { capacity: 14 });
        expect(screen.queryByTestId('welcome-going')).toBeNull();
        expect(screen.getByTestId('see-event')).toBeOnTheScreen();
      });

      it(`${label}: an approval event shows See the event`, async () => {
        await withEvent(label, { approval: true });
        expect(screen.queryByTestId('welcome-going')).toBeNull();
        expect(screen.getByTestId('see-event')).toBeOnTheScreen();
      });
    }

    it('13.1: whoever runs it takes no place, so they see See the event', async () => {
      const route = await openBoard('13.1 Community page: organiser view');
      updateWorld((w) => ({
        communities: {
          ...w.communities,
          rsvps: w.communities.rsvps.filter(
            (r) => !(r.eventId === MARGIN_NOTES_EVENT && r.userId === 'p:zara'),
          ),
        },
      }));
      mockParams = route.params ?? {};
      await render(<CommunityScreen />);
      await act(async () => {});
      expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Post an event' })).toBeOnTheScreen();
      expect(screen.queryByTestId('welcome-going')).toBeNull();
      expect(screen.getByTestId('see-event')).toBeOnTheScreen();
    });

    it('already going, a past event, a cancelled event and a full event show See the event', () => {
      const base = {
        mine: { status: 'none' },
        audience: 'open',
        approval: false,
        phase: 'upcoming',
        placesLeft: 3,
      } as never as Parameters<typeof offersGoing>[0];
      expect(offersGoing(base, true)).toBe(true);
      expect(offersGoing({ ...base, mine: { status: 'going' } } as never, true)).toBe(false);
      expect(offersGoing({ ...base, phase: 'over' }, true)).toBe(false);
      expect(offersGoing({ ...base, phase: 'cancelled' }, true)).toBe(false);
      expect(offersGoing({ ...base, placesLeft: 0 }, true)).toBe(false);
      expect(offersGoing(base, false)).toBe(false);
    });

    it('a follower and someone not joined see See the event', async () => {
      await show('12.8 Community page: following', CommunityScreen);
      expect(screen.getByTestId('see-event')).toBeOnTheScreen();
      await show('12.3 Community page', CommunityScreen);
      expect(screen.getByTestId('see-event')).toBeOnTheScreen();
    });
  });

  it('following: Join stays, Following opens the settings', async () => {
    await show('12.8 Community page: following', CommunityScreen);
    expect(screen.getByTestId('join')).toBeOnTheScreen();
    expect(screen.getByTestId('following')).toBeOnTheScreen();
  });

  it('past events say how many came, never who', async () => {
    await show('12.4 Community page: joined', CommunityScreen);
    const past = within(screen.getByTestId('past-events'));
    expect(past.getAllByText(/\d+ attended/).length).toBeGreaterThan(0);
  });

  it('opens WhatsApp and Report', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('12.4 Community page: joined', CommunityScreen);
    await fireEvent.press(screen.getByTestId('whatsapp'));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/chat\.whatsapp\.com\//));
    await fireEvent.press(screen.getByTestId('report-community'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/report',
      params: { kind: 'community', id: 'margin-notes' },
    });
  });
});

describe('12.6 and 12.7 the event page and its button', () => {
  it('shows who, when, where and only names people chose to show', async () => {
    await show('12.6 Event page', EventScreen);
    expect(screen.getByRole('header', { name: /read, open discussion$/ })).toBeOnTheScreen();
    expect(screen.getByText(/14 of 20 going · open to all/)).toBeOnTheScreen();
    // From the normal start place, as on the map.
    expect(screen.getByText('Juniper, Gulberg III · 7 min walk')).toBeOnTheScreen();
    expect(
      screen.getByText('Only people who chose to show their name appear here.'),
    ).toBeOnTheScreen();
    // What the café gives, and that it waits for the host's scan.
    expect(screen.getByTestId('event-perk')).toHaveTextContent(
      'Double punch at Juniper. Once the host has scanned your ticket, your first 3 drinks get 2 punches each.',
    );
    expect(screen.queryByText(/barista|XP/i)).toBeNull();
  });

  it('Going takes a place, then asks once about the name (12.14)', async () => {
    await openBoard('12.6 Event page');
    // Ayesha has not been asked yet.
    const part = currentWorld()!.communities;
    delete part.nameAnswer[ME];
    mockParams = { id: 'margin-notes' };
    await render(<EventScreen />);
    await act(async () => {});
    await press('Going');
    await settle();
    expect(world().rsvps.find((r) => r.eventId === 'margin-notes' && r.userId === ME)?.status).toBe(
      'going',
    );
    expect(screen.getByText('Show your name?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('name-show'));
    await settle();
    expect(world().nameAnswer[ME]).toBe(true);
    expect(screen.getByText("You're going")).toBeOnTheScreen();
  });

  it('Cancel my place gives it back, and Going is there again', async () => {
    await show('12.7 Event button: you are going', EventScreen);
    await press(/^Cancel my place at .+ open discussion$/);
    await settle();
    expect(world().rsvps.find((r) => r.eventId === 'margin-notes' && r.userId === ME)?.status).toBe(
      'cancelled',
    );
    expect(screen.getByRole('button', { name: 'Going' })).toBeOnTheScreen();
  });

  it('full: Join the waitlist puts you on the list, and Leave the waitlist takes you off', async () => {
    await show('12.7 Event button: join waitlist', EventScreen);
    expect(screen.getByText(/^All \d+ places are taken$/)).toBeOnTheScreen();
    await press('Join the waitlist');
    await settle();
    expect(screen.getByText(/^You're \w+ on the waitlist$/)).toBeOnTheScreen();
    // They asked for the waitlist, so no place slipped away from them.
    expect(screen.queryByText(/just before you/)).toBeNull();
    await press('Leave the waitlist');
    await settle();
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeOnTheScreen();
  });

  it('on the waitlist: says where', async () => {
    await show('12.7 Event button: on the waitlist', EventScreen);
    expect(screen.getByText("You're 2nd on the waitlist")).toBeOnTheScreen();
  });

  it('an approval event: Request to join, then Request sent, and it can be taken back', async () => {
    await show('12.7 Event button: request to join', EventScreen);
    expect(screen.getByText('The organisers say yes or no')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
    await screen.unmount();
    await show('12.7 Event button: request sent', EventScreen);
    expect(screen.getByText('Request sent')).toBeOnTheScreen();
    await press('Take it back');
    await settle();
    expect(screen.getByRole('button', { name: 'Request to join' })).toBeOnTheScreen();
  });

  it('cancelled: says who and when, has no button, and the names are gone', async () => {
    await show('12.7 Event button: event cancelled', EventScreen);
    expect(screen.getByText('This event is cancelled')).toBeOnTheScreen();
    expect(screen.getByText(/^Zara cancelled it on/)).toBeOnTheScreen();
    expect(screen.queryByTestId('event-button')).toBeNull();
    expect(screen.queryByTestId('who-is-going')).toBeNull();
  });
});

describe('12.12 on now', () => {
  it('with a place: until when, and the ticket', async () => {
    await show('12.12 Event page: on now', EventScreen);
    expect(screen.getByText('On now, until 11 pm')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open my ticket' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Check in|Route/ })).toBeNull();
  });

  it('not going and there is room: Walk in', async () => {
    await show('12.12 Event page: on now, walk in', EventScreen);
    expect(screen.getByText(/^Walk-ins welcome\. \d+ places? left\.$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Walk in' })).toBeOnTheScreen();
  });
});

describe('12.13 over', () => {
  it('how many came, that you were there, and the way to the next one', async () => {
    await show('12.13 Event page: over', EventScreen);
    expect(screen.getByText('You were there')).toBeOnTheScreen();
    expect(screen.queryByText(/XP/)).toBeNull();
    expect(screen.getByText('15 people came')).toBeOnTheScreen();
    expect(screen.queryByTestId('who-is-going')).toBeNull();
    await press('See the next Margin Notes event');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/[id]',
      params: { id: 'margin-notes' },
    });
  });

  it('going but not scanned: they did not see you, and what to do about it', async () => {
    await show('12.13 Event page: over, not scanned', EventScreen);
    expect(screen.getByText("We didn't see you there")).toBeOnTheScreen();
    expect(screen.getByText(/^If you came, ask the host to mark.you\.$/)).toBeOnTheScreen();
  });
});

describe('12.9 and 12.10 settings and leaving', () => {
  it('a switch changes at once', async () => {
    await show('12.9 Your settings for one community', CommunitySettingsScreen);
    await fireEvent(screen.getByTestId('show-name'), 'valueChange', true);
    await settle();
    expect(screen.getByText('Leave Margin Notes')).toBeOnTheScreen();
  });

  it('leave asks first, names the event still going to, and leaves', async () => {
    await show('12.10 Leave: are you sure', CommunitySettingsScreen);
    expect(screen.getByText('Leave Margin Notes?')).toBeOnTheScreen();
    expect(screen.getByText(/You are still going to \w+ read, open discussion/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('leave-confirm'));
    await settle();
    expect(
      world().memberships.some((m) => m.userId === ME && m.communityId === 'margin-notes'),
    ).toBe(false);
    // The place at the event stays until cancelled.
    expect(world().rsvps.find((r) => r.eventId === 'margin-notes' && r.userId === ME)?.status).toBe(
      'going',
    );
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('12.11 report', () => {
  it('five reasons, safety first, and the organisers are not told who', async () => {
    await show('12.11 Report a community or event', ReportCommunityScreen);
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByRole('radio', { name: 'Someone made me feel unsafe' })).toBeChecked();
    expect(screen.getByText(/Call the police on 15 first/)).toBeOnTheScreen();
    expect(screen.getByText('The organisers are not told who reported it.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('report-send'));
    await settle();
    expect(world().reports).toHaveLength(1);
    expect(screen.getByText('Thank you for telling us')).toBeOnTheScreen();
    // The same thing again while the first is open is the same report.
    const { target } = world().reports[0]!;
    expect(await simCommunities.report(target, 'Something else', '')).toEqual({ ok: true });
    expect(world().reports).toHaveLength(1);
  });

  it('says why one was not taken', async () => {
    const report = jest.spyOn(communitiesData(), 'report');
    report.mockResolvedValueOnce({ ok: false, reason: 'day' });
    await show('12.11 Report a community or event', ReportCommunityScreen);
    await fireEvent.press(screen.getByTestId('report-send'));
    await settle();
    expect(screen.getByText(ENOUGH_FOR_TODAY)).toBeOnTheScreen();
    report.mockRestore();
  });
});

describe('signed out: sign in, then back to the page (6.9)', () => {
  it('Join asks to sign in to join and comes back to the community', async () => {
    await openBoard('12.3 Community page');
    await playSignedOut();
    mockParams = { id: 'margin-notes' };
    await render(<CommunityScreen />);
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('join'));
    expect(mockRouter.push).toHaveBeenCalledWith(signInHref('/communities/margin-notes', 'join'));
    expect(String(signInHref('/communities/margin-notes', 'join'))).toContain('why=join');
  });

  it('an event says to sign in, without its café, and comes back to the event', async () => {
    await openBoard('12.6 Event page');
    await playSignedOut();
    mockParams = { id: 'margin-notes' };
    await render(<EventScreen />);
    await act(async () => {});
    expect(screen.queryByText(/Juniper/)).toBeNull();
    await press('Sign in to see where');
    expect(mockRouter.push).toHaveBeenCalledWith(signInHref('/communities/event/margin-notes'));
    expect(String(signInHref('/communities/event/margin-notes'))).toContain(
      encodeURIComponent('/communities/event/margin-notes'),
    );
  });
});
