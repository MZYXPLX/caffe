// What Home shows first and what stays under it (lib/homeFirst.ts; docs/LAUNCH-FLOWS.md, flow 20): every
// order, every tie, and a check-in whose two hours end.
import type { Explore, HomeEvent, MapCafe, PunchCard, ReadyReward } from '../src/data';
import type { CheckIn, FriendAtCafe } from '../src/data/types/checkIn';
import { cafeNearHome, homeFirst, homeRewards, homeRows, isTonight } from '../src/lib/homeFirst';
import { lahoreMoment } from '../src/lib/lahore';

const NOW = new Date(lahoreMoment(2026, 9, 29, 14, 30));
const at = (hour: number, minute = 0, day = 29) =>
  new Date(lahoreMoment(2026, 9, day, hour, minute)).toISOString();

const HERE_PLACE = { lat: 31.5, lon: 74.34 };
/** So many metres north of where the person is. */
const north = (metres: number) => ({
  lat: HERE_PLACE.lat + metres / 111_195,
  lon: HERE_PLACE.lon,
});

const cafe = (id: string, more: Partial<MapCafe> = {}): MapCafe =>
  ({
    id,
    name: id,
    area: 'Gulberg III',
    rating: null,
    reviews: 0,
    cityRank: null,
    ...more,
  }) as MapCafe;
const placed = (inCity: number) => ({ area: 'Gulberg', inArea: 1, inCity });
const GROVE = cafe('grove');
const LANTERN = cafe('lantern');

const mine = (until: string, on = true): CheckIn =>
  ({ on, until, cafe: { id: 'grove', name: 'grove' }, share: true }) as unknown as CheckIn;
const friend = (name: string, until: string, cafeId = 'juniper', id = name): FriendAtCafe =>
  ({
    person: { id, name, initials: name[0] },
    cafe: { id: cafeId, name: cafeId },
    until,
  }) as unknown as FriendAtCafe;
const event = (more: Partial<HomeEvent> = {}): HomeEvent =>
  ({
    id: 'read',
    title: 'October read',
    community: { id: 'mn', name: 'Margin Notes' },
    cafe: { id: 'juniper', name: 'Juniper' },
    place: north(500),
    startsAt: at(21),
    endsAt: at(23),
    hosting: false,
    ...more,
  }) as unknown as HomeEvent;
const reward = (id: string, cafeId: string, metres: number | null): ReadyReward =>
  ({
    id,
    cafe: { id: cafeId, name: cafeId },
    place: metres === null ? null : north(metres),
    item: '1 free drink',
    walkMinutes: null,
  }) as unknown as ReadyReward;
const card = (cafeId: string, punches: number | null, slots = 6): PunchCard =>
  ({ cafe: { id: cafeId, name: cafeId }, punches, slots }) as unknown as PunchCard;

const REWARDS = homeRewards([reward('r1', 'lantern', 900)], HERE_PLACE, null);
/** Everything is true at once; a case takes away what comes before it. */
const ALL = {
  now: NOW,
  mine: mine(at(16, 30)),
  friends: [friend('Sana', at(16))],
  home: { event: event(), newOnes: true },
  rewards: REWARDS,
  near: GROVE,
};

describe('what comes first', () => {
  it('takes the first that is true, in the order of the flow', () => {
    const kinds = [
      homeFirst(ALL),
      homeFirst({ ...ALL, mine: null }),
      homeFirst({ ...ALL, mine: null, friends: [] }),
      homeFirst({ ...ALL, mine: null, friends: [], home: { event: null, newOnes: true } }),
      homeFirst({
        ...ALL,
        mine: null,
        friends: [],
        home: { event: null, newOnes: false },
        rewards: [],
      }),
    ].map((first) => first?.kind);
    expect(kinds).toEqual(['here', 'friend', 'event', 'reward', 'near']);
  });

  it('is the first day only when nothing else is true, and works with no café known', () => {
    const none = { ...ALL, mine: null, friends: [], rewards: [] };
    const home = { event: null, newOnes: true };
    expect(homeFirst({ ...none, home })).toEqual({ kind: 'firstDay', cafe: GROVE });
    expect(homeFirst({ ...none, home, near: null })).toEqual({ kind: 'firstDay', cafe: null });
    expect(homeFirst({ ...none, home: { ...home, newOnes: false }, near: null })).toBeNull();
  });

  it('goes on to the next thing the moment the two hours are over, or they left', () => {
    const until = at(16, 30);
    const before = new Date(Date.parse(until) - 1);
    const kind = (now: Date, checkIn: CheckIn) =>
      homeFirst({ ...ALL, now, mine: checkIn, friends: [friend('Sana', at(17))] })?.kind;
    expect(kind(before, mine(until))).toBe('here');
    expect(kind(new Date(until), mine(until))).toBe('friend');
    expect(kind(before, mine(until, false))).toBe('friend');
  });

  it('shows the friend who checked in last, and counts the others', () => {
    const friends = [
      friend('Sana', at(15)),
      friend('Omar', at(16, 10), 'lantern'),
      friend('Hira', at(16)),
      // Their two hours are over, so they are not out.
      friend('Zara', at(14, 30)),
    ];
    expect(homeFirst({ ...ALL, mine: null, friends })).toMatchObject({
      kind: 'friend',
      friend: { person: { name: 'Omar' } },
      more: 2,
    });
  });

  it('settles two who came at the same moment by name, then by id', () => {
    const same = [
      friend('Sana', at(16)),
      friend('Hira', at(16), 'x', 'b'),
      friend('Hira', at(16), 'y', 'a'),
    ];
    for (const friends of [same, [...same].reverse()]) {
      expect(homeFirst({ ...ALL, mine: null, friends })).toMatchObject({
        friend: { person: { id: 'a' } },
      });
    }
  });
});

describe('an event tonight', () => {
  it('counts from the morning of its day until it ends, also past midnight', () => {
    const late = event({ startsAt: at(22), endsAt: at(1, 0, 30) });
    expect(isTonight(late, new Date(at(0, 5)))).toBe(true);
    expect(isTonight(late, new Date(at(23, 59, 28)))).toBe(false);
    expect(isTonight(late, new Date(at(0, 30, 30)))).toBe(true);
    expect(isTonight(late, new Date(at(1, 0, 30)))).toBe(false);
  });

  it('does not come first while its place is hidden or only its day is known', () => {
    expect(isTonight(event({ place: null }), NOW)).toBe(false);
    expect(isTonight(event({ dayOnly: true }), NOW)).toBe(false);
  });
});

describe('the café nearest to them', () => {
  const explore = (position: Explore['position'], cafes: MapCafe[]) =>
    ({ position, cafes, clock: 14 * 60, city: 'Lahore' }) as unknown as Explore;
  const cafes = [
    cafe('far', { ...north(900), rank: placed(1), rating: 4.9, reviews: 40 }),
    cafe('near', { ...north(200), area: 'Model Town', rank: placed(3), rating: 4.1, reviews: 12 }),
    cafe('best here', { ...north(700), rank: placed(2), rating: 4.6, reviews: 20 }),
  ];
  // The same distance: by name.
  const twins = [cafe('b', north(100)), cafe('a', north(100))];

  it('is the nearest one with location on', () => {
    expect(cafeNearHome(explore(HERE_PLACE, cafes), 'Gulberg III')?.id).toBe('near');
    expect(cafeNearHome(explore(HERE_PLACE, twins), null)?.id).toBe('a');
    expect(cafeNearHome(explore(HERE_PLACE, []), null)).toBeNull();
  });

  it('is the best ranked one near home with location off, else in the city', () => {
    const off = explore(null, cafes);
    expect(cafeNearHome(off, 'Model Town')?.id).toBe('near');
    expect(cafeNearHome(off, 'Gulberg III')?.id).toBe('far');
    expect(cafeNearHome(off, 'Nowhere')?.id).toBe('far');
    expect(cafeNearHome(off, null)?.id).toBe('far');
    expect(cafeNearHome(explore(null, []), 'Gulberg III')).toBeNull();
  });
});

describe('the rows under it', () => {
  const three = [
    reward('a', 'far', 900),
    reward('b', 'unknown', null),
    reward('c', 'lantern', 200),
  ];

  it('puts the reward of the café they are at first, then the nearest', () => {
    const order = (hereId: string | null, position = HERE_PLACE as typeof HERE_PLACE | null) =>
      homeRewards(three, position, hereId).map(({ id }) => id);
    expect(order(null)).toEqual(['c', 'a', 'b']);
    expect(order('unknown')).toEqual(['b', 'c', 'a']);
    // Nobody knows how far: as they came.
    expect(order(null, null)).toEqual(['a', 'b', 'c']);
    expect(homeRewards(three, null, null).every((one) => one.walkMinutes === null)).toBe(true);
  });

  it('does not say twice what stands in the scene', () => {
    const home = { event: event(), cards: [card('grove', 4), card('oakline', 3)] };
    const rows = homeRows({ kind: 'event', event: event() }, home, REWARDS);
    expect(rows.event).toBeNull();
    expect(rows.rewards).toHaveLength(1);
    const first = { kind: 'reward', reward: REWARDS[0]! } as const;
    expect(homeRows(first, home, REWARDS).rewards).toEqual([]);
    expect(homeRows(first, home, REWARDS).event).not.toBeNull();
  });

  it('keeps the reward while they are checked in, also at that café, but not its card', () => {
    const here = { kind: 'here', mine: mine(at(16, 30)) } as const;
    const rewards = homeRewards([reward('r', 'grove', 10)], HERE_PLACE, 'grove');
    const rows = homeRows(
      here,
      { event: null, cards: [card('grove', 6), card('oakline', 3), card('juniper', 2)] },
      rewards,
    );
    expect(rows.rewards).toMatchObject([{ id: 'r', here: true }]);
    expect(rows.cards.map((one) => one.cafe.id)).toEqual(['oakline']);
    expect(rows.other).toBe(true);
  });

  it('shows two cards at most, those with punches on them first', () => {
    const cards = [card('empty', 0), card('full', 6), card('started', 2), card('unknown', null)];
    const rows = homeRows({ kind: 'near', cafe: LANTERN }, { event: null, cards }, []);
    expect(rows.cards.map((one) => one.cafe.id)).toEqual(['started', 'unknown']);
    expect(rows.other).toBe(false);
  });
});
