// The simulated world's café without a punch card (docs/LAUNCH-FLOWS.md, "Two kinds of café"): Fernhouse, in
// Gulberg III. Every other café there keeps its numbers.
import { BRANDS, CITY_CAFES, counterStaffAt } from '../src/data/invented';
import { setLocation } from '../src/data/sim/actions';
import { timeProblem } from '../src/data/sim/rules/communities';
import { loadWorld } from '../src/data/sim/store';
import { simSource } from '../src/data/sim/source';
import { cafeButtons, hasCard, hoursLine, hoursStatus, isHere } from '../src/lib/cafe';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const ID = 'fernhouse';
const explore = async () => (await simSource.explore())!;
const fernhouse = async () => (await explore()).cafes.find((cafe) => cafe.id === ID)!;

beforeEach(async () => {
  await loadWorld();
  await setLocation({ kind: 'spot' });
});

it('is the only café without a card, and has no brand and nobody at a counter', () => {
  expect(CITY_CAFES.filter((cafe) => !hasCard(cafe)).map((cafe) => cafe.id)).toEqual([ID]);
  expect(BRANDS.some((brand) => brand.cafeIds.includes(ID))).toBe(false);
  expect(counterStaffAt(ID)).toBeUndefined();
});

it('is on the map like any other, the second nearest (5.1)', async () => {
  const { cafes } = await explore();
  const byWalk = [...cafes].sort((a, b) => a.walkMinutes! - b.walkMinutes!).map((cafe) => cafe.id);
  expect(byWalk[0]).toBe('grove-coffee');
  expect(byWalk.indexOf(ID)).toBe(1);
  expect(await fernhouse()).toMatchObject({
    slots: null,
    punches: null,
    rewardReady: false,
    rating: 4,
    reviews: 33,
    rank: { area: 'Gulberg', inArea: 7 },
    activity: { daysSinceJoined: null, cafesInArea: 10 },
  });
});

it('has the general hours, which nobody confirmed, so it is never closing soon', async () => {
  const cafe = await fernhouse();
  expect(cafe).toMatchObject({ opens: 12 * 60, closes: 24 * 60, hoursConfirmed: false });
  expect(hoursLine(cafe, 17 * 60)).toBe('Open until 12\u00a0am · Not confirmed');
  expect(hoursStatus(cafe, 23 * 60 + 50)).toBe('open');
});

it('has a page with a few reviews and no card on it', async () => {
  const { details } = (await simSource.cafePage(ID))!;
  expect(details.rewardText).toBeNull();
  expect(details.week).toEqual([
    { days: 'Every day', hours: '12\u00a0pm to 12\u00a0am', today: true },
  ]);
  // It has sent no photos, and the page draws no place for them.
  expect(details.photos).toEqual([]);
  expect(details.reviews).toHaveLength(2);
  const all = (await simSource.reviews.cafeReviews(ID, 'recent'))!;
  expect(all.reviews.map((review) => review.reply)).toEqual([null, null, null]);
});

it('takes one request for a punch card from a person', async () => {
  expect(await simSource.cardAsks.mine()).toEqual([]);
  const once = { ok: true, cafeIds: [ID] };
  expect(await simSource.cardAsks.ask(ID)).toEqual(once);
  expect(await simSource.cardAsks.ask(ID)).toEqual(once);
  expect(await simSource.cardAsks.mine()).toEqual([ID]);
  expect(await simSource.cardAsks.ask('grove-coffee')).toEqual({ ok: false, reason: 'has_card' });
});

it('has the person at its door when the preview page puts them there', async () => {
  await setLocation({ kind: 'cafe', cafeId: ID });
  const { position } = await explore();
  const cafe = await fernhouse();
  expect(isHere(position, cafe)).toBe(true);
  // No card to show here: checking in comes first.
  expect(cafeButtons(position, cafe)).toEqual(['checkIn', 'plan']);
});

it('takes events at any time, for nobody confirmed its hours', () => {
  const now = Date.UTC(2026, 11, 15, 8);
  const hour = 60 * 60 * 1000;
  // Every hour of tomorrow, also at night.
  const problems = Array.from({ length: 24 }, (_, i) => now + (26 + i) * hour).map((starts) =>
    timeProblem(ID, starts, starts + hour, now),
  );
  expect(problems).toEqual(Array(24).fill(null));
  expect(timeProblem(ID, now - hour, now + hour, now)).toBe('in_the_past');
});
