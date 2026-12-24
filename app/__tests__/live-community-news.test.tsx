// C6, second half: announcements and editing a community's page on the server's functions, through
// the live source and the real screens. The stand-in answers each function with what the server
// would; its rules are tested in supabase/tests. The community board is in live-leaderboard.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import AnnounceScreen from '../src/app/organiser/[communityId]/announce';
import EditPageScreen from '../src/app/organiser/[communityId]/edit';
import ManageEventScreen from '../src/app/organiser/[communityId]/event/[eventId]';
import PostedScreen from '../src/app/organiser/[communityId]/posted';
import { communitiesData, dataSource } from '../src/data';
import { selected, type InnerFilter } from '../testing/embeds';

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const mockMe = id(1);
const CAFE = id(3);
const ROOM = id(5);
const EVENT = id(7);
const NEWS = id(8);

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: unknown };
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const midnight = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString();
};
const ok = (data: unknown): Answer => ({ data, error: null });
const no = (code: string, details: string | null = null): Answer => ({
  data: null,
  error: { code, details, message: 'refused' },
});

let tables: Record<string, Row[]>;
let answers: Record<string, (args: Row) => Answer>;
/** Every request, in order, and those made before the first answer. */
let requests: string[];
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
    maybeSingle: async () => {
      requests.push(table);
      return ok((run().data as Row[])[0] ?? null);
    },
    then: (resolve: (value: unknown) => unknown) => {
      requests.push(table);
      return Promise.resolve(run()).then(resolve);
    },
  };
  for (const same of ['gt', 'order']) query[same] = () => query;
  return query;
}
async function mockRpc(name: string, args: Row = {}): Promise<Answer> {
  requests.push(name);
  // As it is sent: what is undefined is left out.
  calls.push([name, JSON.parse(JSON.stringify(args)) as Row]);
  return answers[name]?.(args) ?? ok([]);
}

const mockInvoke = jest.fn();
jest.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://pictures.test/${path}` })),
        }),
      }),
    },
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

const news = (over: Row = {}): Row => ({
  id: NEWS,
  author: 'Omar Siddiqui',
  role: 'co-host',
  at: '2026-12-20T09:00:00Z',
  text: 'Bring a poem you like.',
  event_id: EVENT,
  ...over,
});
const event = (over: Row = {}): Row => ({
  id: EVENT,
  title: 'First chapters',
  description: 'Bring a book.',
  cafe_id: CAFE,
  starts_at: hours(48),
  ends_at: hours(50),
  capacity: 20,
  going: 3,
  places_left: 17,
  audience: 'open',
  repeat: 'none',
  state: 'confirmed',
  pending: 0,
  waitlist: 0,
  attended: 0,
  locked: false,
  answer_by: hours(24),
  decline_reason: null,
  change: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  requests = [];
  calls = [];
  tables = {
    communities: [
      {
        id: ROOM,
        name: 'Reading Room',
        kind: 'Book circle',
        area: 'Gulberg III',
        often: 'Every Thursday',
        about: 'We read together.',
        whatsapp: 'https://chat.whatsapp.com/AbCdEfGhIjKl',
        photos: ['a.jpg', 'b.jpg'],
        mark: null,
        slug: 'reading-room',
        member_count: 12,
      },
    ],
    community_roles: [
      { community_id: ROOM, user_id: mockMe, role: 'organiser', display_name: 'Ayesha Khan' },
    ],
    community_members: [{ community_id: ROOM, user_id: mockMe }],
    community_followers: [],
    community_alerts: [],
    users: [{ id: mockMe, show_name: false, show_name_asked: true }],
  };
  answers = {
    organiser_events: () => ok([event()]),
    announcement_reach: () => ok({ members: 12, followers: 0, next_at: null, events: [] }),
    community_announcements: () => ok([news()]),
    post_announcement: () => ok({ id: NEWS, members: 12, followers: 0 }),
    delete_announcement: () => ok(true),
    save_community_page: () => ok({}),
    community_more: () => ok({ meets_at: [], past: [] }),
  };
});

const data = () => communitiesData();
const settle = () => act(async () => new Promise((done) => setTimeout(done, 30)));
async function show(
  Screen: () => React.ReactElement | null,
  params: Record<string, string> = { communityId: ROOM },
) {
  mockParams = params;
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}

describe('the page', () => {
  it('shows its announcements, asked for beside its other first reads', async () => {
    await show(CommunityScreen, { id: ROOM });
    expect(screen.getByText('Bring a poem you like.')).toBeOnTheScreen();
    expect(screen.getByText('Omar Siddiqui, co-host · 20 Dec')).toBeOnTheScreen();
    expect([...requests].sort()).toEqual([
      // With who runs it and the person's own membership inside it.
      'communities',
      'community_announcements',
      'community_events',
      'community_more',
      // Only for an organiser whose page has no event, About or mark: is it just approved (13.13)?
      'my_community_request',
      'users',
    ]);
    expect((await data().community(ROOM))!.announcements).toMatchObject([
      { role: 'cohost', eventId: EVENT },
    ]);
  });

  it('names nobody who no longer organises it', async () => {
    answers.community_announcements = () =>
      ok([{ ...news(), author: 'An organiser', role: 'organiser' }]);
    await show(CommunityScreen, { id: ROOM });
    expect(screen.getByText('An organiser · 20 Dec')).toBeOnTheScreen();
  });

  it('has no Announcements part when there are none, and fails as a whole', async () => {
    answers.community_announcements = () => ok([]);
    await show(CommunityScreen, { id: ROOM });
    expect(screen.queryByText('Announcements')).toBeNull();
    answers.community_announcements = () => no('XX000');
    await expect(data().community(ROOM)).rejects.toBeTruthy();
  });
});

describe('an announcement', () => {
  it('goes out with the event it links to, and promises no push', async () => {
    await show(AnnounceScreen, { communityId: ROOM, eventId: EVENT });
    expect(
      screen.getByText('It stays on your page, where your 12 members can read it.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/follower|push|alerts/)).toBeNull();
    await fireEvent.changeText(screen.getByTestId('announce-text'), 'Come early.');
    await tap('announce-post');
    expect(called('post_announcement')).toEqual([
      { p_community_id: ROOM, p_text: 'Come early.', p_event_id: EVENT },
    ]);
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/posted',
      params: { communityId: ROOM, id: NEWS },
    });
  });

  it('is one a day: off when posted today, and the words when someone was quicker', async () => {
    await show(AnnounceScreen);
    await fireEvent.changeText(screen.getByTestId('announce-text'), 'Come early.');
    answers.post_announcement = () => no('CF040', 'one_a_day');
    answers.announcement_reach = () =>
      ok({ members: 12, followers: 0, next_at: midnight(), events: [] });
    await tap('announce-post');
    expect(
      screen.getByText('One announcement a day. You can post again tomorrow.'),
    ).toBeOnTheScreen();
    // The screen read again, kept what was typed, and the button says when.
    expect(screen.getByDisplayValue('Come early.')).toBeOnTheScreen();
    expect(screen.getByText('You can post again tomorrow')).toBeOnTheScreen();
    expect(screen.getByTestId('announce-one-a-day')).toBeOnTheScreen();
  });

  it('about a changed or cancelled event goes out when the day’s is used', async () => {
    const OFF = id(9);
    answers.organiser_events = () => ok([event(), event({ id: OFF, state: 'cancelled' })]);
    answers.announcement_reach = () =>
      ok({
        members: 12,
        followers: 0,
        next_at: midnight(),
        events: [{ id: OFF, what: 'cancelled' }],
      });
    // The event nothing happened to: closed until tomorrow.
    await show(AnnounceScreen, { communityId: ROOM, eventId: EVENT, draft: 'It is off.' });
    expect(screen.getByText('You can post again tomorrow')).toBeOnTheScreen();
    await tap('announce-unlink');
    expect(screen.getByTestId('announce-post')).toBeDisabled();
    await tap('announce-link');
    expect(screen.queryByTestId(`announce-pick-${EVENT}`)).toBeNull();
    expect(screen.getByText(/ · Cancelled$/)).toBeOnTheScreen();
    await tap(`announce-pick-${OFF}`);
    expect(screen.queryByTestId('announce-one-a-day')).toBeNull();
    await tap('announce-post');
    expect(called('post_announcement')).toEqual([
      { p_community_id: ROOM, p_text: 'It is off.', p_event_id: OFF },
    ]);
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/posted',
      params: { communityId: ROOM, id: NEWS, counts: '0' },
    });
    await screen.unmount();

    // It was not the day's, so deleting it says nothing about today.
    await show(PostedScreen, { communityId: ROOM, id: NEWS, counts: '0' });
    await tap('posted-delete');
    expect(screen.getByText('It comes off your page.')).toBeOnTheScreen();
  });

  it('says every refusal in the screens’ words', async () => {
    const reasons: unknown[] = [];
    for (const [code, word] of [
      ['22023', 'length'],
      ['22023', 'event'],
      ['42501', 'not_organiser'],
      ['42501', 'signed_out'],
      ['', null],
    ] as const) {
      answers.post_announcement = () => no(code, word);
      const done = await data().announce(ROOM, 'x', null);
      reasons.push(!done.ok && done.reason);
    }
    expect(reasons).toEqual(['length', 'event', 'not_organiser', 'signed_out', 'not_saved']);
    expect(called('post_announcement')[0]).toEqual({ p_community_id: ROOM, p_text: 'x' });
  });

  it('comes off the page again, without a word about a push', async () => {
    await show(PostedScreen, { communityId: ROOM, id: NEWS });
    expect(screen.getByText('It is on your page now.')).toBeOnTheScreen();
    await tap('posted-delete');
    expect(
      screen.getByText('It comes off your page. It still counts as your announcement for today.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/push/)).toBeNull();
    await tap('delete-confirm');
    expect(called('delete_announcement')).toEqual([{ p_announcement_id: NEWS }]);
    expect(screen.getByText('Announcement deleted')).toBeOnTheScreen();
    expect(screen.queryByText(/push/)).toBeNull();
  });

  it('is deleted when it is off the page already, and not when the server says no', async () => {
    answers.delete_announcement = () => no('P0002', 'not_found');
    expect(await data().deleteAnnouncement(NEWS)).toEqual({ ok: true });
    answers.delete_announcement = () => no('42501', 'not_organiser');
    expect(await data().deleteAnnouncement(NEWS)).toEqual({ ok: false, reason: 'not_organiser' });
  });

  it('is offered for an event the café accepted, and not before', async () => {
    await show(ManageEventScreen, { communityId: ROOM, eventId: EVENT });
    expect(screen.getByText('An announcement on your page')).toBeOnTheScreen();
    expect(screen.getByTestId('manage-qr')).toBeOnTheScreen();
    await tap('manage-announce');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/organiser/[communityId]/announce',
      params: { communityId: ROOM, eventId: EVENT },
    });
    await screen.unmount();
    answers.organiser_events = () => ok([event({ state: 'requested' })]);
    await show(ManageEventScreen, { communityId: ROOM, eventId: EVENT });
    expect(screen.queryByTestId('manage-announce')).toBeNull();
  });
});

describe('Edit page', () => {
  it('saves the words, and says nothing of pictures that were not touched', async () => {
    await show(EditPageScreen);
    await fireEvent.changeText(screen.getByTestId('edit-about'), 'We read aloud. ');
    await fireEvent.changeText(screen.getByTestId('edit-whatsapp'), '');
    await tap('edit-save');
    expect(called('save_community_page')).toEqual([
      {
        p_community_id: ROOM,
        p_kind: 'Book circle',
        p_about: 'We read aloud.',
        // Empty, not left out: the link goes.
        p_whatsapp: '',
      },
    ]);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('leaves alone what is not given', async () => {
    await data().editPage(ROOM, { kind: 'Poetry nights' });
    expect(called('save_community_page')).toEqual([
      { p_community_id: ROOM, p_kind: 'Poetry nights' },
    ]);
  });

  it('puts the photos in another order and takes one off', async () => {
    await show(EditPageScreen);
    expect(screen.queryByTestId('edit-photo-invented')).toBeNull();
    await tap('edit-photo-0');
    expect(screen.getByText('Photo 1 of 2')).toBeOnTheScreen();
    expect(screen.queryByTestId('photo-earlier')).toBeNull();
    await tap('photo-later');
    expect(screen.getByText('Photo 2 of 2')).toBeOnTheScreen();
    await tap('photo-done');
    await tap('edit-save');
    expect(called('save_community_page')[0]).toMatchObject({
      p_photos: ['b.jpg', 'a.jpg'],
      p_had: ['a.jpg', 'b.jpg'],
    });
    await tap('edit-photo-1');
    await tap('photo-remove');
    expect(screen.getByText('1 of 6')).toBeOnTheScreen();
    await tap('edit-save');
    expect(called('save_community_page')[1]).toMatchObject({
      p_photos: ['b.jpg'],
      p_had: ['a.jpg', 'b.jpg'],
    });
  });

  it('sends a new photo and the mark first, then saves the page with their paths', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const page = {
      photos: [
        { path: 'a.jpg', uri: null },
        { path: null, uri: 'file:///new.jpg', bytes },
      ],
      had: ['a.jpg', 'b.jpg'],
      mark: { uri: 'file:///mark.jpg', bytes },
    };
    mockInvoke
      .mockResolvedValueOnce({ data: { path: 'new' }, error: null })
      .mockResolvedValueOnce({ data: { path: 'mark' }, error: null });
    answers.save_community_page = () => ({
      data: null,
      error: { message: 'Network request failed' },
    });
    expect(await data().editPage(ROOM, page)).toEqual({ ok: false, reason: 'not_saved' });
    expect(mockInvoke.mock.calls.map(([to]) => to)).toEqual([
      `community-photo?community=${ROOM}&kind=photo`,
      `community-photo?community=${ROOM}&kind=mark`,
    ]);
    // The files are there already: the next try sends the page only.
    answers.save_community_page = () => ok({});
    expect(await data().editPage(ROOM, page)).toEqual({ ok: true });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(called('save_community_page')[1]).toEqual({
      p_community_id: ROOM,
      p_photos: ['a.jpg', 'new'],
      p_had: ['a.jpg', 'b.jpg'],
      p_mark: 'mark',
    });
    await data().editPage(ROOM, { mark: null });
    expect(called('save_community_page')[2]).toEqual({ p_community_id: ROOM, p_mark: '' });
  });

  it('names what was wrong with a picture, and leaves the page as it was', async () => {
    const refused = (status: number, body: unknown) => ({
      data: null,
      error: { context: { status, json: async () => body } },
    });
    const mark = { uri: 'file:///mark.jpg', bytes: new Uint8Array([1]) };
    for (const [status, body, reason] of [
      [413, {}, 'too_big'],
      [415, {}, 'not_a_picture'],
      [422, { code: null, details: 'small' }, 'small'],
      [403, { code: '42501', details: 'not_organiser' }, 'not_organiser'],
      [500, {}, 'not_saved'],
    ] as const) {
      mockInvoke.mockResolvedValueOnce(refused(status, body));
      expect(await data().editPage(ROOM, { mark })).toEqual({ ok: false, reason });
    }
    expect(called('save_community_page')).toEqual([]);
    answers.save_community_page = () => no('CF210', 'changed');
    expect(await data().editPage(ROOM, { photos: [], had: ['a.jpg'] })).toEqual({
      ok: false,
      reason: 'changed',
    });
  });

  it('says what is wrong under the link, and keeps what was typed', async () => {
    await show(EditPageScreen);
    answers.save_community_page = () => no('22023', 'whatsapp');
    await fireEvent.changeText(screen.getByTestId('edit-whatsapp'), 'https://example.com');
    await tap('edit-save');
    expect(
      screen.getByText(
        'This is not a WhatsApp group link. It starts with https://chat.whatsapp.com/',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('https://example.com')).toBeOnTheScreen();
    answers.save_community_page = () => no('22023', 'kind');
    await tap('edit-save');
    expect(screen.getByText('Say what you are in two or three words.')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});

it('gives the organiser’s view its reach, and null to anyone else', async () => {
  const at = midnight();
  answers.announcement_reach = () => ok({ members: 12, followers: 0, next_at: at, events: [] });
  expect(await data().organiser(ROOM)).toMatchObject({
    reach: { members: 12, followers: 0 },
    nextAnnouncementAt: at,
  });
  answers.announcement_reach = () => no('42501', 'not_organiser');
  expect(await data().organiser(ROOM)).toBeNull();
});

it('tells every screen after a write, and not when nothing was saved', async () => {
  const changed = jest.fn();
  const stop = dataSource().watch(['account'], changed);
  await data().announce(ROOM, 'x', null);
  await data().deleteAnnouncement(NEWS);
  await data().editPage(ROOM, { about: 'x' });
  expect(changed).toHaveBeenCalledTimes(3);
  answers.save_community_page = () => no('');
  await data().editPage(ROOM, { about: 'x' });
  expect(changed).toHaveBeenCalledTimes(3);
  stop();
});
