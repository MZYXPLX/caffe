// The order of the wallet and its words (flow 19; 10.1, 10.6, 10.7): which reward comes first, which card,
// what is at the café, and that a full card is a reward and a new card at 0.
import { lahoreMoment } from '../src/lib/lahore';
import type { Brand, Cafe, CardVisit, KnownCard, MapCafe, WalletReward } from '../src/data/types';
import {
  aReward,
  cardRule,
  getLabel,
  itemOf,
  keepText,
  NOWHERE,
  placeCard,
  punchCard,
  redeemedAt,
  rewardTitle,
  sortCards,
  usedFirst,
  waitingRewards,
  worksAt,
  type Whereabouts,
} from '../src/lib/wallet';

const NOW = new Date(lahoreMoment(2026, 9, 29, 14, 48));
const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();

const cafe = (id: string): Cafe => ({ id, name: id, shortName: id }) as Cafe;
/** About 111 m of latitude for each 0.001. */
const onMap = (id: string, north: number, hours = { opens: 8 * 60, closes: 18 * 60 }): MapCafe =>
  ({ ...cafe(id), lat: 31.5 + north / 111_000, lon: 74.35, slots: 6, ...hours }) as MapCafe;

const reward = (id: string, ends: number, item = '1 free drink'): WalletReward => ({
  id,
  item,
  earnedAt: at(ends - 90),
  expiresAt: at(ends),
  cafe: cafe('x'),
});
const visit = (id: string, days: number, undone = false): CardVisit => ({
  id,
  at: at(days),
  punches: 1,
  by: 'Bilal',
  joined: false,
  cafe: cafe('x'),
  ...(undone ? { undone: { reason: 'Taken back by Bilal' } } : {}),
});
function card(name: string, more: Partial<KnownCard> & { cafes?: string[] } = {}): KnownCard {
  const { cafes = [name], ...rest } = more;
  const brand: Brand = { id: `b-${name}`, name, shortName: name, cafes: cafes.map(cafe) };
  return {
    brand,
    slots: 6,
    punches: 0,
    rewardText: '6 punches = 1 free drink',
    rewardItem: '1 free drink',
    rewardNote: null,
    joinedAt: at(-60),
    rewards: [],
    history: [],
    walkMinutes: null,
    place: null,
    ...rest,
  };
}
const where = (more: Partial<Whereabouts>): Whereabouts => ({
  ...NOWHERE,
  fresh: true,
  clock: 14 * 60 + 48,
  ...more,
});
const HOME = { lat: 31.5, lon: 74.35 };
const order = (cards: KnownCard[], w: Whereabouts) =>
  waitingRewards(
    cards.map((one) => placeCard(one, w)),
    w,
    NOW,
  ).map((one) => one.reward.id);

describe('The order of the rewards', () => {
  const cards = [
    card('Far', { rewards: [reward('far', 5)] }),
    card('Near', { rewards: [reward('near', 80)] }),
    card('Unknown', { rewards: [reward('unknown', 1)] }),
  ];
  const cafes = [onMap('Far', 2000), onMap('Near', 400)];

  it('is the nearest first, and one with no known walk last', () => {
    expect(order(cards, where({ position: HOME, cafes }))).toEqual(['near', 'far', 'unknown']);
  });

  it('puts the one at the café they are checked in at before a nearer one', () => {
    const w = where({ position: HOME, cafes, checkedInAt: 'Far' });
    expect(order(cards, w)).toEqual(['far', 'near', 'unknown']);
    expect(placeCard(cards[0]!, w).here).toBe(true);
    expect(placeCard(cards[1]!, w).here).toBe(false);
  });

  it('is the order they end in with location off', () => {
    expect(order(cards, where({ cafes }))).toEqual(['unknown', 'far', 'near']);
  });

  it('takes the nearest café of a chain, and is there within 150 m of any of them', () => {
    const chain = card('Chain', { cafes: ['One', 'Two'], rewards: [reward('chain', 60)] });
    const w = where({ position: HOME, cafes: [onMap('One', 3000), onMap('Two', 140), ...cafes] });
    const placed = placeCard(chain, w);
    expect(placed.brand.cafes.map((one) => one.id)).toEqual(['Two', 'One']);
    expect(placed).toMatchObject({ here: true, walkMinutes: 2, place: { lon: 74.35 } });
    expect(order([...cards, chain], w)[0]).toBe('chain');
    // Not from where the phone was when the copy was made.
    expect(placeCard(chain, { ...w, fresh: false }).here).toBe(false);
    expect(placeCard(chain, where({ ...w, position: { lat: 31.6, lon: 74.35 } })).here).toBe(false);
  });

  it('gives two at one café two rows, the one that ends first before the other', () => {
    const two = card('Near', { rewards: [reward('later', 80), reward('sooner', 3)] });
    const w = where({ position: HOME, cafes });
    expect(order([two, cards[0]!], w)).toEqual(['sooner', 'later', 'far']);
  });

  it('drops one that ran out, and shows those of a kept copy as saved', () => {
    const w = where({ position: HOME, cafes });
    const kept = {
      ...card('Near'),
      rewards: null,
      savedRewards: [reward('kept', 9), reward('over', -1)],
    };
    const rows = waitingRewards([placeCard(kept, w)], w, NOW);
    expect(rows.map((one) => [one.reward.id, one.saved])).toEqual([['kept', true]]);
    const known = placeCard(card('Near', { rewards: [reward('now', 9)] }), w);
    expect(waitingRewards([known], w, NOW)[0]!.saved).toBe(false);
  });

  it('uses the one that ends first, of the same thing', () => {
    const [cake, late, soon] = [
      reward('cake', 2, '1 slice of cake'),
      reward('late', 80),
      reward('soon', 9),
    ];
    expect(usedFirst([cake, late, soon], late).id).toBe('soon');
    expect(usedFirst([cake, late, soon], cake).id).toBe('cake');
  });
});

describe('The order of the cards', () => {
  const names = (cards: KnownCard[]) => sortCards(cards).map((one) => one.brand.name);

  it('is the fewest punches left to a reward first, and cards at 0 last', () => {
    expect(
      names([
        card('Lantern', { slots: 8 }),
        card('Oakline', { slots: 10, punches: 3 }),
        card('Empty', { slots: 6 }),
        card('Ferrow', { punches: 1 }),
        card('Grove', { punches: 4 }),
        card('Twelve', { slots: 12, punches: 11 }),
      ]),
    ).toEqual(['Twelve', 'Grove', 'Ferrow', 'Oakline', 'Empty', 'Lantern']);
  });

  it('is the last one punched first when as many are left, and a punch taken back does not count', () => {
    const early = card('Early', { punches: 2, history: [visit('a', -9)] });
    const late = card('Late', { punches: 2, history: [visit('b', -2)] });
    const undone = card('Undone', {
      punches: 2,
      history: [visit('c', -1, true), visit('d', -20)],
    });
    expect(names([undone, early, late])).toEqual(['Late', 'Early', 'Undone']);
  });
});

describe('A full card is a reward and a new card at 0', () => {
  const order4 = { at: NOW, by: 'Bilal', cafe: cafe('x') };

  it('starts at 0, or with what was left of the same order', () => {
    const grove = card('Grove', { punches: 4 });
    const exact = punchCard(grove, { ...order4, id: 'v1', drinks: 2 });
    expect([exact.punches, exact.rewards.length]).toEqual([0, 1]);
    const over = punchCard(grove, { ...order4, id: 'v2', drinks: 3 });
    expect([over.punches, over.rewards.length]).toEqual([1, 1]);
  });

  it('gives two rewards when an order fills two', () => {
    const two = punchCard(card('Grove', { punches: 4 }), { ...order4, id: 'v3', drinks: 9 });
    expect([two.punches, two.rewards.length]).toEqual([1, 2]);
    expect(new Set(two.rewards.map((one) => one.id)).size).toBe(2);
  });
});

describe('Whether the brand is open', () => {
  const chain = card('Chain', { cafes: ['One', 'Two'] });
  const night = { opens: 20 * 60, closes: 23 * 60 };

  it('is open while one of its cafés is, and closed only when all are known to be', () => {
    const open = (cafes: MapCafe[]) => placeCard(chain, where({ cafes })).open;
    expect(open([onMap('One', 0, night), onMap('Two', 0)])).toBe(true);
    expect(open([onMap('One', 0, night), onMap('Two', 0, night)])).toBe(false);
    expect(open([onMap('One', 0, night)])).toBeUndefined();
    expect(open([])).toBeUndefined();
  });
});

describe('The words', () => {
  it('puts the café’s own words on the button', () => {
    expect(getLabel('1 free drink')).toBe('Get my free drink');
    expect(getLabel('1 slice of cake')).toBe('Get my slice of cake');
    expect(getLabel('Any drink you like')).toBe('Get my reward');
    expect(aReward('1 iced tea')).toBe('an iced tea');
    expect(aReward('Half price')).toBe('a reward');
  });

  it('says until when a reward is kept, by the hour at the end', () => {
    const end = (days: number, hour = 18) => new Date(lahoreMoment(2026, 9, 29 + days, hour, 10));
    expect(keepText(end(90), NOW)).toBe('Keep it until 27 January');
    expect(keepText(end(3), NOW)).toBe('Keep it until 1 November');
    expect(keepText(end(1), NOW)).toBe('Keep it until tomorrow, 6:10\u00a0pm');
    expect(keepText(end(0), NOW)).toBe('Keep it until today, 6:10\u00a0pm');
  });

  it('names the café, and any café of a chain', () => {
    const chain = card('Lantern', { cafes: ['One', 'Two'], slots: 8 });
    const grove = card('Grove');
    expect(rewardTitle(reward('r', 9), chain.brand)).toBe('1 free drink at Lantern');
    expect(worksAt(chain.brand)).toBe('It works at any Lantern café.');
    expect(worksAt(grove.brand)).toBeNull();
    expect(redeemedAt(grove.brand)).toBe('Punches can only be redeemed at Grove.');
    expect(redeemedAt(chain.brand)).toBe('Punches can be redeemed at any Lantern café.');
    // The cups the card was started with, also when the café has since changed its own.
    expect(cardRule(chain)).toBe('8 = 1 free drink');
    expect(itemOf('6 punches = 1 free drink')).toBe('1 free drink');
    expect(itemOf(null)).toBe('');
  });
});
