// C5: challenges from the server, against a stand-in for its three functions.
import { liveChallenges, withChallenges } from '../src/data/live/challenges';
import { checkInVisitOf } from '../src/data/live/map';
import { forgetPositionForTests, liveSource } from '../src/data/live/source';
import { phonePosition, positionIfAllowed } from '../src/data/location';
import { emptySource, type DataSource } from '../src/data/source';
import { clock } from '../src/lib/dates';
import { hutTone } from '../src/lib/map/cafes';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-22T07:00:00Z'); // Tuesday noon in Lahore.

let mockUser: string | null;
let mockAnswers: Record<string, { data: unknown; error: unknown }>;
let mockVisits: { id: string; cafe_id: string; created_at: string; undone_at: string | null }[];
const mockRpc = jest.fn(async (name: string, _args: unknown) => mockAnswers[name]);

// Tables answer empty, but for the person's one card and their visits.
jest.mock('../src/lib/supabase', () => {
  const from = (table: string) => {
    const data = () =>
      table === 'visits'
        ? mockVisits
        : table === 'cards'
          ? [{ brand_id: 'b-1', punches: 1, created_at: '2026-12-01T05:00:00Z' }]
          : [];
    const query: Record<string, unknown> = {
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: data(), error: null }).then(resolve),
    };
    for (const step of ['select', 'eq', 'gt', 'is', 'in', 'order', 'limit'])
      query[step] = () => query;
    return query;
  };
  return {
    getSupabase: () => ({
      from,
      rpc: (name: string, args: unknown) => mockRpc(name, args),
      auth: {
        getSession: async () => ({
          data: { session: mockUser ? { user: { id: mockUser } } : null },
        }),
      },
    }),
  };
});
jest.mock('../src/data/location', () => ({
  phonePosition: jest.fn(async () => null),
  positionIfAllowed: jest.fn(async () => null),
}));

const card = (over: Record<string, unknown> = {}) => ({
  id: ID,
  kind: 'neighbourhoods',
  title: 'Visit cafés in 3 neighbourhoods this month',
  short_title: 'Visit cafés in 3 neighbourhoods',
  xp: 150,
  done: 1,
  goal: 3,
  unit: 'neighbourhoods',
  unit_one: 'neighbourhood',
  completed_at: null,
  xp_paid: 0,
  starts_at: '2026-11-30T19:00:00Z',
  ends_at: '2026-12-31T19:00:00Z',
  ...over,
});
const paid = card({
  id: 'paid',
  kind: 'early',
  title: 'Check in before 9 am 2 times',
  short_title: 'Check in before 9 am 2 times',
  xp: 90,
  done: 2,
  goal: 2,
  unit: 'mornings',
  unit_one: 'morning',
  completed_at: '2026-12-14T03:12:00Z',
  xp_paid: 80,
});
const fresh = card({ id: 'fresh', kind: 'new_cafes', title: 'Try 4 cafés', done: 0, goal: 4 });
const list = (challenges: unknown[], xp_earned = 0) => ({
  season: '2026-12',
  city: 'Lahore',
  starts_at: '2026-11-30T19:00:00Z',
  ends_at: '2026-12-31T19:00:00Z',
  xp_earned,
  challenges,
});

const step = (n: number, name: string, area: string, at: string) => ({
  n,
  key: area,
  cafe_id: `s-${n}`,
  cafe_name: name,
  area,
  at,
});
const cafe = (id: string, area: string, lat: number, hours: unknown = {}) => ({
  id,
  name: `${id} Coffee`,
  short_name: id,
  area,
  city: 'Lahore',
  building: 'kiosk',
  paint: 'denim',
  lat,
  lon: 74.35,
  hours,
  slots: 6,
  punches: null,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
});
const counts = (id: string, yes = true) => ({
  cafe_id: id,
  name: id,
  area: '',
  done: !yes,
  counts: yes,
});
const everyDay = (range: [string, string]) =>
  Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [range]]));
const ok = (data: unknown) => ({ data, error: null });
const down = { data: null, error: { code: '57014', message: 'timed out' } };
const visit = (id: string, created_at: string, undone_at: string | null = null) => ({
  id,
  cafe_id: 'c-1',
  created_at,
  undone_at,
});

const cafesThatCount = () =>
  liveChallenges({
    client: () => ({ rpc: mockRpc }) as never,
    signedInUser: async () => mockUser,
    rows: (result) => {
      if (result.error) throw result.error;
      return result.data ?? [];
    },
    position: async () => null,
  }).cafes();

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  mockRpc.mockClear();
  forgetPositionForTests();
  mockUser = 'me';
  mockVisits = [visit('v-1', '2026-12-10T05:00:00Z'), visit('v-2', '2026-12-14T03:12:00Z')];
  mockAnswers = {
    my_challenges: ok(list([card(), fresh, paid], 80)),
    challenge_detail: ok(null),
    explore_cafes: ok([]),
    my_challenge_cafes: ok([]),
  };
});
afterEach(() => jest.useRealTimers());

it('knows nothing signed out, and asks the server nothing', async () => {
  mockUser = null;
  expect(await liveSource.season.challenges()).toBeNull();
  expect(await liveSource.season.challenge(ID)).toBeNull();
  expect(await liveSource.home()).toBeNull();
  expect((await cafesThatCount()).size).toBe(0);
  expect(mockRpc).not.toHaveBeenCalled();
});

it('gives an error to the screen, so it shows its error state', async () => {
  mockAnswers = {
    my_challenges: down,
    challenge_detail: down,
    explore_cafes: down,
    my_challenge_cafes: down,
  };
  await expect(liveSource.season.challenges()).rejects.toEqual(down.error);
  await expect(liveSource.season.challenge(ID)).rejects.toEqual(down.error);
  await expect(cafesThatCount()).rejects.toEqual(down.error);
  mockAnswers.challenge_detail = ok({ ...card(), steps: [], cafes: [] });
  await expect(liveSource.season.challenge(ID)).rejects.toEqual(down.error);
});

describe('the list (11.3)', () => {
  it('has the season, and no challenges when the team has made none', async () => {
    mockAnswers.my_challenges = ok(list([]));
    expect(await liveSource.season.challenges()).toEqual({
      id: '2026-12',
      month: 'December',
      challenges: [],
      xpEarned: 0,
    });
    expect(mockRpc).toHaveBeenCalledWith('my_challenges', { p_city: 'Lahore' });
  });

  it('keeps the order, progress and XP the server gives', async () => {
    const found = await liveSource.season.challenges();
    expect(found!.xpEarned).toBe(80);
    expect(found!.challenges.map((c) => c.id)).toEqual([ID, 'fresh', 'paid']);
    expect(found!.challenges[0]).toEqual({
      id: ID,
      title: 'Visit cafés in 3 neighbourhoods this month',
      shortTitle: 'Visit cafés in 3 neighbourhoods',
      xp: 150,
      done: 1,
      goal: 3,
      unit: 'neighbourhoods',
      unitOne: 'neighbourhood',
      completedAt: null,
      // Still 31 Dec in Lahore.
      endsAt: '2026-12-31T18:59:00.000Z',
    });
    // The XP that was paid, not what the challenge gives now.
    expect(found!.challenges[2]).toMatchObject({ xp: 80, completedAt: '2026-12-14T03:12:00Z' });
  });
});

describe('one challenge (11.4)', () => {
  const underWay = {
    ...card(),
    steps: [step(1, 'The Grove Coffee', 'Gulberg III', '2026-12-10T07:00:00Z')],
    cafes: [counts('Done', false), ...['Far', 'Near', 'Mid', 'Next'].map((id) => counts(id))],
  };
  const city = [
    cafe('Far', 'Model Town', 31.6),
    cafe('Mid', 'Cantt', 31.53, everyDay(['18:00', '02:00'])),
    cafe('Near', 'DHA', 31.51, everyDay(['08:00', '23:30'])),
    cafe('Next', 'DHA', 31.52, { wed: [['09:00', '17:00']] }),
    cafe('Done', 'Gulberg III', 31.5),
  ];

  it('is null for an id that is not the server kind, or one the server does not know', async () => {
    expect(await liveSource.season.challenge('early-bird')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(await liveSource.season.challenge(ID)).toBeNull();
  });

  it('shows the steps made, the nearest left and the nearest cafés that count', async () => {
    const here = { lat: 31.5, lon: 74.35 };
    // The first read of a launch asks the phone; later ones only look.
    jest.mocked(phonePosition).mockResolvedValue(here);
    jest.mocked(positionIfAllowed).mockResolvedValue(here);
    mockAnswers.challenge_detail = ok(underWay);
    mockAnswers.explore_cafes = ok(city);
    const detail = await liveSource.season.challenge(ID);
    expect(detail!.challenge).toMatchObject({ done: 1, goal: 3, completedAt: null });
    expect(detail!.steps).toEqual([
      { label: 'Gulberg III', earned: 'Grove · 10 Dec' },
      { label: 'DHA', earned: null },
      { label: 'Cantt', earned: null },
    ]);
    // Far is nearer than nothing, but its neighbourhood is not one of the two listed.
    expect(detail!.cafes.map((c) => c.cafe.id)).toEqual(['Near', 'Next', 'Mid']);
    expect(detail!.cafes[0]).toMatchObject({
      cafe: { opens: 480, closes: 1410, challenge: true, look: { building: 'kiosk' } },
      walkMinutes: expect.any(Number),
      onMap: true,
    });
    expect(detail!.cafes[0]!.cafe.walkMinutes).toBe(detail!.cafes[0]!.walkMinutes);
    // Closed today: closed by the app's rule, with the next opening.
    expect(detail!.cafes[1]!.cafe).toMatchObject({ opens: 540, closes: 540 });
    expect(detail!.cafes[2]!.cafe).toMatchObject({ opens: 1080, closes: 1560 });
  });

  it('lists by name with location off', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValue(null);
    jest.mocked(phonePosition).mockResolvedValue(null);
    mockAnswers.challenge_detail = ok({ ...underWay, kind: 'new_cafes', goal: 3 });
    mockAnswers.explore_cafes = ok(city);
    const detail = await liveSource.season.challenge(ID);
    expect(detail!.cafes.map((c) => c.cafe.id)).toEqual(['Far', 'Mid', 'Near']);
    expect(detail!.cafes[0]!.walkMinutes).toBeNull();
    expect(detail!.steps).toEqual([
      { label: 'The Grove Coffee', earned: 'Gulberg III · 10 Dec' },
      { label: 'A café you have not visited', earned: null },
      { label: 'A café you have not visited', earned: null },
    ]);
  });

  it('shows a finished one with the XP paid and no cafés', async () => {
    const at = '2026-12-14T03:12:00Z';
    mockAnswers.challenge_detail = ok({
      ...paid,
      steps: [step(1, 'Grove Coffee', 'DHA', at), step(2, 'Grove Coffee', 'DHA', at)],
      cafes: [],
    });
    const detail = await liveSource.season.challenge(ID);
    expect(detail).toMatchObject({ challenge: { xp: 80, completedAt: at }, cafes: [] });
    expect(detail!.steps).toHaveLength(2);
    expect(detail!.steps[0]!.earned).toBe(`Grove · ${clock(new Date(at))}`);
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it('is null once it ended unfinished', async () => {
    mockAnswers.challenge_detail = ok({ ...underWay, ends_at: '2026-12-20T19:00:00Z' });
    expect(await liveSource.season.challenge(ID)).toBeNull();
  });
});

describe('Home', () => {
  it('shows the one furthest along, and how many there are', async () => {
    expect(await liveSource.home()).toMatchObject({
      challenge: { id: ID, xp: 150, done: 1, goal: 3, unit: 'neighbourhoods' },
      challengeCount: 3,
      suggestion: null,
    });
  });

  it('offers one to start on the first day and with none under way', async () => {
    const offer = { challenge: null, challengeCount: 0, suggestion: { id: 'fresh', xp: 150 } };
    mockVisits = [visit('v-1', '2026-12-22T05:00:00Z'), visit('v-0', '2026-12-10T05:00:00Z', 'x')];
    expect(await liveSource.home()).toMatchObject(offer);
    mockVisits = [visit('v-1', '2026-12-10T05:00:00Z'), visit('v-2', '2026-12-14T03:12:00Z')];
    mockAnswers.my_challenges = ok(list([fresh, paid]));
    expect(await liveSource.home()).toMatchObject(offer);
  });

  it('leaves the section out with none to start, or when they cannot be read', async () => {
    const none = { challenge: null, challengeCount: 0, suggestion: null };
    mockAnswers.my_challenges = ok(list([paid]));
    expect(await liveSource.home()).toMatchObject(none);
    mockAnswers.my_challenges = down;
    expect(await liveSource.home()).toMatchObject(none);
  });
});

it('lands a challenge the visit finished in its XP, apart from the drinks', () => {
  const { xp } = checkInVisitOf({
    visit: { ...visit('v-9', NOW.toISOString()), drinks: 1, method: 'pass' },
    cafe: {
      id: 'c-1',
      name: 'Grove Coffee',
      area: 'DHA',
      city: 'Lahore',
      brand_id: 'b-1',
      building: 'kiosk',
      paint: 'denim',
    },
    brand: { id: 'b-1', name: 'Grove Coffee', card_slots: 6, reward_text: '1 free drink' },
    card: null,
    ledger: [],
    xp: [
      { season_id: 's', delta: 10, source: 'visit' },
      { season_id: 's', delta: 80, source: 'challenge' },
    ],
    seasonTotal: 140,
  });
  expect(xp).toEqual({ added: 90, fromDrinks: 10, seasonTotal: 140, ahead: null });
});

it('gives the cafés that count, each with its first challenge', async () => {
  mockAnswers.my_challenge_cafes = ok([
    { cafe_id: 'a', challenge_id: '1', short_title: 'First', steps_left: 1 },
    { cafe_id: 'b', challenge_id: '1', short_title: 'First', steps_left: 1 },
    { cafe_id: 'a', challenge_id: '2', short_title: 'Second', steps_left: 3 },
  ]);
  expect([...(await cafesThatCount())]).toEqual([
    ['a', 'First'],
    ['b', 'First'],
  ]);
});

it('marks the cafés that count on every café read; a card stays pink', async () => {
  const at = (id: string, punches: number | null) =>
    ({ id, name: id, punches, challenge: false }) as never;
  const cafes = [at(ID, null), at('b', 2), at('c', null)];
  const source: DataSource = {
    ...emptySource,
    explore: async () => ({ cafes }) as never,
    rankedCafes: async () => ({ cafes }) as never,
    searchCafes: async () => ({ inArea: { area: 'DHA', cafes }, named: cafes }) as never,
    cafePage: async () => ({ cafe: cafes[0] }) as never,
  };
  const counting = async () =>
    new Map([
      [ID, 'First'],
      ['b', 'First'],
    ]);
  const reads = withChallenges(source, counting);
  const found = (await reads.explore())!.cafes;
  expect(found.map(hutTone)).toEqual(['cyan', 'pink', 'white']);
  expect(found.map((c) => c.challengeTitle)).toEqual(['First', 'First', undefined]);
  expect((await reads.rankedCafes({ kind: 'city' }))!.cafes).toEqual(found);
  expect(await reads.searchCafes('')).toMatchObject({ inArea: { cafes: found }, named: found });
  expect((await reads.cafePage(ID))!.cafe).toEqual(found[0]);

  const failing = withChallenges(source, () => Promise.reject(new Error('down')));
  expect((await failing.explore())!.cafes).toEqual(cafes);
  expect(await withChallenges(emptySource, counting).explore()).toBeNull();
});
