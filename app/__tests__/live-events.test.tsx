// C6: the life of an event on the server's functions, through the live source and the real screens.
// The stand-in answers each function with what the server would; its rules are tested in
// supabase/tests. A staging build on real data, so the organiser's area is open.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import EventScreen from '../src/app/communities/event/[id]';
import OrganiserEventsScreen from '../src/app/organiser/[communityId]';
import ManageEventScreen from '../src/app/organiser/[communityId]/event/[eventId]';
import ApproveScreen from '../src/app/organiser/[communityId]/event/[eventId]/requests';
import PostEventScreen from '../src/app/organiser/[communityId]/post';
import { EventRequest } from '../src/components/staff/EventRequest';
import { communitiesData, dataSource } from '../src/data';
import { weekHoursOf } from '../src/data/live/eventLife';
import { liveSource } from '../src/data/live/source';
import { hasCard } from '../src/lib/cafe';
import { insideHours } from '../src/lib/eventHours';
import { lahoreMoment } from '../src/lib/lahore';
import { selected, type InnerFilter } from '../testing/embeds';
import { eventItem, lockedItem } from '../testing/eventItems';
import { wholeEvent } from '../testing/wholeEvent';

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const mockMe = '11111111-1111-4111-8111-111111111111';
const ME = mockMe;
const OTHER = id(2);
const CAFE = id(3);
const BRAND = id(4);
const OTHER_CAFE = id(6);
const ROOM = id(5);
const EVENT = id(7);
const WAITING = id(8);

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: unknown };
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const ok = (data: unknown): Answer => ({ data, error: null });
const no = (code: string, details: string | null = null): Answer => ({
  data: null,
  error: { code, details, message: 'refused' },
});

let tables: Record<string, Row[]>;
/** What each function answers, and every call made to one. */
let answers: Record<string, (args: Row) => Answer>;
let calls: [string, Row][];
const called = (name: string) => calls.filter(([n]) => n === name).map(([, args]) => args);

function mockFrom(table: string) {
  const tests: ((row: Row) => boolean)[] = [];
  const inside: InnerFilter[] = [];
  let columns: string | undefined;
  const run = () =>
    ok(
      (tables[table] ?? [])
        .filter((row) => tests.every((t) => t(row)))
        .map((row) => selected(tables, table, row, columns, inside)),
    );
  const query: Row = {
    select: (asked: string) => ((columns = asked), query),
    eq: (c: string, v: unknown) => {
      if (c.includes('.')) inside.push({ path: c, value: v });
      else tests.push((r) => r[c] === v);
      return query;
    },
    in: (c: string, v: unknown[]) => (tests.push((r) => v.includes(r[c])), query),
    maybeSingle: async () => ok((run().data as Row[])[0] ?? null),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve),
  };
  for (const same of ['gt', 'is', 'order', 'limit']) query[same] = () => query;
  return query;
}

async function mockRpc(name: string, args: Row = {}): Promise<Answer> {
  calls.push([name, args]);
  return answers[name]?.(args) ?? ok([]);
}

jest.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => mockFrom(table),
    rpc: (name: string, args?: Record<string, unknown>) => mockRpc(name, args),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: mockMe } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'staging' }));
jest.mock('../src/data/realData', () => ({ realDataOn: () => true }));
jest.mock('../src/lib/auth', () => ({ useAuthIfAny: () => ({ status: 'signedIn' }) }));
const mockRouter = {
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
  usePathname: () => '/counter',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

/** The button and what else event_page says of the person. */
let button: Row;
const item = (over: Row = {}): Row => ({
  id: EVENT,
  title: 'First chapters',
  description: 'Bring a book.',
  cafe_id: CAFE,
  starts_at: hours(48),
  ends_at: hours(50),
  capacity: 20,
  going: 3,
  places_left: 17,
  audience: 'women',
  repeat: 'weekly',
  state: 'confirmed',
  pending: 1,
  waitlist: 0,
  attended: 0,
  locked: false,
  answer_by: hours(24),
  decline_reason: null,
  change: null,
  ...over,
});
const request: Row = {
  event_id: EVENT,
  community: { id: ROOM, name: 'Reading Room', kind: 'Book circle', past_events: 2 },
  organiser: 'Zara Iqbal',
  title: 'First chapters',
  starts_at: hours(48),
  ends_at: hours(50),
  capacity: 20,
  audience: 'open',
  repeat: 'none',
  note: 'We are quiet.',
  answer_by: hours(24),
  is_change: false,
  open: true,
  answered: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  calls = [];
  button = {
    audience: 'open',
    mine: { status: 'none' },
    button: { kind: 'going', places_left: 3 },
  };
  const cafe = { id: CAFE, name: 'Grove Coffee', area: 'Gulberg III', city: 'Lahore' };
  tables = {
    communities: [
      {
        id: ROOM,
        name: 'Reading Room',
        kind: 'Book circle',
        area: 'Gulberg III',
        often: 'Every Thursday',
        about: 'We read together.',
        whatsapp: null,
        photos: [],
        mark: null,
        slug: 'reading-room',
        member_count: 12,
      },
    ],
    community_roles: [
      { community_id: ROOM, user_id: ME, role: 'co-host', display_name: 'Ayesha Khan' },
    ],
    community_members: [{ community_id: ROOM, user_id: ME }],
    events: [
      {
        id: EVENT,
        community_id: ROOM,
        cafe_id: CAFE,
        title: 'First chapters',
        description: 'Bring a book.',
        starts_at: hours(48),
        ends_at: hours(50),
        capacity: 4,
        status: 'confirmed',
        audience: 'open',
        going_count: 1,
        places_left: 3,
      },
    ],
    users: [{ id: ME, display_name: 'Ayesha Khan', show_name: false, show_name_asked: true }],
    cafes: [
      {
        ...cafe,
        brand_id: BRAND,
        status: 'live',
        building: 'kiosk',
        paint: 'olive',
        location: { type: 'Point', coordinates: [74.35, 31.51] },
      },
    ],
  };
  answers = {
    event_page: () => ok(eventItem(tables, tables.events![0]!, button)),
    community_events: () => ok(tables.events!.map((e) => eventItem(tables, e))),
    community_more: () => ok({ meets_at: [], past: [] }),
    communities_meet_at: () => ok({}),
    my_events: () => ok([]),
    my_home: () => ok({ area: null, event: null, first_day: true }),
    // One answer, or null. mockRpc gives a list for the rest.
    event_check_in: () => ok(null),
    my_verification: () => ok({ state: 'approved', verified: true }),
    organiser_events: () => ok([item(), item({ id: WAITING, state: 'requested', pending: 0 })]),
    explore_map: () =>
      ok([
        {
          ...cafe,
          short_name: 'Grove',
          building: 'kiosk',
          paint: 'olive',
          lat: 31.51,
          lon: 74.35,
          hours: { mon: [['09:00', '23:00']] },
          has_card: true,
          hours_confirmed: true,
          slots: 6,
          punches: null,
          reward_ready: false,
          events: [],
        },
      ]),
    announcement_reach: () => ok({ members: 12, followers: 0, next_at: null, events: [] }),
    event_join_requests: () => ok([{ user_id: OTHER, name: 'Sana Malik', came_to: 2 }]),
    rsvp_going: () => ok({ status: 'going', going: 2, places_left: 2 }),
    rsvp_cancel: () => ok({ status: 'cancelled' }),
  };
});

const data = () => communitiesData();
const settle = () => act(async () => new Promise((done) => setTimeout(done, 30)));
async function show(Screen: () => React.ReactElement | null, params: Record<string, string>) {
  mockParams = params;
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}

describe('the button', () => {
  it.each([
    ['going', { kind: 'going', places_left: 3 }, 'none', 'Going'],
    ['youAreGoing', { kind: 'youAreGoing' }, 'going', "You're going"],
    ['joinWaitlist', { kind: 'joinWaitlist' }, 'none', 'Join the waitlist'],
    ['onWaitlist', { kind: 'onWaitlist', position: 3 }, 'waitlist', /3rd on the waitlist/],
    ['request', { kind: 'request' }, 'none', 'Request to join'],
    ['requestSent', { kind: 'requestSent' }, 'pending', 'Request sent'],
    ['cancelled', { kind: 'cancelled' }, 'none', 'This event is cancelled'],
  ])('shows %s as the server says', async (kind, from, status, words) => {
    button = { audience: 'open', mine: { status, position: 3 }, button: from };
    if (kind === 'cancelled') {
      tables.events![0]!.status = 'cancelled';
      button.cancelled = { by: null, at: hours(-1), reason: 'The café has no power.' };
    }
    expect(wholeEvent(await data().event(EVENT)).button!.kind).toBe(kind);
    await show(EventScreen, { id: EVENT });
    expect(screen.getAllByText(words).length).toBeGreaterThan(0);
    if (kind === 'cancelled') expect(screen.getByText('The café has no power.')).toBeOnTheScreen();
  });

  it('says who an event is for', async () => {
    Object.assign(tables.events![0]!, { audience: 'women' });
    button = { audience: 'women', mine: { status: 'none' }, button: { kind: 'request' } };
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText('1 of 4 going · women only, approval needed')).toBeOnTheScreen();
  });

  it('puts someone who taps Going on a full event on the waitlist, and says so', async () => {
    tables.users![0]!.show_name_asked = false;
    answers.rsvp_going = () => {
      button = {
        mine: { status: 'waitlist', position: 2 },
        button: { kind: 'onWaitlist', position: 2 },
      };
      return ok({ status: 'waitlist', position: 2, going: 4, places_left: 0 });
    };
    await show(EventScreen, { id: EVENT });
    await tap('event-button');
    expect(screen.getByText(/2nd on the waitlist/)).toBeOnTheScreen();
    expect(screen.queryByText(/full/)).toBeNull();
    // They asked for a place, so it says where that place went.
    expect(screen.getByText(/went to somebody else just before you/)).toBeOnTheScreen();
    // They are not going, so nothing says they are.
    expect(screen.queryByText(/You're going/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the waitlist' }));
    await settle();
    expect(called('rsvp_cancel')).toEqual([{ p_event_id: EVENT }]);
  });

  it('gives the server’s own word for a refusal, and says it', async () => {
    answers.rsvp_going = () => no('CF015', 'declined');
    expect(await data().rsvp(EVENT)).toEqual({ ok: false, reason: 'declined' });
    await show(EventScreen, { id: EVENT });
    await tap('event-button');
    expect(screen.getByText('The organisers could not give you a place.')).toBeOnTheScreen();
    answers.rsvp_going = () => no('XX000', 'declined');
    expect(await data().rsvp(EVENT)).toEqual({ ok: false, reason: 'not_saved' });
  });
});

describe('walking in', () => {
  it('takes a place at once, and gives it back', async () => {
    Object.assign(tables.events![0]!, { starts_at: hours(-1), ends_at: hours(1) });
    button = { walk_ins: true, walk_in_open: true, button: { kind: 'walkIn', places_left: 2 } };
    answers.walk_in = () => {
      button = { mine: { status: 'going', walk_in: true }, button: { kind: 'walkedIn' } };
      return ok({ status: 'going' });
    };
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText('Walk-ins welcome. 2 places left.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Walk in' }));
    await settle();
    expect(called('walk_in')).toEqual([{ p_event_id: EVENT }]);
    await fireEvent.press(screen.getByRole('button', { name: /^Cancel my place/ }));
    await settle();
    expect(called('rsvp_cancel')).toEqual([{ p_event_id: EVENT }]);
  });

  it.each([
    ['CF164', 'verify'],
    ['CF170', 'no_walk_ins'],
    ['CF171', 'not_on'],
  ])('has the word for %s', async (code, reason) => {
    answers.walk_in = () => no(code);
    expect(await data().walkIn(EVENT)).toEqual({ ok: false, reason });
  });
});

describe('the café’s perk', () => {
  it('shows to nobody until hosts can scan, not on the organiser’s event either', async () => {
    tables.events![0]!.perk = 'double_punch';
    await show(EventScreen, { id: EVENT });
    expect(screen.getByTestId('event-page')).toBeOnTheScreen();
    expect(screen.queryByText(/double punch/i)).toBeNull();
    await screen.unmount();
    await show(CommunityScreen, { id: ROOM });
    expect(screen.queryByText(/double punch/i)).toBeNull();
    await screen.unmount();

    answers.organiser_events = () => ok([item({ perk: 'double_punch' })]);
    await show(ManageEventScreen, { communityId: ROOM, eventId: EVENT });
    expect(screen.getByTestId('manage-event')).toBeOnTheScreen();
    expect(screen.queryByText(/double punch/i)).toBeNull();
  });

  it('is in what a scan at the event gave', async () => {
    const event = eventItem(tables, { ...tables.events![0]!, perk: 'double_punch' });
    const gave = { event, xp: 30, organiser: true, walk_in: false, bonus_punches: 2 };
    answers.event_check_in = ({ p_visit_id }) => ok(p_visit_id === 'v-1' ? gave : null);
    expect(await data().eventCheckIn('v-1')).toMatchObject({
      event: { id: EVENT, community: { name: 'Reading Room' }, cafe: { id: CAFE } },
      xp: 30,
      noXp: null,
      walkIn: false,
      bonusPunches: 2,
      perk: 'double_punch',
    });
    Object.assign(gave, { xp: 0, bonus_punches: 0 });
    expect(await data().eventCheckIn('v-1')).toMatchObject({ noXp: 'organiser', bonusPunches: 0 });
    Object.assign(gave, { organiser: false, walk_in: true });
    expect(await data().eventCheckIn('v-1')).toMatchObject({ noXp: 'daily_limit', walkIn: true });
    // An ordinary visit has no attendance.
    expect(await data().eventCheckIn('v-2')).toBeNull();
  });
});

describe('somebody who is not verified', () => {
  beforeEach(() => {
    const locked = () => lockedItem(tables, tables.events![0]!);
    answers.event_page = () => ok(locked());
    answers.community_events = () => ok([locked()]);
  });

  it('has the neighbourhood where the café stands, and only the day', async () => {
    const [card] = (await data().community(ROOM))!.upcoming;
    expect(card).toMatchObject({
      id: EVENT,
      title: 'First chapters',
      verification: 'needed',
      going: null,
      placesLeft: null,
      cafe: { id: '', name: 'Gulberg III', shortName: 'Gulberg III' },
      phase: 'upcoming',
    });
    expect(card!.startsAt).toMatch(/^\d{4}-\d\d-\d\dT00:00:00\+05:00$/);
    expect(JSON.stringify(card)).not.toMatch(/Grove/);
  });

  it('gets the locked event, and the word of a refusal', async () => {
    const page = await data().event(EVENT);
    expect(page).toMatchObject({ locked: true, signedIn: true, card: { title: 'First chapters' } });
    expect(JSON.stringify(page)).not.toMatch(/Grove/);
    await show(EventScreen, { id: EVENT });
    expect(screen.getByRole('button', { name: 'Verify to see where' })).toBeOnTheScreen();
    expect(screen.queryByText(/Grove| pm/)).toBeNull();
    answers.rsvp_going = () => no('CF164', 'verify');
    expect(await data().rsvp(EVENT)).toEqual({ ok: false, reason: 'verify' });
  });
});

describe('my places', () => {
  it('are on the cards, also for somebody who is in no community', async () => {
    tables.community_members = [];
    tables.community_roles = [];
    const standing = (mine: Row) => () => ok([eventItem(tables, tables.events![0]!, { mine })]);
    answers.community_events = standing({ status: 'waitlist', position: 2 });
    expect((await data().tab())!.top).toMatchObject({
      id: EVENT,
      mine: { status: 'waitlist', position: 2 },
    });
    expect((await data().settings(ROOM))!.stillGoing).toHaveLength(1);
    answers.community_events = standing({ status: 'declined' });
    // Still to come, and no longer one they are waiting for.
    expect((await data().tab())!.top).toMatchObject({ id: EVENT, mine: { status: 'declined' } });
    expect((await data().settings(ROOM))!.stillGoing).toEqual([]);
    expect(called('community_events')).toHaveLength(4);
  });

  it('put the next event on Home', async () => {
    const at = (n: number, title: string, status: string) =>
      eventItem(
        tables,
        { ...tables.events![0]!, title, starts_at: hours(n), ends_at: hours(n + 2) },
        { mine: { status } },
      );
    const place = { lat: 31.51, lon: 74.34 };
    answers.my_home = () =>
      ok({
        area: 'Gulberg III',
        event: { ...at(48, 'First chapters', 'going'), hosting: true, place },
        first_day: false,
      });
    answers.season_board = () => no('XX000');
    answers.my_challenges = () => no('XX000');
    const home = await liveSource.home().catch((error: unknown) => error);
    expect(home).toMatchObject({
      customer: { area: 'Gulberg III' },
      event: {
        title: 'First chapters',
        community: { name: 'Reading Room' },
        cafe: { id: CAFE },
        place,
        hosting: true,
      },
      newOnes: false,
    });
  });
});

describe('the organiser', () => {
  it('reads their events, and null when they do not run the community', async () => {
    const view = (await data().organiser(ROOM))!;
    expect(view).toMatchObject({
      you: 'Ayesha Khan',
      reach: { members: 12 },
      events: [
        { id: EVENT, state: 'confirmed', pending: 1, cafe: { name: 'Grove Coffee' } },
        { id: WAITING, state: 'requested' },
      ],
    });
    answers.organiser_events = () => no('42501', 'not_organiser');
    expect(await data().organiser(ROOM)).toBeNull();
  });

  it('has every café to choose from, with what each is, and what became of an event', async () => {
    const garden = { id: OTHER_CAFE, name: 'Fernhouse', area: 'Gulberg III', city: 'Lahore' };
    const [grove] = answers.explore_map!({}).data as Row[];
    answers.explore_map = () =>
      ok([
        grove,
        { ...grove, ...garden, has_card: false, slots: null, hours: null, hours_confirmed: false },
      ]);
    const cafe = { ...garden, building: 'garden', paint: 'olive', has_card: false };
    const posted = { cafe_id: garden.id, cafe, asked: false, answer_by: null };
    const reason = 'The café objected.';
    answers.organiser_events = () =>
      ok([
        item({ ...posted, starts_at: hours(48) }),
        item({ ...posted, id: WAITING, state: 'cancelled', cancel_reason: reason }),
      ]);
    const view = (await data().organiser(ROOM))!;
    expect(view.cafes.map((c) => [c.name, hasCard(c), c.hoursConfirmed])).toEqual([
      ['Grove Coffee', true, true],
      ['Fernhouse', false, false],
    ]);
    // Nobody said when it is open, so no time is outside its hours.
    expect(insideHours(view.cafes[1]!, Date.parse(hours(1)), Date.parse(hours(3)))).toBe(true);
    expect(view.events).toMatchObject([
      { asked: false, answerBy: null, cafe: { name: 'Fernhouse' }, cafeHasCard: false },
      { state: 'cancelled', cancelReason: reason },
    ]);
  });

  it('has no button at an event they run, whatever the server says', async () => {
    button = { ...button, organiser: true };
    expect(await data().event(EVENT)).toMatchObject({ organiser: true, button: null });
  });

  it('has the organiser’s tools on the community page', async () => {
    await show(CommunityScreen, { id: ROOM });
    for (const name of ['Post an event', 'Edit page', 'Announce', 'Manage your events']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
  });

  it('sees why a café said no', async () => {
    answers.organiser_events = () =>
      ok([item({ state: 'declined', decline_reason: 'We are closed then' })]);
    await show(OrganiserEventsScreen, { communityId: ROOM });
    expect(screen.getByText('Declined by Grove Coffee')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Pick another café for/ })).toBeOnTheScreen();
    await show(ManageEventScreen, { communityId: ROOM, eventId: EVENT });
    expect(screen.getByTestId('manage-state')).toHaveTextContent('Declined by Grove Coffee');
    expect(screen.getByText('We are closed then')).toBeOnTheScreen();
  });

  it('posts an event with its price in one call, and says a refusal in the screen’s words', async () => {
    const input = {
      id: '0b8f0c1e-6a55-4d0e-9a54-000000000001',
      communityId: ROOM,
      cafeId: CAFE,
      title: 'Poems',
      description: '',
      startsAt: Date.parse('2027-01-04T14:00:00Z'),
      endsAt: Date.parse('2027-01-04T16:00:00Z'),
      capacity: 12,
      audience: 'open' as const,
      approval: true,
      walkIns: false,
      repeat: 'weekly' as const,
      note: '',
      price: {
        rs: 800,
        refundRule: 'until_24h' as const,
        refundText: '',
        details: {
          method: 'jazzcash' as const,
          bank: null,
          name: 'Ayesha Khan',
          number: '0300 0000000',
        },
      },
    };
    const answerBy = hours(48);
    answers.post_event = () =>
      ok({ event_ids: [EVENT, WAITING], live: false, answer_by: answerBy, warnings: [] });
    expect(await data().post(input)).toEqual({
      ok: true,
      eventIds: [EVENT, WAITING],
      live: false,
      answerBy,
    });
    expect(called('set_event_price')).toEqual([]);
    expect(called('post_event')[0]).toMatchObject({
      p_id: input.id,
      p_price: {
        price: 800,
        refund_rule: 'until_24h',
        refund_text: '',
        method: 'jazzcash',
        account_name: 'Ayesha Khan',
        account_number: '0300 0000000',
        bank: null,
      },
      p_starts_at: '2027-01-04T14:00:00.000Z',
      p_capacity: 12,
      p_approval: true,
      p_walk_ins: false,
      p_repeat: 'weekly',
    });
    // Free, at a café without a card: nobody is asked.
    answers.post_event = () =>
      ok({ event_ids: [EVENT], live: true, answer_by: null, warnings: [] });
    expect(await data().post({ ...input, price: null })).toEqual({
      ok: true,
      eventIds: [EVENT],
      live: true,
      answerBy: null,
    });
    expect(called('post_event')[1]).toMatchObject({ p_price: null });
    answers.post_event = () => no('22023', 'cafe_closed');
    await show(PostEventScreen, { communityId: ROOM, title: 'Poems', cafe: CAFE });
    expect(screen.queryByText(/push/)).toBeNull();
    await tap('post-send');
    expect(
      screen.getByText('Grove Coffee is closed then. Pick a time inside its hours.'),
    ).toBeOnTheScreen();
  });

  it('changes only what was touched, and cancels this one or the rest', async () => {
    answers.change_event = () => ok({ requested: false, answer_by: null });
    expect(await data().change(EVENT, { capacity: 30 })).toEqual({ ok: true, requested: false });
    expect(JSON.parse(JSON.stringify(called('change_event')[0]))).toEqual({
      p_event_id: EVENT,
      p_capacity: 30,
    });
    answers.change_event = () => no('CF016', 'locked');
    expect(await data().change(EVENT, { startsAt: 1 })).toEqual({ ok: false, reason: 'locked' });

    await show(ManageEventScreen, { communityId: ROOM, eventId: EVENT, cancel: '1' });
    expect(screen.getByTestId('manage-qr')).toBeOnTheScreen();
    // No perk, no word about it.
    expect(screen.queryByText(/perk|double punch/)).toBeNull();
    expect(screen.queryByText(/push/)).toBeNull();
    await fireEvent.press(screen.getByText('All that are left'));
    await tap('cancel-confirm');
    expect(called('cancel_event')).toEqual([{ p_event_id: EVENT, p_reason: '', p_scope: 'rest' }]);
  });

  it('answers who asks to join', async () => {
    await show(ApproveScreen, { communityId: ROOM, eventId: EVENT });
    expect(screen.getByText('Came to 2 of your events')).toBeOnTheScreen();
    answers.answer_join_request = () => no('CF018', 'no_request');
    await tap(`approve-${OTHER}`);
    expect(called('answer_join_request')).toEqual([
      { p_event_id: EVENT, p_user_id: OTHER, p_answer: 'approve' },
    ]);
    expect(screen.getByText('Someone already answered this request.')).toBeOnTheScreen();
  });
});

describe('the café', () => {
  it('reads and answers on the owner’s own phone, or with the shift on the counter phone', async () => {
    answers.owner_event_requests = () => ok([request]);
    answers.counter_event_requests = () => ok([request]);
    answers.owner_answer_event = () => ok({ already: null, state: 'confirmed' });
    answers.counter_answer_event = () =>
      ok({ already: { by: null, at: hours(-1), accepted: true }, state: 'confirmed' });
    expect(await data().requests(CAFE)).toMatchObject([
      { eventId: EVENT, community: { initials: 'RR', pastEvents: 2 }, answered: null },
    ]);
    expect(await data().requests(CAFE, 'token')).toHaveLength(1);
    expect(called('counter_event_requests')).toEqual([{ p_shift_token: 'token' }]);

    const yes = { accept: true, perk: 'none' } as const;
    expect(await data().answerEvent(EVENT, yes, 'staff')).toEqual({ ok: true, already: null });
    expect(await data().answerEvent(EVENT, yes, 'staff', 'token')).toMatchObject({
      ok: true,
      already: { by: 'The café', accepted: true },
    });
    expect(called('counter_answer_event')[0]).toMatchObject({
      p_shift_token: 'token',
      p_accept: true,
      p_perk: 'none',
    });
    // On the owner's own phone the perk is a write of its own, and declining sets none.
    expect(called('owner_answer_event')[0]).not.toHaveProperty('p_perk');
    await data().answerEvent(EVENT, { accept: true, perk: 'double_punch' }, 'staff', 'token');
    await data().answerEvent(EVENT, { accept: false, reason: 'We are full' }, 'staff', 'token');
    expect(called('counter_answer_event')[1]).toMatchObject({ p_perk: 'double_punch' });
    expect(called('counter_answer_event')[2]).not.toHaveProperty('p_perk');
  });

  it('knows a lapsed request, one taken back, a barista and a shift that is over', async () => {
    const reasons: unknown[] = [];
    for (const [code, word] of [
      ['CF017', 'lapsed'],
      ['CF011', 'not_open'],
      ['42501', 'not_owner'],
      ['CF003', null],
    ] as const) {
      answers.counter_answer_event = () => no(code, word);
      const answer = { accept: false, reason: 'We are closed then' } as const;
      const done = await data().answerEvent(EVENT, answer, 'staff', 'token');
      reasons.push(!done.ok && done.reason);
    }
    expect(reasons).toEqual(['lapsed', 'taken_back', 'not_owner', 'shift_ended']);
    answers.owner_event_requests = () => no('42501', 'not_owner');
    expect(await data().requests(CAFE)).toBeNull();
  });

  it('offers the perk on the counter phone, as on the owner’s own (17.1)', async () => {
    answers.owner_event_request = () => ok(request);
    const onAnswer = jest.fn(async () => undefined);
    await render(
      <EventRequest
        cafeName="Grove Coffee"
        onActivity={() => {}}
        moves={false}
        request={(await data().request(EVENT))!}
        brandName="Grove"
        onAnswer={onAnswer}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('Event perk for attendees (optional)')).toBeOnTheScreen();
    expect(screen.getByTestId('request-perk-double_punch')).toBeChecked();
    await tap('request-accept');
    expect(onAnswer).toHaveBeenLastCalledWith({ accept: true, perk: 'double_punch' });
    await tap('request-perk-none');
    await tap('request-accept');
    expect(onAnswer).toHaveBeenLastCalledWith({ accept: true, perk: 'none' });
  });
});

it('tells every screen after a write, and not when nothing was saved', async () => {
  const changed = jest.fn();
  const stop = dataSource().watch(['account'], changed);
  await data().rsvp(EVENT);
  answers.cancel_event = () => no('CF011', 'not_open');
  await data().cancelEvent(EVENT, '', 'one');
  answers.owner_answer_event = () => ok({ already: null });
  await data().answerEvent(EVENT, { accept: false, reason: '' }, 'staff');
  expect(changed).toHaveBeenCalledTimes(3);
  answers.rsvp_cancel = () => no('');
  await data().cancelRsvp(EVENT);
  expect(changed).toHaveBeenCalledTimes(3);
  stop();
});

it('keeps an event inside the hours of its own day', () => {
  const at = (day: number, hour: number) => lahoreMoment(2027, 0, day, hour);
  // Monday 4 January 2027, with Friday night running past midnight.
  const week = weekHoursOf({ mon: [['09:00', '17:00']], fri: [['18:00', '02:00']] });
  const cafe = { opens: 0, closes: 0, week };
  expect(insideHours(cafe, at(4, 9), at(4, 17))).toBe(true);
  expect(insideHours(cafe, at(4, 16), at(4, 18))).toBe(false);
  expect(insideHours(cafe, at(5, 10), at(5, 11))).toBe(false);
  expect(insideHours(cafe, at(8, 23), at(9, 1))).toBe(true);
  expect(insideHours(cafe, at(9, 0), at(9, 1))).toBe(true);
  expect(insideHours({ ...cafe, week: weekHoursOf({}) }, at(5, 3), at(5, 4))).toBe(true);
});
