// A1: the live source's pure parts. The pass code must equal the server's private.totp_code, and
// the server's rows must map to the screens' wallet and check-in types.
import { successHeadline } from '../src/components/checkIn/SuccessView';
import { passPayload } from '../src/data/live/source';
import {
  checkInVisitOf,
  punchCardOf,
  rewardItemOf,
  shortNameOf,
  visitPunches,
  walletOf,
  type WalletRows,
} from '../src/data/live/map';
import { base32Decode, hotp, passCode } from '../src/lib/totp';
import { windowAt } from '../src/lib/checkIn';

// The key of supabase/tests/07_loyalty.test.sql: "12345678901234567890", as register_device
// hands it out in base32.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const DEVICE = '0b4f6a52-1c2d-4e3f-8a9b-0c1d2e3f4a5b';

describe('the pass code is the server code (private.totp_code)', () => {
  const key = base32Decode(RFC_SECRET);

  it('decodes the base32 secret to the RFC key', () => {
    expect(Buffer.from(key).toString('utf8')).toBe('12345678901234567890');
  });

  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('RFC 6238 at %i s, 8 digits', (seconds, code) => {
    expect(hotp(key, windowAt(seconds * 1000), 8)).toBe(code);
  });

  it('gives the RFC 4226 codes for counters 0 and 9', () => {
    expect(hotp(key, 0)).toBe('755224');
    expect(hotp(key, 9)).toBe('520489');
  });

  it('uses 6 digits for the pass, leading zeros kept', () => {
    expect(passCode(RFC_SECRET, 1)).toBe('287082');
  });

  it('builds the payload verify_pass reads', () => {
    const payload = passPayload(DEVICE, RFC_SECRET, 1);
    expect(payload).toBe(`caffe1:${DEVICE}:287082`);
    expect(payload).toMatch(
      /^caffe1:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{6})$/,
    );
  });
});

describe('names and reward text', () => {
  it('takes the reward from the brand text', () => {
    expect(rewardItemOf('6 punches = 1 free drink')).toBe('1 free drink');
    expect(rewardItemOf('1 punch=a biscuit')).toBe('a biscuit');
    expect(rewardItemOf('A free drink')).toBe('A free drink');
  });

  it('shortens a café name to its first word', () => {
    expect(shortNameOf('Grove Coffee')).toBe('Grove');
    expect(shortNameOf('The Lantern Room')).toBe('Lantern');
    expect(shortNameOf('Juniper')).toBe('Juniper');
  });
});

const NOW = new Date('2026-12-21T10:00:00Z');
const BRAND = 'b-1';
const brandRow = {
  id: BRAND,
  name: 'Grove Coffee',
  card_slots: 6,
  reward_text: '6 punches = 1 free drink',
};
const cafeRow = {
  id: 'c-1',
  name: 'Grove Coffee',
  area: 'Gulberg III',
  city: 'Lahore',
  brand_id: BRAND,
  building: 'kiosk' as const,
  paint: 'denim' as const,
};

function rows(): WalletRows {
  return {
    brands: [
      brandRow,
      { id: 'b-2', name: 'Other', card_slots: 8, reward_text: '8 punches = 1 cake' },
    ],
    cafes: [
      cafeRow,
      {
        id: 'c-2',
        name: 'Grove Coffee DHA',
        area: 'DHA',
        city: 'Lahore',
        brand_id: BRAND,
        building: 'kiosk',
        paint: 'denim',
      },
      {
        id: 'c-3',
        name: 'Other',
        area: 'DHA',
        city: 'Lahore',
        brand_id: 'b-2',
        building: 'kiosk',
        paint: 'denim',
      },
    ],
    cards: [{ brand_id: BRAND, punches: 2, slots: 6, created_at: '2026-12-01T09:00:00Z' }],
    rewards: [
      {
        id: 'r-1',
        brand_id: BRAND,
        cafe_id: 'c-2',
        created_at: '2026-12-10T09:00:00Z',
        expires_at: '2027-03-10T09:00:00Z',
        reward_text: '6 punches = 1 free drink',
      },
      {
        id: 'r-old',
        brand_id: BRAND,
        cafe_id: 'c-1',
        created_at: '2026-09-01T09:00:00Z',
        expires_at: '2026-11-30T09:00:00Z',
        reward_text: '6 punches = 1 free drink',
      },
    ],
    visits: [
      {
        id: 'v-1',
        cafe_id: 'c-1',
        created_at: '2026-12-01T09:00:00Z',
        drinks: 1,
        method: 'phone',
        undone_at: null,
      },
      {
        id: 'v-2',
        cafe_id: 'c-2',
        created_at: '2026-12-10T09:00:00Z',
        drinks: 7,
        method: 'pass',
        undone_at: null,
      },
      {
        id: 'v-3',
        cafe_id: 'c-1',
        created_at: '2026-12-20T09:00:00Z',
        drinks: 1,
        method: 'pass',
        undone_at: '2026-12-20T09:05:00Z',
      },
      {
        id: 'v-4',
        cafe_id: 'c-3',
        created_at: '2026-12-20T10:00:00Z',
        drinks: 1,
        method: 'pass',
        undone_at: null,
      },
    ],
    ledger: [
      { visit_id: 'v-1', delta: 1, reason: 'visit' },
      { visit_id: 'v-2', delta: 7, reason: 'visit' },
      { visit_id: 'v-3', delta: 1, reason: 'visit' },
      { visit_id: 'v-4', delta: 1, reason: 'visit' },
    ],
  };
}

describe('the wallet from the server rows', () => {
  it('makes one card per brand held, with its cafés, rewards and history', () => {
    const wallet = walletOf(rows(), NOW);
    expect(wallet.cards).toHaveLength(1);
    const card = wallet.cards[0]!;
    expect(card.brand).toEqual({
      id: BRAND,
      name: 'Grove Coffee',
      shortName: 'Grove',
      cafes: [
        {
          id: 'c-1',
          name: 'Grove Coffee',
          area: 'Gulberg III',
          city: 'Lahore',
          shortName: 'Grove',
          look: { building: 'kiosk', paint: 'denim' },
        },
        {
          id: 'c-2',
          name: 'Grove Coffee DHA',
          area: 'DHA',
          city: 'Lahore',
          shortName: 'Grove',
          look: { building: 'kiosk', paint: 'denim' },
        },
      ],
    });
    expect(card).toMatchObject({
      slots: 6,
      punches: 2,
      rewardText: '6 punches = 1 free drink',
      rewardItem: '1 free drink',
      rewardNote: null,
      joinedAt: '2026-12-01T09:00:00Z',
      walkMinutes: null,
      place: null,
    });
    expect(card.open).toBeUndefined();
  });

  it('keeps only rewards still usable', () => {
    const [card] = walletOf(rows(), NOW).cards;
    expect(card!.rewards).toEqual([
      {
        id: 'r-1',
        item: '1 free drink',
        earnedAt: '2026-12-10T09:00:00Z',
        expiresAt: '2027-03-10T09:00:00Z',
        cafe: expect.objectContaining({ id: 'c-2' }),
      },
    ]);
    expect(card!.pastRewards).toEqual([
      { id: 'r-old', item: '1 free drink', expiresAt: '2026-11-30T09:00:00Z', usedAt: null },
    ]);
  });

  it('lists the brand visits newest first, the counter join and undone ones marked', () => {
    const [card] = walletOf(rows(), NOW).cards;
    expect(card!.history.map((v) => [v.id, v.punches, v.joined, v.by, v.undone])).toEqual([
      ['v-3', 1, false, null, { reason: 'Taken back by the barista' }],
      ['v-2', 7, false, null, undefined],
      ['v-1', 1, true, null, undefined],
    ]);
  });

  it('says who gave the punches and who took them back, where the server names them (10.3)', () => {
    const baristas = [
      { visit_id: 'v-3', given_by: 'Bilal', undone_by: 'Usman' },
      { visit_id: 'v-2', given_by: 'Bilal', undone_by: null },
      // Somebody whose account is gone.
      { visit_id: 'v-1', given_by: null, undone_by: null },
    ];
    const [card] = walletOf({ ...rows(), baristas }, NOW).cards;
    expect(card!.history.map((v) => [v.id, v.by, v.undone])).toEqual([
      ['v-3', 'Bilal', { reason: 'Taken back by Usman' }],
      ['v-2', 'Bilal', undefined],
      ['v-1', null, undefined],
    ]);
  });

  it('shows a brand with a reward and no card, and nothing for a person with neither', () => {
    const only = { ...rows(), cards: [] };
    expect(walletOf(only, NOW).cards[0]).toMatchObject({
      punches: 0,
      joinedAt: '2026-09-01T09:00:00Z',
    });
    expect(walletOf({ ...rows(), cards: [], rewards: [] }, NOW).cards).toEqual([]);
  });
});

describe('a visit for the punch landing', () => {
  const visit = {
    id: 'v-9',
    cafe_id: 'c-1',
    created_at: '2026-12-21T09:59:00Z',
    drinks: 3,
    method: 'pass',
    undone_at: null,
  };

  it('works out the card before a visit that filled it', () => {
    const landed = checkInVisitOf({
      visit,
      cafe: cafeRow,
      brand: brandRow,
      card: { brand_id: BRAND, punches: 2, slots: 6, created_at: '2026-12-01T09:00:00Z' },
      ledger: [
        { visit_id: 'v-9', delta: 3, reason: 'visit' },
        { visit_id: 'v-9', delta: -6, reason: 'card_full' },
      ],
      xp: [
        { season_id: 's-1', delta: 30, source: 'visit' },
        { season_id: 's-1', delta: 40, source: 'first_visit' },
      ],
      seasonTotal: 120,
    });
    expect(landed).toEqual({
      visitId: 'v-9',
      cafe: {
        id: 'c-1',
        name: 'Grove Coffee',
        area: 'Gulberg III',
        city: 'Lahore',
        shortName: 'Grove',
        look: { building: 'kiosk', paint: 'denim' },
      },
      confirmedBy: 'the barista',
      at: '2026-12-21T09:59:00Z',
      punches: 3,
      card: { slots: 6, punchesBefore: 5 },
      rewardItem: '1 free drink',
      xp: { added: 70, fromDrinks: 30, seasonTotal: 120, ahead: null },
    });
  });

  it('keeps a started card at its own slots when the café changes them', () => {
    // The brand went from 6 to 8 after the card's first punch.
    const brand = { ...brandRow, card_slots: 8, reward_text: '8 punches = 1 free drink' };
    const card = { brand_id: BRAND, punches: 5, slots: 6, created_at: '2026-12-01T09:00:00Z' };
    expect(punchCardOf(cafeRow, brand, card)).toMatchObject({
      slots: 6,
      rewardText: '6 punches = 1 free drink',
    });
    const held = { ...rows(), brands: [brand], cards: [card] };
    expect(walletOf(held, NOW).cards[0]).toMatchObject({
      slots: 6,
      punches: 5,
      rewardText: '6 punches = 1 free drink',
    });
    const empty = { ...held, cards: [{ ...card, punches: 0, slots: null }] };
    expect(walletOf(empty, NOW).cards[0]).toMatchObject({
      slots: 8,
      rewardText: '8 punches = 1 free drink',
    });
  });

  it('lands a visit on the card it filled, and the rest on a new card with other slots', () => {
    const landed = checkInVisitOf({
      visit,
      cafe: cafeRow,
      brand: { ...brandRow, card_slots: 8 },
      card: { brand_id: BRAND, punches: 2, slots: 8, created_at: '2026-12-01T09:00:00Z' },
      ledger: [
        { visit_id: 'v-9', delta: 3, reason: 'visit' },
        { visit_id: 'v-9', delta: -6, reason: 'card_full' },
      ],
      xp: [],
      seasonTotal: 0,
    });
    expect(landed.card).toEqual({ slots: 6, punchesBefore: 5, nextSlots: 8 });
  });

  it('lands the punches of an event’s perk too, and keeps them apart from the drinks', () => {
    const ledger = [
      { visit_id: 'v-9', delta: 3, reason: 'visit' },
      { visit_id: 'v-9', delta: 3, reason: 'event_perk' },
      { visit_id: 'v-9', delta: -6, reason: 'card_full' },
    ];
    const landed = checkInVisitOf({
      visit,
      cafe: cafeRow,
      brand: brandRow,
      card: { brand_id: BRAND, punches: 4, slots: 6, created_at: '2026-12-01T09:00:00Z' },
      ledger,
      xp: [
        { season_id: 's-1', delta: 30, source: 'visit' },
        { season_id: 's-1', delta: 30, source: 'event' },
        { season_id: 's-1', delta: 50, source: 'challenge' },
      ],
      seasonTotal: 110,
    });
    expect(landed).toMatchObject({
      punches: 3,
      perkPunches: 3,
      card: { slots: 6, punchesBefore: 4 },
      xp: { added: 110, fromDrinks: 30, fromChallenges: 50 },
    });
    expect(successHeadline(landed)).toBe('6 punches added');
    expect(visitPunches('v-9', ledger)).toBe(6);
  });

  it('says when the daily XP limit held drinks back', () => {
    const landed = checkInVisitOf({
      visit,
      cafe: cafeRow,
      brand: brandRow,
      card: { brand_id: BRAND, punches: 3, slots: 6, created_at: '2026-12-01T09:00:00Z' },
      ledger: [{ visit_id: 'v-9', delta: 3, reason: 'visit' }],
      xp: [{ season_id: 's-1', delta: 10, source: 'visit' }],
      seasonTotal: 40,
    });
    expect(landed.card.punchesBefore).toBe(0);
    expect(landed.xp.drinksCounted).toBe(1);
  });
});
