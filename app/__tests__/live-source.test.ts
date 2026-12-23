// A1: the live source against a stand-in for the server, and which source a build reads. The
// jest.mock calls below run before these imports.
import { dataSource } from '../src/data/active';
import { forgetPositionForTests, liveSource, POSITION_KEPT_MS } from '../src/data/live/source';
import { phonePosition, positionIfAllowed } from '../src/data/location';
import * as realData from '../src/data/realData';
import { simSource } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { getStoredDevice } from '../src/lib/device';
import { setSecureItem } from '../src/lib/secureStorage';
import { passCode } from '../src/lib/totp';

const USER = '11111111-1111-4111-8111-111111111111';
const CAFE = '22222222-2222-4222-8222-222222222222';
const BRAND = '33333333-3333-4333-8333-333333333333';
const DEVICE = '44444444-4444-4444-8444-444444444444';
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

type Rows = Record<string, Record<string, unknown>[]>;
let tables: Rows;
const mockNoEvents = { data: [], error: null };
let mockAnswers: Record<string, unknown> = {};
const mockRpc = jest.fn(async (name: string) => mockAnswers[name]);

/** A row with the ones the server puts inside it: its brand with that brand's cafés, its punches. */
function mockInside(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const all = (name: string, column: string, value: unknown) =>
    (tables[name] ?? []).filter((r) => r[column] === value);
  if (table === 'visits') return { ...row, punch_ledger: all('punch_ledger', 'visit_id', row.id) };
  if (!['cards', 'rewards', 'cafes'].includes(table)) return row;
  const [brand] = all('brands', 'id', row.brand_id);
  const inBrand = {
    ...brand,
    cafes: all('cafes', 'brand_id', row.brand_id),
    cards: all('cards', 'brand_id', row.brand_id),
  };
  return { ...row, brands: brand ? inBrand : null };
}

// Just enough of supabase-js: select, eq, is, in, order, limit, maybeSingle and await.
function mockClient() {
  const from = (table: string) => {
    const tests: ((row: Record<string, unknown>) => boolean)[] = [];
    let sort: { column: string; ascending: boolean } | null = null;
    let cap: number | null = null;
    const run = () => {
      let found = (tables[table] ?? [])
        .filter((row) => tests.every((t) => t(row)))
        .map((row) => mockInside(table, row));
      if (sort) {
        const { column, ascending } = sort;
        found = [...found].sort(
          (a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1),
        );
      }
      return cap === null ? found : found.slice(0, cap);
    };
    const query = {
      select: () => query,
      gt: () => query,
      // A filter on a joined table keeps the row.
      eq: (column: string, value: unknown) => (
        tests.push((r) => column.includes('.') || r[column] === value),
        query
      ),
      is: (column: string, value: unknown) => (tests.push((r) => r[column] === value), query),
      in: (column: string, values: unknown[]) => (
        tests.push((r) => values.includes(r[column])),
        query
      ),
      order: (column: string, options: { ascending: boolean }) => {
        sort = { column, ascending: options.ascending };
        return query;
      },
      limit: (n: number) => ((cap = n), query),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
        Promise.resolve({ data: run(), error: null }).then(resolve, reject),
    };
    return query;
  };
  return {
    from,
    rpc: mockRpc,
    auth: {
      getSession: async () => ({ data: { session: { user: { id: USER } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  };
}

jest.mock('../src/data/location', () => ({
  phonePosition: jest.fn(async () => null),
  positionIfAllowed: jest.fn(async () => null),
}));
jest.mock('../src/lib/supabase', () => ({ getSupabase: () => mockClient() }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'dev') }));

beforeEach(async () => {
  mockAnswers = { my_events: mockNoEvents };
  tables = {
    brands: [
      { id: BRAND, name: 'Grove Coffee', card_slots: 6, reward_text: '6 punches = 1 free drink' },
    ],
    cafes: [
      { id: CAFE, name: 'Grove Coffee', area: 'Gulberg III', city: 'Lahore', brand_id: BRAND },
    ],
    users: [{ id: USER, display_name: 'Ayesha' }],
    cards: [{ user_id: USER, brand_id: BRAND, punches: 1, created_at: '2026-12-01T09:00:00Z' }],
    rewards: [],
    visits: [
      {
        id: 'v-1',
        user_id: USER,
        cafe_id: CAFE,
        device_id: null,
        created_at: '2026-12-01T09:00:00Z',
        drinks: 1,
        method: 'phone',
        undone_at: null,
      },
    ],
    punch_ledger: [{ user_id: USER, visit_id: 'v-1', delta: 1, reason: 'visit' }],
    xp_ledger: [],
    season_totals: [],
    devices: [{ id: DEVICE, revoked_at: null }],
  };
  await setSecureItem('caffe.device', JSON.stringify({ id: DEVICE, userId: USER }));
  await setSecureItem('caffe.device.secret', SECRET);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Home', () => {
  const place = { lat: 31.51, lon: 74.35 };
  beforeEach(() => {
    forgetPositionForTests();
    jest.clearAllMocks();
    tables.cafes = tables.cafes!.map((row) => ({
      ...row,
      status: 'live',
      location: { type: 'Point', coordinates: [place.lon, place.lat] },
    }));
  });

  it('reads the person, their card and the café they are at, and never asks for location', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValueOnce(place);
    expect(await liveSource.home()).toMatchObject({
      customer: { firstName: 'Ayesha', initials: 'A' },
      nearby: { cafe: { id: CAFE }, distanceMetres: 0, card: { punches: 1 } },
      cards: [{ cafe: { id: CAFE }, punches: 1, slots: 6 }],
      firstReward: { cafeName: 'Grove Coffee', punchesAway: 5 },
      nextEvent: null,
      challenge: null,
      season: null,
    });
    // The position is still good for the next read; a minute later it is taken again.
    expect(await liveSource.home()).toMatchObject({ nearby: { cafe: { id: CAFE } } });
    expect(positionIfAllowed).toHaveBeenCalledTimes(1);
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + POSITION_KEPT_MS);
    expect(await liveSource.home()).toMatchObject({ nearby: null, cards: [{ punches: 1 }] });
    now.mockRestore();
    // Explore asks, with our own screen first (18.1).
    expect(phonePosition).not.toHaveBeenCalled();
    expect(positionIfAllowed).toHaveBeenCalledTimes(2);
    expect(await liveSource.cardCheckIn(CAFE)).toMatchObject({ id: CAFE });
  });

  it('knows a reward earned and used, and shows a café on hold on its card only', async () => {
    tables.rewards!.push(reward({ redeemed_at: '2026-12-21T10:00:00Z' }));
    tables.cafes![0]!.status = 'paused';
    jest.mocked(positionIfAllowed).mockResolvedValueOnce(place);
    expect(await liveSource.home()).toMatchObject({
      nearby: null,
      rewards: [],
      cards: [{ cafe: { id: CAFE } }],
      firstReward: null,
    });
  });

  it('does not wait long for the position, and reads again once when it comes', async () => {
    let answer: (at: typeof place) => void = () => {};
    jest
      .mocked(positionIfAllowed)
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const onChange = jest.fn();
    const stop = liveSource.watch(['cards'], onChange);
    expect(await Promise.all([liveSource.home(), liveSource.home()])).toMatchObject([
      { nearby: null },
      { nearby: null },
    ]);
    expect(await liveSource.home()).toMatchObject({ nearby: null });
    answer(place);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(await liveSource.home()).toMatchObject({ nearby: { cafe: { id: CAFE } } });
    expect(positionIfAllowed).toHaveBeenCalledTimes(1);
    stop();
  });
});

it('gives the real pass from this phone secret', async () => {
  const pass = await liveSource.checkInPass(CAFE);
  expect(pass).toMatchObject({
    cafe: { id: CAFE, shortName: 'Grove' },
    customerName: 'Ayesha',
    card: { slots: 6, punches: 1, rewardText: '6 punches = 1 free drink' },
    xpPerDrink: 10,
  });
  expect(pass!.codeFor(1)).toBe(`caffe1:${DEVICE}:287082`);
  expect(pass!.codeFor(57_000_000)).toBe(`caffe1:${DEVICE}:${passCode(SECRET, 57_000_000)}`);
});

it('gives no code once the account is on another phone, and does not take it back', async () => {
  mockRpc.mockClear();
  tables.rewards!.push(reward({}));
  tables.devices = [{ id: DEVICE, revoked_at: '2026-12-20T09:00:00Z' }];
  expect(await liveSource.checkInPass(CAFE)).toBeNull();
  expect(await liveSource.redeemPass(CAFE, REWARD)).toBeNull();
  expect(mockRpc).not.toHaveBeenCalled();
  expect(await getStoredDevice()).toMatchObject({ id: DEVICE });
});

it('gives no pass at a café id that is not the server kind', async () => {
  expect(await liveSource.checkInPass('grove-coffee')).toBeNull();
});

it('reads the wallet and the card at a café', async () => {
  const wallet = await liveSource.wallet();
  expect(wallet!.cards).toHaveLength(1);
  expect(wallet!.cards[0]!.history).toEqual([
    expect.objectContaining({ id: 'v-1', punches: 1, joined: true, by: null }),
  ]);
  expect((await liveSource.walletCard(CAFE))!.punches).toBe(1);
});

describe('a printed card', () => {
  const CODE = '0123456789abcdef0123456789abcdef';
  const recorded = {
    status: 'recorded',
    repeat: false,
    visit_id: 'v-9',
    card: { punches: 3, slots: 6 },
    cafe: { id: CAFE, name: 'Grove Coffee' },
  };
  // The tests after these answer by function name again.
  afterAll(() => {
    mockRpc.mockReset().mockImplementation(async (name: string) => mockAnswers[name]);
  });

  it('is asked of the server each time, and lands as its visit', async () => {
    tables.visits!.push({
      id: 'v-9',
      user_id: USER,
      cafe_id: CAFE,
      device_id: null,
      created_at: '2026-12-21T10:00:00Z',
      drinks: 2,
      method: 'card',
      undone_at: null,
    });
    tables.punch_ledger!.push({ user_id: USER, visit_id: 'v-9', delta: 2, reason: 'visit' });
    // A visit since then: the answer's own punches count, not those on the card now.
    tables.cards![0]!.punches = 5;
    mockRpc.mockReset().mockResolvedValue({ data: recorded, error: null });
    const changed = jest.fn();
    const stop = liveSource.watch(['cards'], changed);
    for (let i = 0; i < 2; i += 1) {
      expect(await liveSource.takePrintedCard(CODE)).toMatchObject({
        status: 'added',
        visit: { visitId: 'v-9', printed: true, punches: 2, card: { punchesBefore: 1, slots: 6 } },
      });
    }
    // The visit reads the season's board too, for the rank; only the card's own calls count here.
    expect(mockRpc.mock.calls.filter(([name]) => name === 'use_card')).toEqual([
      ['use_card', { p_code: CODE }],
      ['use_card', { p_code: CODE }],
    ]);
    expect(changed).toHaveBeenCalled();
    stop();
    const card = await liveSource.walletCard(CAFE);
    expect(card!.history![0]).toMatchObject({ id: 'v-9', printed: true, joined: false });
  });

  it('says in words that it worked when the visit cannot be read back', async () => {
    mockRpc.mockReset().mockResolvedValue({ data: recorded, error: null });
    expect(await liveSource.takePrintedCard(CODE)).toEqual({
      status: 'added',
      cafe: { id: CAFE, name: 'Grove Coffee' },
      visit: null,
    });
  });

  it('gives every refusal, and throws when no answer comes', async () => {
    const answer = (data: unknown, error: unknown = null) =>
      mockRpc.mockReset().mockResolvedValue({ data, error });
    answer({ status: 'used', cafe: { id: CAFE, name: 'Grove Coffee' } });
    expect(await liveSource.takePrintedCard(CODE)).toEqual({
      status: 'used',
      cafeName: 'Grove Coffee',
    });
    answer({ status: 'too_many_tries', try_again_at: '2026-12-21T11:00:00Z' });
    expect(await liveSource.takePrintedCard(CODE)).toEqual({
      status: 'too_many_tries',
      tryAgainAt: '2026-12-21T11:00:00Z',
    });
    answer(null, { code: '42501' });
    expect(await liveSource.takePrintedCard(CODE)).toEqual({ status: 'signed_out' });
    answer(null, { code: '', message: 'Network request failed' });
    await expect(liveSource.takePrintedCard(CODE)).rejects.toMatchObject({ code: '' });
    answer({ status: 'something new' });
    await expect(liveSource.takePrintedCard(CODE)).rejects.toThrow();
  });
});

it('lands each new visit from this phone once, every 2 seconds, until stopped', async () => {
  jest.useFakeTimers();
  const onScan = jest.fn();
  const changed = jest.fn();
  const stopWatch = liveSource.watch(['cards'], changed);
  const stop = liveSource.watchCheckIns(CAFE, onScan);
  await jest.advanceTimersByTimeAsync(0);
  expect(onScan).not.toHaveBeenCalled();

  tables.visits!.push({
    id: 'v-2',
    user_id: USER,
    cafe_id: CAFE,
    device_id: DEVICE,
    created_at: '2026-12-21T10:00:00Z',
    drinks: 2,
    method: 'pass',
    undone_at: null,
  });
  tables.punch_ledger!.push({ user_id: USER, visit_id: 'v-2', delta: 2, reason: 'visit' });
  tables.xp_ledger!.push({
    user_id: USER,
    visit_id: 'v-2',
    season_id: 's-1',
    delta: 20,
    source: 'visit',
  });
  tables.season_totals!.push({ user_id: USER, season_id: 's-1', xp: 50 });
  tables.cards![0]!.punches = 3;
  // Its place on the season's board, read with the rest.
  mockAnswers.season_board = { data: { you: { ahead: { rank: 46, xp: 30 } } }, error: null };

  await jest.advanceTimersByTimeAsync(2000);
  expect(onScan).toHaveBeenCalledTimes(1);
  expect(onScan.mock.calls[0][0]).toMatchObject({
    visitId: 'v-2',
    punches: 2,
    card: { slots: 6, punchesBefore: 1 },
    xp: { added: 20, seasonTotal: 50, ahead: { rank: 46, xp: 30 } },
  });
  expect(changed).toHaveBeenCalledTimes(1);

  await jest.advanceTimersByTimeAsync(4000);
  expect(onScan).toHaveBeenCalledTimes(1);

  stop();
  stopWatch();
  tables.visits!.push({ ...tables.visits![1]!, id: 'v-3' });
  await jest.advanceTimersByTimeAsync(4000);
  expect(onScan).toHaveBeenCalledTimes(1);
});

it('lands a scan at another branch of the chain, under that branch (D48)', async () => {
  const branch = '66666666-6666-4666-8666-666666666666';
  const other = '77777777-7777-4777-8777-777777777777';
  tables.cafes!.push(
    { ...tables.cafes![0]!, id: branch, name: 'Grove Coffee Model Town' },
    { ...tables.cafes![0]!, id: other, name: 'Juniper', brand_id: 'another-brand' },
  );
  jest.useFakeTimers();
  const onScan = jest.fn();
  const stop = liveSource.watchCheckIns(CAFE, onScan);
  await jest.advanceTimersByTimeAsync(0);

  const scan = { ...tables.visits![0]!, device_id: DEVICE, method: 'pass' };
  tables.visits!.push(
    { ...scan, id: 'v-2', cafe_id: branch, created_at: '2026-12-21T10:00:00Z' },
    { ...scan, id: 'v-3', cafe_id: other, created_at: '2026-12-21T10:01:00Z' },
  );
  tables.punch_ledger!.push({ user_id: USER, visit_id: 'v-2', delta: 1, reason: 'visit' });
  tables.cards![0]!.punches = 2;
  await jest.advanceTimersByTimeAsync(4000);
  stop();
  expect(onScan).toHaveBeenCalledTimes(1);
  expect(onScan.mock.calls[0][0]).toMatchObject({
    visitId: 'v-2',
    cafe: { id: branch },
    card: { slots: 6, punchesBefore: 1 },
  });
});

const REWARD = '55555555-5555-4555-8555-555555555555';

function reward(over: Record<string, unknown> = {}) {
  return {
    id: REWARD,
    user_id: USER,
    brand_id: BRAND,
    cafe_id: CAFE,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    reward_text: '6 punches = 1 free drink',
    redeemed_at: null,
    voided_at: null,
    ...over,
  };
}

it('gives a ready reward the same code as the check-in pass', async () => {
  tables.rewards!.push(reward());
  const pass = await liveSource.redeemPass(CAFE, REWARD);
  expect(pass!.reward.id).toBe(REWARD);
  expect(pass!.card.rewards).toHaveLength(1);
  expect(pass!.codeFor(1)).toBe(`caffe1:${DEVICE}:287082`);
});

it.each([
  ['redeemed', { redeemed_at: '2026-12-21T10:00:00Z' }],
  ['voided', { voided_at: '2026-12-21T10:00:00Z' }],
  ['expired', { expires_at: '2026-01-01T00:00:00Z' }],
  ["someone else's", { user_id: 'another' }],
])('gives no code for a reward that is %s', async (_name, over) => {
  tables.rewards!.push(reward(over));
  expect(await liveSource.redeemPass(CAFE, REWARD)).toBeNull();
});

it('asks every 2 seconds whether the reward is redeemed, and says so once', async () => {
  jest.useFakeTimers();
  tables.rewards!.push(reward());
  const changed = jest.fn();
  const stopWatch = liveSource.watch(['cards'], changed);
  const stop = liveSource.watchRedeem(CAFE, REWARD);
  await jest.advanceTimersByTimeAsync(4000);
  expect(changed).not.toHaveBeenCalled();

  tables.rewards![0]!.redeemed_at = '2026-12-21T10:00:00Z';
  await jest.advanceTimersByTimeAsync(2000);
  expect(changed).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(4000);
  expect(changed).toHaveBeenCalledTimes(1);
  stop();
  stopWatch();
});

it('stops asking about a reward when the code leaves the screen', async () => {
  jest.useFakeTimers();
  tables.rewards!.push(reward());
  const changed = jest.fn();
  const stopWatch = liveSource.watch(['cards'], changed);
  liveSource.watchRedeem(CAFE, REWARD)();
  tables.rewards![0]!.redeemed_at = '2026-12-21T10:00:00Z';
  await jest.advanceTimersByTimeAsync(4000);
  expect(changed).not.toHaveBeenCalled();
  stopWatch();
});

describe('which source a build reads', () => {
  const env = getAppEnv as jest.Mock;

  afterEach(() => {
    env.mockReturnValue('dev');
    realData.forgetRealDataForTests();
  });

  it('reads the server in production, always', () => {
    env.mockReturnValue('prod');
    expect(dataSource()).toBe(liveSource);
  });

  it('reads the world in dev and staging until Real data is on, and remembers it', () => {
    expect(dataSource()).toBe(simSource);
    realData.setRealData(true);
    expect(dataSource()).toBe(liveSource);
    realData.forgetRealDataForTests();
    expect(realData.realDataOn()).toBe(true);
    realData.setRealData(false);
    env.mockReturnValue('staging');
    expect(dataSource()).toBe(simSource);
  });
});
