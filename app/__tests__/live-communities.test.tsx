// B3: communities and events on the server's rows, through the live source and the real screens,
// against a stand-in for the server. A production build, so the first version is on.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CommunitiesScreen from '../src/app/(tabs)/communities';
import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import CommunitySettingsScreen from '../src/app/communities/[id]/settings';
import EventScreen from '../src/app/communities/event/[id]';
import { communitiesData, dataSource } from '../src/data';
import { phaseOf } from '../src/data/live/eventLife';
import { forgetAllCommunities } from '../src/lib/allCommunities';
import { eventItem, lockedItem } from '../testing/eventItems';
import { wholeEvent } from '../testing/wholeEvent';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const ME = id(1);
const OTHER = id(2);
const CAFE = id(3);
const BRAND = id(4);
const ROOM = id(5);
const RUN = id(6);
const EVENT = id(7);
const LATER = id(8);

type Row = Record<string, unknown>;
type Failure = { code?: string; message: string };
let tables: Record<string, Row[]>;
let mockUser: string | null;
/** Set to fail every call, or the next rpc, as the server or the network would. */
let offline: boolean;
let refuse: string | null;
/** What my_community_request answers. */
let asked: Row | null;

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const rsvps = (event: unknown) =>
  tables.event_rsvps!.filter((r) => r.event_id === event && r.status === 'going');

const mineOf = (table: string, communityId: unknown) =>
  tables[table]!.filter((r) => r.community_id === communityId && r.user_id === mockUser);

/** The computed fields the server selects beside a row, and the rows it puts inside it. */
function withCounts(table: string, row: Row): Row {
  if (table === 'communities') {
    const members = tables.community_members!.filter((m) => m.community_id === row.id);
    return {
      ...row,
      member_count: members.length,
      community_roles: tables.community_roles!.filter((r) => r.community_id === row.id),
      community_members: members,
      // The server gives nobody else's.
      community_followers: mineOf('community_followers', row.id),
      community_alerts: mineOf('community_alerts', row.id),
    };
  }
  if (table === 'events') {
    const going = rsvps(row.id).length;
    const [community] = tables.communities!.filter((c) => c.id === row.community_id);
    const [cafe] = tables.cafes!.filter((c) => c.id === row.cafe_id);
    const cards = tables.cards!.filter((c) => c.user_id === mockUser);
    return {
      ...row,
      going_count: going,
      places_left: (row.capacity as number) - going,
      communities: community ? withCounts('communities', community) : null,
      cafes: cafe ? { ...cafe, brands: { cards } } : null,
    };
  }
  return row;
}

function mockFrom(table: string) {
  const tests: ((row: Row) => boolean)[] = [];
  /** Filters on the rows inside, such as `community_roles.user_id`: they keep the row itself. */
  const inside: { of: string; column: string; value: unknown }[] = [];
  let sort: { column: string; up: boolean } | null = null;
  let change: 'delete' | Row | null = null;
  const run = () => {
    if (offline) return { data: null, error: { message: 'Network request failed' } };
    const found = tables[table]!.filter((row) => tests.every((t) => t(row)));
    if (change === 'delete') {
      const kept = (r: Row) =>
        tables.community_roles!.some(
          (role) => role.community_id === r.community_id && role.user_id === r.user_id,
        );
      const gone = found.filter((r) => !kept(r));
      tables[table] = tables[table]!.filter((r) => !gone.includes(r));
      return { data: gone, error: null };
    }
    if (change) found.forEach((row) => Object.assign(row, change));
    const data = found.map((row) => {
      const whole = withCounts(table, row);
      for (const { of, column, value } of inside) {
        const rows = whole[of];
        if (Array.isArray(rows)) whole[of] = rows.filter((r: Row) => r[column] === value);
      }
      return whole;
    });
    if (sort) {
      const { column, up } = sort;
      data.sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (up ? 1 : -1));
    }
    return { data, error: null };
  };
  const query = {
    select: () => query,
    eq: (path: string, value: unknown) => {
      const [of, column] = path.split('.') as [string, string?];
      if (column) inside.push({ of, column, value });
      else tests.push((r) => r[path] === value);
      return query;
    },
    gt: (column: string, value: string) => (tests.push((r) => String(r[column]) > value), query),
    not: (column: string) => (tests.push((r) => r[column] !== null), query),
    in: (column: string, values: unknown[]) => (
      tests.push((r) => values.includes(r[column])),
      query
    ),
    order: (column: string, options: { ascending: boolean }) => (
      (sort = { column, up: options.ascending }),
      query
    ),
    update: (patch: Row) => ((change = patch), query),
    delete: () => ((change = 'delete'), query),
    insert: async (row: Row): Promise<{ error: Failure | null }> => {
      if (offline) return { error: { message: 'Network request failed' } };
      if (
        tables[table]!.some((r) => r.community_id === row.community_id && r.user_id === row.user_id)
      ) {
        return { error: { code: '23505', message: 'duplicate' } };
      }
      tables[table]!.push(row);
      return { error: null };
    },
    maybeSingle: async () => {
      const { data, error } = run();
      return { data: data?.[0] ?? null, error };
    },
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(run()).then(resolve, reject),
  };
  return query;
}

/** What the server says once a person was scanned, and once it is over. */
let after: Row;

/** The event as the server gives it to ME (supabase/tests has the server's own). */
function answerOf(row: Row): Row {
  const counted = withCounts('events', row);
  const going = rsvps(row.id).some((r) => r.user_id === ME);
  const started = Date.parse(row.starts_at as string) <= Date.now();
  const left = (counted.places_left as number) > 0;
  const kind = going ? 'youAreGoing' : left ? 'going' : 'joinWaitlist';
  const named = (id: unknown) => tables.users!.find((u) => u.id === id)!;
  const shown = rsvps(row.id)
    .map((r) => named(r.user_id))
    .filter((u) => u.show_name);
  const me = named(ME);
  const roles = tables.community_roles!.filter((r) => r.community_id === row.community_id);
  return eventItem(tables, counted, {
    organisers: roles.map((r) => ({ name: r.display_name, role: r.role })),
    organiser: roles.some((r) => r.user_id === ME),
    shown: shown.map((u) => ({ user_id: u.id, name: u.display_name })),
    show_name: { show: me.show_name, asked: me.show_name_asked },
    mine: { status: going ? 'going' : 'none' },
    button: row.status === 'cancelled' ? { kind: 'cancelled' } : started ? null : { kind },
    ...after,
  });
}

const sentRequests: unknown[] = [];
const sentReports: unknown[] = [];
/** What community_more and communities_meet_at answer: nothing for who is not verified. */
let more: Row;
let meetAt: Row;
/** The follow, leave and alerts of a person, as 20270115100000_community_follows.sql keeps them. */
function mockStanding(name: string, args: Row) {
  const mine = (r: Row) => r.community_id === args.p_community_id && r.user_id === mockUser;
  const row = { community_id: args.p_community_id, user_id: mockUser };
  const inIt = ['community_members', 'community_followers'].some((t) => tables[t]!.some(mine));
  if (name === 'follow_community' && !inIt) tables.community_followers!.push(row);
  if (name === 'leave_community') {
    if (tables.community_roles!.some(mine)) {
      return { data: null, error: { code: 'CF211', details: 'organiser', message: '' } };
    }
    for (const t of ['community_members', 'community_followers', 'community_alerts']) {
      tables[t] = tables[t]!.filter((r) => !mine(r));
    }
  }
  if (name === 'set_community_alerts') {
    if (!inIt) return { data: null, error: { code: 'CF212', details: 'not_in', message: '' } };
    const before = tables.community_alerts!.find(mine) ?? { events: true, announcements: true };
    tables.community_alerts = tables.community_alerts!.filter((r) => !mine(r));
    tables.community_alerts.push({
      ...row,
      events: args.p_events ?? before.events,
      announcements: args.p_announcements ?? before.announcements,
    });
  }
  return { data: {}, error: null };
}
async function mockRpc(name: string, args: { p_event_id: string; p_community_id?: string }) {
  if (offline) return { data: null, error: { message: 'Network request failed' } };
  // Neither function gives an event at a café that is not live here.
  const there = (row: Row) => tables.cafes!.some((c) => c.id === row.cafe_id);
  if (name === 'event_page') {
    const row = tables.events!.find((e) => e.id === args.p_event_id);
    // Signed out, a link says that there is an event, on a day, in a neighbourhood.
    const answer = mockUser ? answerOf : (e: Row) => lockedItem(tables, e);
    return { data: row && there(row) ? answer(row) : null, error: null };
  }
  if (name === 'community_events') {
    const open = tables.events!.filter(
      (e) =>
        there(e) &&
        e.status === 'confirmed' &&
        Date.parse(e.ends_at as string) > Date.now() &&
        (!args.p_community_id || e.community_id === args.p_community_id),
    );
    return { data: open.map(answerOf), error: null };
  }
  if (name === 'community_announcements') return { data: [], error: null };
  if (name === 'community_more') return { data: more, error: null };
  if (name === 'communities_meet_at') return { data: meetAt, error: null };
  if (name === 'community_by_invite') {
    const code = (args as Row).p_code;
    const found = tables.communities!.find((c) => c.slug === code);
    const { id: of, name: called, kind } = found ?? {};
    return { data: found ? { id: of, name: called, kind } : null, error: null };
  }
  if (name === 'my_community_request') return { data: asked, error: null };
  if (name === 'organiser_events') {
    const events = tables.events!.filter((e) => e.community_id === args.p_community_id);
    return { data: events.map((e) => ({ pending: 0, change: null, ...e, state: e.status })) };
  }
  if (name === 'submit_community_request' || name === 'withdraw_community_request') {
    if (refuse) return { data: null, error: { code: refuse, details: 'name_taken', message: '' } };
    sentRequests.push([name, args]);
    return { data: null, error: null };
  }
  if (name === 'report_community' || name === 'report_event') {
    const details = refuse === 'CF122' ? 'day' : null;
    if (refuse) return { data: null, error: { code: refuse, details, message: '' } };
    sentReports.push([name, args]);
    return { data: { status: 'open' }, error: null };
  }
  if (refuse) return { data: null, error: { code: refuse, message: 'refused' } };
  if (/_community$|_community_alerts$/.test(name)) return mockStanding(name, args);
  tables.event_rsvps = tables.event_rsvps!.filter(
    (r) => !(r.event_id === args.p_event_id && r.user_id === ME),
  );
  const status = name === 'rsvp_going' ? 'going' : 'cancelled';
  tables.event_rsvps.push({ event_id: args.p_event_id, user_id: ME, status });
  return { data: { status }, error: null };
}

const mockAuth = {
  getSession: async () => ({
    data: { session: mockUser ? { user: { id: mockUser } } : null },
  }),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
};
jest.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => mockFrom(table),
    rpc: (name: string, args: { p_event_id: string }) => mockRpc(name, args),
    auth: mockAuth,
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://pictures.test/${path}` })),
        }),
      }),
    },
  }),
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/auth', () => ({
  useAuthIfAny: () => ({ status: mockUser ? 'signedIn' : 'signedOut' }),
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
  usePathname: () => '/communities',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const event = (over: Row): Row => ({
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
  ...over,
});
const community = (over: Row): Row => ({
  id: ROOM,
  name: 'Reading Room',
  kind: 'Book circle',
  tag: 'Books',
  area: 'Gulberg III',
  often: 'Every Thursday',
  about: 'We read together.',
  whatsapp: 'https://chat.whatsapp.com/AbCdEfGhIjKl',
  photos: ['a.jpg', 'b.jpg'],
  mark: null,
  slug: 'reading-room',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = ME;
  offline = false;
  refuse = null;
  asked = null;
  after = {};
  sentRequests.length = 0;
  more = { meets_at: [], past: [] };
  meetAt = {};
  tables = {
    communities: [
      community({}),
      community({
        id: RUN,
        name: 'Canal Run',
        kind: 'Run crew',
        tag: 'Running',
        whatsapp: null,
        slug: 'canal-run',
      }),
    ],
    community_roles: [
      {
        community_id: ROOM,
        user_id: OTHER,
        role: 'organiser',
        display_name: 'Zara Iqbal',
        created_at: '2026-12-01',
      },
    ],
    community_members: [{ community_id: ROOM, user_id: OTHER }],
    community_followers: [],
    community_alerts: [],
    events: [event({}), event({ id: LATER, starts_at: hours(400), ends_at: hours(402) })],
    event_rsvps: [{ event_id: EVENT, user_id: OTHER, status: 'going' }],
    users: [
      { id: ME, display_name: 'Ayesha Khan', show_name: false, show_name_asked: false },
      { id: OTHER, display_name: 'Zara Iqbal', show_name: true, show_name_asked: true },
    ],
    cafes: [
      {
        id: CAFE,
        name: 'Grove Coffee',
        area: 'Gulberg III',
        city: 'Lahore',
        brand_id: BRAND,
        location: { type: 'Point', coordinates: [74.35, 31.51] },
      },
    ],
    cards: [],
  };
});

const data = () => communitiesData();
const settle = () => act(async () => new Promise((done) => setTimeout(done, 20)));
async function show(Screen: () => React.ReactElement | null, params: Record<string, string> = {}) {
  mockParams = params;
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}
async function tapButton(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}

describe('asking for a community (12.17 to 12.21)', () => {
  const input = {
    name: 'Chess Nights',
    kind: 'Games',
    about: 'We play.',
    link: 'instagram.com/example',
    people: '10 to 30',
    often: 'Every week',
  };
  const answer = {
    id: id(9),
    status: 'waiting',
    ...input,
    sent_at: '2026-12-20T09:00:00Z',
    answer_by: '2026-12-27T09:00:00Z',
    answered_at: null,
    reason: null,
    can_send_again: false,
    community_id: null,
  };

  it('reads the request beside the rest of the tab', async () => {
    asked = answer;
    expect(await data().communityRequest()).toMatchObject({
      status: 'waiting',
      name: 'Chess Nights',
      answerBy: '2026-12-27T09:00:00Z',
      canSendAgain: false,
    });
    await show(CommunitiesScreen);
    expect(screen.getByTestId('community-waiting')).toBeOnTheScreen();
    expect(screen.queryByTestId('submit-community')).toBeNull();
  });

  it('offers the + to someone with no request, and names a refusal', async () => {
    await show(CommunitiesScreen);
    expect(screen.getByTestId('submit-community')).toBeOnTheScreen();
    expect(await data().sendCommunityRequest(input)).toEqual({ ok: true });
    expect(await data().withdrawCommunityRequest()).toEqual({ ok: true });
    expect(sentRequests).toEqual([
      ['submit_community_request', expect.objectContaining({ p_name: 'Chess Nights' })],
      ['withdraw_community_request', undefined],
    ]);
    refuse = 'CF060';
    expect(await data().sendCommunityRequest(input)).toEqual({ ok: false, reason: 'name_taken' });
  });

  it('lands the organiser of one on its page, with what waits on the tab after it', async () => {
    tables.community_roles!.push({
      community_id: ROOM,
      user_id: ME,
      role: 'co-host',
      display_name: 'Ayesha Khan',
      created_at: '2026-12-02',
    });
    tables.events!.push(event({ id: id(9), status: 'requested', pending: 0 }));
    expect(await data().tab()).toMatchObject({
      mine: [],
      managed: [{ community: { name: 'Reading Room' } }],
      discover: [{ community: { name: 'Canal Run' } }],
    });
    expect(await data().managedNeeds([ROOM])).toEqual({
      [ROOM]: { kind: 'cafe', cafe: 'Grove Coffee' },
    });
    await show(CommunitiesScreen);
    expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
    await tapButton('View all communities');
    expect(screen.getByTestId(`managed-${ROOM}`)).toBeOnTheScreen();
    expect(screen.getByText('Grove Coffee has not answered yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('submit-community')).toBeNull();
    await act(async () => forgetAllCommunities());
  });
});

describe('the reads', () => {
  it('lists every community, mine first by next event, with the next event on top', async () => {
    // Also for somebody who has joined nothing.
    expect(await data().tab()).toMatchObject({
      top: { id: EVENT },
      week: [],
      mine: [],
      discover: [{ community: { name: 'Canal Run' } }, { community: { name: 'Reading Room' } }],
    });
    tables.community_members!.push(
      { community_id: ROOM, user_id: ME },
      { community_id: RUN, user_id: ME },
    );
    const tab = await data().tab();
    expect(tab!.mine.map((r) => r.community.name)).toEqual(['Reading Room', 'Canal Run']);
    expect(tab!.mine[0]!.next).toMatchObject({ id: EVENT, going: 1, placesLeft: 3 });
    // The one on top is not there twice, and the event in more than a week is not in the week.
    expect(tab!.top!.id).toBe(EVENT);
    expect(tab!.week).toEqual([]);
    expect(tab!.discover).toEqual([]);
  });

  it('shows an event I go to this week without being a member', async () => {
    tables.event_rsvps!.push({ event_id: EVENT, user_id: ME, status: 'going' });
    expect((await data().tab())!.top).toMatchObject({ id: EVENT, mine: { status: 'going' } });
  });

  it('reads a community, with nothing the server does not have', async () => {
    expect(await data().community(ROOM)).toMatchObject({
      community: {
        initials: 'RR',
        about: 'We read together.',
        photos: [
          { path: 'a.jpg', uri: 'https://pictures.test/a.jpg' },
          { path: 'b.jpg', uri: 'https://pictures.test/b.jpg' },
        ],
        mark: false,
      },
      organisers: [{ name: 'Zara Iqbal', role: 'organiser' }],
      members: 1,
      me: { kind: 'none', organiser: false },
      nextEvent: { id: EVENT },
      upcoming: [{ id: EVENT }, { id: LATER }],
      meetsAt: [],
      past: [],
      announcements: [],
    });
  });

  it('reads where it meets and what it held, for a person who may know', async () => {
    const at = eventItem(tables, tables.events![0]!).cafe as Row;
    const cafe = { ...at, rating: 4.4, reviews: 9 };
    more = {
      meets_at: [cafe],
      past: [{ id: id(9), title: 'Poems', starts_at: hours(-200), cafe, attended: 7 }],
    };
    meetAt = { [ROOM]: cafe };
    expect(await data().community(ROOM)).toMatchObject({
      meetsAt: [{ cafe: { name: 'Grove Coffee', lat: 31.51, rating: 4.4, reviews: 9 } }],
      past: [{ title: 'Poems', attended: 7, cafe: { name: 'Grove Coffee' } }],
    });
    const { discover } = (await data().tab())!;
    expect(discover.map((r) => r.meetsAt?.name ?? null)).toEqual([null, 'Grove Coffee']);
  });

  it('reads every mark in one go, and asks nobody who is signed out', async () => {
    tables.communities![0]!.mark = 'reading.jpg';
    expect(await data().marks()).toEqual({
      [ROOM]: { path: 'reading.jpg', uri: 'https://pictures.test/reading.jpg' },
    });
    mockUser = null;
    expect(await data().marks()).toBeNull();
  });

  it('opens an invite link signed out, and welcomes who joins from it once', async () => {
    mockUser = null;
    expect(await data().invite('reading-room')).toMatchObject({ id: ROOM, initials: 'RR' });
    expect(await data().invite('no-such-one')).toBeNull();
    expect(await data().joinFromInvite('reading-room')).toEqual({
      ok: false,
      reason: 'signed_out',
    });
    mockUser = ME;
    expect(await data().joinFromInvite('no-such-one')).toEqual({ ok: false, reason: 'not_found' });
    expect(await data().joinFromInvite('reading-room')).toEqual({ ok: true, communityId: ROOM });
    expect(await data().community(ROOM)).toMatchObject({ welcome: true, me: { kind: 'member' } });
    await data().welcomeShown(ROOM);
    // The same link again: they are in it already.
    expect(await data().joinFromInvite('reading-room')).toEqual({ ok: true, communityId: ROOM });
    expect((await data().community(ROOM))!.welcome).toBe(false);
  });

  it('reads an event: who shows their name, the count of the rest, and my card', async () => {
    tables.event_rsvps!.push({ event_id: EVENT, user_id: ME, status: 'going' });
    tables.cards!.push({ user_id: ME, brand_id: BRAND, punches: 2 });
    expect(await data().event(EVENT)).toMatchObject({
      going: 2,
      capacity: 4,
      placesLeft: 2,
      button: { kind: 'youAreGoing' },
      shown: [{ name: 'Zara Iqbal', initials: 'ZI' }],
      hiddenGoing: 1,
      askName: true,
      myNameShown: false,
      attended: null,
      cafeDetails: { name: 'Grove Coffee', punches: 2 },
    });
    await data().answerNameAsk(true);
    const page = wholeEvent(await data().event(EVENT));
    expect(page.shown.map((p) => p.id)).toEqual([ME, OTHER]);
    expect(page).toMatchObject({ hiddenGoing: 0, askName: false, myNameShown: true });
  });

  it('answers null for an unknown id, a café that is not live, and nobody signed in', async () => {
    expect(await data().event('margin-notes')).toBeNull();
    expect(await data().community(id(9))).toBeNull();
    tables.cafes = [];
    expect(await data().event(EVENT)).toBeNull();
    mockUser = null;
    expect(await data().tab()).toBeNull();
    expect(await data().join(ROOM)).toEqual({ ok: false, reason: 'signed_out' });
  });

  it('throws with no network, so a screen shows its error', async () => {
    offline = true;
    await expect(data().tab()).rejects.toBeTruthy();
    await expect(data().event(EVENT)).rejects.toBeTruthy();
  });

  it('knows the phase from the status and the times', () => {
    const at = (from: number, to: number, status = 'confirmed') =>
      phaseOf({ status: status as never, starts_at: hours(from), ends_at: hours(to) }, new Date());
    expect(at(0.2, 2)).toBe('upcoming');
    expect(at(-1, 1)).toBe('now');
    expect(at(-3, -1)).toBe('over');
    expect(at(1, 2, 'cancelled')).toBe('cancelled');
    expect(at(1, 2, 'done')).toBe('over');
  });
});

describe('the writes', () => {
  it('joins and leaves, twice without harm, and tells the screens', async () => {
    const changed = jest.fn();
    const stop = dataSource().watch(['account'], changed);
    expect(await data().join(ROOM)).toEqual({ ok: true });
    expect(await data().join(ROOM)).toEqual({ ok: true });
    expect((await data().community(ROOM))!).toMatchObject({ members: 2, me: { kind: 'member' } });
    expect(await data().leave(ROOM)).toEqual({ ok: true });
    expect(await data().leave(ROOM)).toEqual({ ok: true });
    expect((await data().community(ROOM))!.me.kind).toBe('none');
    expect(changed).toHaveBeenCalledTimes(4);
    offline = true;
    expect(await data().join(ROOM)).toEqual({ ok: false, reason: 'not_saved' });
    expect(changed).toHaveBeenCalledTimes(4);
    stop();
  });

  it('follows, chooses what it hears and stops, for this community alone', async () => {
    expect(await data().setAlerts(ROOM, { events: false })).toEqual({
      ok: false,
      reason: 'not_in',
    });
    expect(await data().follow(ROOM)).toEqual({ ok: true });
    expect((await data().community(ROOM))!).toMatchObject({
      members: 1,
      me: { kind: 'follower', alerts: { events: true, announcements: true } },
    });
    expect((await data().tab())!.mine.map((r) => [r.community.id, r.me])).toEqual([
      [ROOM, 'follower'],
    ]);
    expect(await data().setAlerts(ROOM, { events: false })).toEqual({ ok: true });
    expect((await data().settings(ROOM))!.me.alerts).toEqual({
      events: false,
      announcements: true,
    });
    expect((await data().settings(RUN))!.me.kind).toBe('none');
    expect(await data().leave(ROOM)).toEqual({ ok: true });
    expect((await data().settings(ROOM))!.me).toMatchObject({
      kind: 'none',
      alerts: { events: false, announcements: false },
    });
    refuse = 'P0002';
    expect(await data().follow(ROOM)).toEqual({ ok: false, reason: 'not_found' });
  });

  it('does not let an organiser leave', async () => {
    mockUser = OTHER;
    expect(await data().leave(ROOM)).toEqual({ ok: false, reason: 'organiser' });
  });

  it('goes and cancels, with the reason of a refusal', async () => {
    expect(await data().rsvp(EVENT)).toEqual({ ok: true, status: 'going', position: null });
    expect(wholeEvent(await data().event(EVENT)).mine.status).toBe('going');
    expect(await data().cancelRsvp(EVENT)).toEqual({ ok: true });
    for (const [code, reason] of [
      ['CF011', 'not_open'],
      ['CF012', 'started'],
      ['CF013', 'full'],
      ['P0002', 'not_found'],
      ['42501', 'signed_out'],
      ['XX000', 'not_saved'],
    ] as const) {
      refuse = code;
      expect(await data().rsvp(EVENT)).toEqual({ ok: false, reason });
    }
    refuse = 'CF014';
    expect(await data().cancelRsvp(EVENT)).toEqual({ ok: false, reason: 'not_going' });
  });

  it('reports a community and an event, and changes nothing on screen', async () => {
    const changed = jest.fn();
    const stop = dataSource().watch(['account'], changed);
    const community = await data().reportTarget('community', ROOM);
    expect(community).toMatchObject({ kind: 'community', id: ROOM });
    expect(community!.name).toBe(community!.community);
    expect(await data().reportTarget('event', EVENT)).toMatchObject({
      kind: 'event',
      id: EVENT,
      community: community!.name,
    });
    expect(await data().reportTarget('event', id(9))).toBeNull();
    expect(await data().reportTarget('community', 'margin-notes')).toBeNull();

    expect(
      await data().report({ kind: 'community', id: ROOM }, 'Selling or spam', 'A note'),
    ).toEqual({ ok: true });
    expect(await data().report({ kind: 'event', id: EVENT }, 'Something else', '')).toEqual({
      ok: true,
    });
    expect(sentReports).toEqual([
      ['report_community', { p_community_id: ROOM, p_reason: 'Selling or spam', p_note: 'A note' }],
      ['report_event', { p_event_id: EVENT, p_reason: 'Something else', p_note: '' }],
    ]);
    expect(changed).not.toHaveBeenCalled();
    stop();

    const again = () => data().report({ kind: 'event', id: EVENT }, 'Something else', '');
    refuse = 'CF122';
    expect(await again()).toEqual({ ok: false, reason: 'day' });
    refuse = 'P0002';
    expect(await again()).toEqual({ ok: false, reason: 'not_found' });
    offline = true;
    expect(await again()).toEqual({ ok: false, reason: 'not_saved' });
    mockUser = null;
    expect(await again()).toEqual({ ok: false, reason: 'signed_out' });
  });

  it('keeps one answer about my name for every community', async () => {
    await data().setShowName(true);
    expect((await data().settings(RUN))!.me.showName).toBe(true);
    await data().setShowName(false);
    expect((await data().settings(ROOM))!.me.showName).toBe(false);
    expect(tables.users![0]).toMatchObject({ show_name: false, show_name_asked: true });
  });
});

describe('the screens', () => {
  it('the tab opens a community, with the bell in its bar', async () => {
    await show(CommunitiesScreen);
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    // The live map has the events too, since live/explore.ts reads them.
    expect(screen.getByText('Join one and its events show here and on the map.')).toBeOnTheScreen();
    await tap('chip-Running');
    expect(screen.queryByTestId(`discover-${ROOM}`)).toBeNull();
    await tap(`discover-${RUN}`);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/[id]',
      params: { id: RUN },
    });
  });

  it('asks to sign in where nobody is signed in', async () => {
    mockUser = null;
    await show(CommunitiesScreen);
    expect(screen.getByTestId('communities-sign-in')).toBeOnTheScreen();
    await show(EventScreen, { id: EVENT });
    await tapButton('Sign in');
    expect(mockRouter.push).toHaveBeenCalledWith(
      `/sign-in?next=${encodeURIComponent(`/communities/event/${EVENT}`)}`,
    );
  });

  it('a community has Join, Follow and WhatsApp, and no word of a push', async () => {
    await show(CommunityScreen, { id: ROOM });
    expect(screen.getByTestId('whatsapp')).toBeOnTheScreen();
    expect(screen.getAllByTestId('community-photo')).toHaveLength(2);
    for (const gone of ['alerts-change', 'organiser-tools']) {
      expect(screen.queryByTestId(gone)).toBeNull();
    }
    expect(screen.getByTestId('report-community')).toBeOnTheScreen();
    expect(screen.getByText(/Follow to see its events in your notifications/)).toBeOnTheScreen();
    await tap('follow');
    expect(screen.getByTestId('following')).toBeOnTheScreen();
    expect(screen.getByText(/1 member/)).toBeOnTheScreen();
    await tap('join');
    expect(screen.getByTestId('joined')).toBeOnTheScreen();
    expect(screen.queryByTestId('alerts-change')).toBeNull();
    expect(screen.getByText(/2 members/)).toBeOnTheScreen();
  });

  it('an organiser sees the chip and the tools, in the first version too', async () => {
    mockUser = OTHER;
    await show(CommunityScreen, { id: ROOM });
    expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
    expect(screen.getByTestId('organiser-tools')).toBeOnTheScreen();
  });

  it('settings have what it may tell you, the name and Leave', async () => {
    tables.community_members!.push({ community_id: ROOM, user_id: ME });
    await show(CommunitySettingsScreen, { id: ROOM });
    expect(screen.getByText('Only for Reading Room.')).toBeOnTheScreen();
    await tap('alerts-announcements');
    expect(tables.community_alerts).toEqual([
      { community_id: ROOM, user_id: ME, events: true, announcements: false },
    ]);
    expect(screen.getByText(/one answer for every community/)).toBeOnTheScreen();
    await tap('leave');
    await tap('leave-confirm');
    expect(mockRouter.back).toHaveBeenCalled();
    expect(tables.community_members).toHaveLength(1);
  });

  it('somebody who is not in it has a name to show there and nothing to leave', async () => {
    await show(CommunitySettingsScreen, { id: ROOM });
    expect(screen.getByTestId('show-name')).toBeOnTheScreen();
    expect(screen.queryByTestId('alerts-events')).toBeNull();
    expect(screen.queryByTestId('leave')).toBeNull();
  });

  it('Going asks about the name once, then Cancel gives the place back', async () => {
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText('1 of 4 going · open to all')).toBeOnTheScreen();
    expect(screen.getByTestId('report-event')).toBeOnTheScreen();
    expect(screen.getByTestId('event-cafe')).toBeOnTheScreen();
    await tapButton('Going');
    expect(screen.getByTestId('name-ask')).toBeOnTheScreen();
    await tap('name-hide');
    expect(screen.getByText('You are going')).toBeOnTheScreen();
    await tapButton('Cancel');
    await tapButton('Going');
    expect(screen.queryByTestId('name-ask')).toBeNull();
  });

  it('a full event offers the waitlist', async () => {
    tables.events![0]!.capacity = 1;
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText('1 of 1 going · waitlist open')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Join waitlist' })).toBeOnTheScreen();
  });

  it('says why Going was refused, and with no network keeps the page', async () => {
    await show(EventScreen, { id: EVENT });
    refuse = 'CF013';
    await tapButton('Going');
    expect(screen.getByText('This event is full.')).toBeOnTheScreen();
    refuse = null;
    offline = true;
    await tapButton('Going');
    expect(
      screen.getByText('Could not save. Check your connection and try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('event-button')).toBeOnTheScreen();
  });

  it('follows an event that was cancelled under the person', async () => {
    await show(EventScreen, { id: EVENT });
    tables.events![0]!.status = 'cancelled';
    refuse = 'CF011';
    await tapButton('Going');
    expect(screen.getByText('This event is not open any more.')).toBeOnTheScreen();
    expect(screen.getByText('Event cancelled')).toBeOnTheScreen();
    expect(screen.getByText('Nothing else is needed from you.')).toBeOnTheScreen();
  });

  it('on now says how to get there, and that the person is checked in after the scan', async () => {
    Object.assign(tables.events![0]!, { starts_at: hours(-1), ends_at: hours(1) });
    tables.event_rsvps!.push({ event_id: EVENT, user_id: ME, status: 'going' });
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText(/^On now, until/)).toBeOnTheScreen();
    expect(screen.getByText('2 going')).toBeOnTheScreen();
    // Where the phone is is not known here.
    expect(screen.getByTestId('route')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Check in|Cancel|Walk in/ })).toBeNull();
    after = { here: { xp: 30 } };
    await show(EventScreen, { id: EVENT });
    expect(screen.getByTestId('checked-in')).toBeOnTheScreen();
  });

  it('over says how many came, the XP, and what is next', async () => {
    Object.assign(tables.events![0]!, { starts_at: hours(-3), ends_at: hours(-1) });
    tables.event_rsvps!.push({ event_id: EVENT, user_id: ME, status: 'going' });
    after = {
      here: { xp: 30 },
      attended: 2,
      staff: false,
      next: eventItem(tables, tables.events![1]!),
    };
    expect(await data().event(EVENT)).toMatchObject({
      attended: 2,
      myAttendance: { xp: 30, noXp: null },
      missed: false,
      next: { id: LATER },
    });
    await show(EventScreen, { id: EVENT });
    expect(screen.getByText('This event is over')).toBeOnTheScreen();
    expect(screen.getByText('2 people came')).toBeOnTheScreen();
    expect(screen.getByText('+30 XP')).toBeOnTheScreen();
    after = { here: { xp: 0 }, attended: 2, staff: true, next: null };
    expect(await data().event(EVENT)).toMatchObject({ myAttendance: { xp: 0, noXp: 'staff' } });
  });

  it('over and not scanned says so, and offers no help while there is nobody to write to', async () => {
    Object.assign(tables.events![0]!, { starts_at: hours(-3), ends_at: hours(-1) });
    tables.event_rsvps!.push({ event_id: EVENT, user_id: ME, status: 'going' });
    await show(EventScreen, { id: EVENT });
    expect(screen.getByTestId('missed')).toBeOnTheScreen();
    expect(screen.queryByText(/tell us/)).toBeNull();
    expect(screen.queryByTestId('missed-help')).toBeNull();
    // Nobody was scanned at it, so nothing is said of how many came.
    expect(screen.queryByText(/came/)).toBeNull();
  });
});
