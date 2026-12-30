// A3: Home from the server's rows.
import { cardCheckInOf, homeOf, placeOf, type WalletRows } from '../src/data/live/map';

const NOW = new Date('2026-12-22T12:00:00Z');
/** SRID=4326 POINT(74.35 31.51), little endian, as PostGIS writes it. */
const EWKB = (() => {
  const view = new DataView(new ArrayBuffer(25));
  view.setUint8(0, 1);
  view.setUint32(1, 0x20000001, true);
  view.setUint32(5, 4326, true);
  view.setFloat64(9, 74.35, true);
  view.setFloat64(17, 31.51, true);
  return [...new Uint8Array(view.buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
})();
const GROVE = { lat: 31.51, lon: 74.35 };
const point = (lat: number, lon: number) => ({ type: 'Point', coordinates: [lon, lat] });

const cafe = (id: string, brand_id: string, name: string, location: unknown) => ({
  id,
  brand_id,
  name,
  area: 'Gulberg III',
  city: 'Lahore',
  location,
  building: 'kiosk' as const,
  paint: 'denim' as const,
});
const cafes = [
  // 100 m north of Grove Coffee, and 3 km away.
  cafe('c-2', 'b-2', 'Juniper Room', point(31.5109, 74.35)),
  cafe('c-3', 'b-1', 'Grove Coffee Model Town', point(31.48, 74.35)),
  cafe('c-1', 'b-1', 'Grove Coffee', EWKB),
];
const rows: WalletRows = {
  brands: [
    { id: 'b-1', name: 'Grove Coffee', card_slots: 6, reward_text: '6 punches = 1 free drink' },
  ],
  cafes: [cafes[1]!, cafes[2]!],
  cards: [{ brand_id: 'b-1', punches: 2, slots: 6, created_at: '2026-12-01T09:00:00Z' }],
  rewards: [],
  visits: [],
  ledger: [],
};
const none: WalletRows = { ...rows, brands: [], cafes: [], cards: [] };
const base = { displayName: 'Ayesha Khan', rows, cafes, everRewarded: false, now: NOW };

it('reads a point as bytes and as GeoJSON, and nothing else', () => {
  expect(EWKB).toMatch(/^0101000020e6100000/);
  expect(placeOf(EWKB)).toEqual(GROVE);
  expect(placeOf(point(31.51, 74.35))).toEqual(GROVE);
  for (const bad of [null, undefined, '', 'POINT(1 2)', {}, { coordinates: ['a', 1] }]) {
    expect(placeOf(bad)).toBeNull();
  }
});

it('shows the café the person is at, their card and the first reward, and nothing invented', () => {
  const home = homeOf({ ...base, position: GROVE });
  expect(home).toEqual({
    customer: { firstName: 'Ayesha', initials: 'AK', area: '', newNotifications: 0 },
    nearby: {
      cafe: expect.objectContaining({ id: 'c-1', shortName: 'Grove' }),
      distanceMetres: 0,
      card: expect.objectContaining({ punches: 2, slots: 6 }),
      place: GROVE,
      walkMinutes: null,
    },
    rewards: [],
    cards: [expect.objectContaining({ cafe: expect.objectContaining({ id: 'c-1' }), punches: 2 })],
    firstReward: { cafeName: 'Grove Coffee', punchesAway: 4 },
    event: null,
    newOnes: false,
    challenge: null,
    challengeCount: 0,
    suggestion: null,
    season: null,
  });
});

it('prefers the café with a card where two are within 150 m, else the nearest', () => {
  const position = { lat: 31.5109, lon: 74.35 };
  expect(homeOf({ ...base, position }).nearby?.cafe.id).toBe('c-1');
  expect(homeOf({ ...base, rows: none, position }).nearby).toMatchObject({
    cafe: { id: 'c-2' },
    card: null,
  });
});

it('has no café nearby with location off, and keeps the cards', () => {
  const home = homeOf({ ...base, position: null });
  expect(home.nearby).toBeNull();
  expect(home.cards).toHaveLength(1);
});

it('lists a ready reward, draws its card full, and drops the first-reward line', () => {
  const reward = {
    id: 'r-1',
    brand_id: 'b-1',
    cafe_id: 'c-1',
    created_at: '2026-12-20T09:00:00Z',
    expires_at: '2027-03-20T09:00:00Z',
    reward_text: '6 punches = 1 free drink',
  };
  const home = homeOf({
    ...base,
    rows: {
      ...rows,
      rewards: [reward],
      cards: [{ brand_id: 'b-1', punches: 0, slots: null, created_at: '2026-12-01T09:00:00Z' }],
    },
    everRewarded: true,
    position: GROVE,
  });
  expect(home.rewards).toEqual([
    {
      id: 'r-1',
      cafe: expect.objectContaining({ id: 'c-1' }),
      place: GROVE,
      item: '1 free drink',
      walkMinutes: null,
    },
  ]);
  expect(home.cards[0]?.punches).toBe(6);
  expect(home.firstReward).toBeNull();
});

it('is bare for a person with no name, card or location', () => {
  expect(homeOf({ ...base, displayName: null, rows: none, position: null })).toMatchObject({
    customer: { firstName: '', initials: '' },
    nearby: null,
    rewards: [],
    cards: [],
    firstReward: null,
  });
});

it('gives a card its code within 150 m or with location off, not further away', () => {
  const own = [cafes[1]!, cafes[2]!];
  expect(cardCheckInOf(own, null)?.id).toBe('c-3');
  expect(cardCheckInOf(own, GROVE)?.id).toBe('c-1');
  expect(cardCheckInOf(own, { lat: 31.6, lon: 74.35 })).toBeNull();
});
