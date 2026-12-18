// The invented people and brands of the simulated world, and the visits that happened before it
// began (canvas 8a to 8d, 2 and 2b). Ayesha holds the four cards the boards draw: Lantern, a chain
// of two cafés, whose reward expires in 5 days; Grove Coffee at 4 of 6, its history as board 8b
// lists it; Oakline at 3 of 10; and Ferrow, started at the counter with nothing since. Hira was
// added at the Grove counter a moment ago. Every café, person and number is invented.
import { ferrow, groveCoffee, juniper, lantern, lanternModelTown, oakline } from './cafes';
import { CITY_CAFES } from './explore';

/** A café brand's card: one café, or a chain whose cafés share it (D48). */
export type BrandTerms = {
  id: string;
  name: string;
  shortName: string;
  cafeIds: string[];
  /** Set by the café, 6 to 12. */
  slots: number;
  /** What a full card gives, in the café's words: "1 standard drink". */
  rewardItem: string;
  rewardNote: string | null;
  /** Drinks one scan may carry (D23). */
  maxDrinks: number;
};

const STANDARD = '1 standard drink';

/** The brands with words of their own; every other café is a brand of one, as the map says. */
const NAMED: BrandTerms[] = [
  {
    id: 'grove',
    name: 'Grove Coffee',
    shortName: 'Grove',
    cafeIds: [groveCoffee.id],
    slots: 6,
    rewardItem: STANDARD,
    // The canvas's own words (board 8c).
    rewardNote:
      "A standard drink is any regular hot or iced drink on Grove's menu. Extras like a large size or syrup cost more.",
    maxDrinks: 20,
  },
  {
    id: 'lantern',
    name: 'Lantern',
    shortName: 'Lantern',
    cafeIds: [lantern.id, lanternModelTown.id],
    slots: 8,
    // Lantern's own wording, as Home shows it.
    rewardItem: '1 free drink',
    rewardNote: null,
    maxDrinks: 20,
  },
];

const named = new Set(NAMED.flatMap((brand) => brand.cafeIds));

export const BRANDS: readonly BrandTerms[] = [
  ...NAMED,
  ...CITY_CAFES.filter((cafe) => !named.has(cafe.id)).map((cafe) => ({
    id: cafe.id,
    name: cafe.name,
    shortName: cafe.shortName,
    cafeIds: [cafe.id],
    slots: cafe.slots,
    rewardItem: STANDARD,
    rewardNote: null,
    maxDrinks: 20,
  })),
];

export const brandOfCafe = (cafeId: string): BrandTerms | undefined =>
  BRANDS.find((brand) => brand.cafeIds.includes(cafeId));

/** "6 punches = 1 standard drink". */
export const rewardTextOf = (brand: Pick<BrandTerms, 'slots' | 'rewardItem'>) =>
  `${brand.slots} punches = ${brand.rewardItem}`;

export type StaffMember = {
  id: string;
  cafeId: string;
  role: 'owner' | 'barista';
  /** In full, as the counter's name list shows it: "Bilal Ahmed". */
  name: string;
  /** Their own customer account, if they have one: staff earn nothing at their own café. */
  userId: string | null;
  /** Invented, and shown on the preview page so the owner can unlock (S2). Never a real PIN. */
  pin: string | null;
  /** No longer works there: still named in old visits, and off the name list. */
  left?: boolean;
};

const barista = (id: string, cafeId: string, name: string, pin: string | null): StaffMember => ({
  id,
  cafeId,
  role: 'barista',
  name,
  userId: null,
  pin,
});

/** Grove's staff and their PINs are the canvas's (19a) and the test server's (supabase/seed.sql). */
const NAMED_STAFF: StaffMember[] = [
  barista('bilal', groveCoffee.id, 'Bilal Ahmed', '2222'),
  barista('sana', groveCoffee.id, 'Sana Javed', '3333'),
  // Board 8b's history names Hamza, who is not on board 19a's name list: someone who has left.
  { ...barista('hamza', groveCoffee.id, 'Hamza Iqbal', null), left: true },
  {
    id: 'hina',
    cafeId: groveCoffee.id,
    role: 'owner',
    name: 'Hina Saleem',
    userId: 'hina',
    pin: '1111',
  },
  barista('mahnoor', lantern.id, 'Mahnoor Shah', '4444'),
  barista('usman', lanternModelTown.id, 'Usman Tariq', '5555'),
  barista('zoya', oakline.id, 'Zoya Haider', '6666'),
  barista('imran', ferrow.id, 'Imran Yousaf', '7777'),
];

const MORE_NAMES = [
  'Ali Raza',
  'Mehwish Anwar',
  'Kamran Butt',
  'Rabia Nadeem',
  'Danish Aslam',
  'Amna Farooq',
  'Faisal Mirza',
  'Iqra Latif',
];

/** Every café has someone at its counter: the named staff, and one barista at each other café. */
export const STAFF: readonly StaffMember[] = [
  ...NAMED_STAFF,
  ...CITY_CAFES.filter((cafe) => !NAMED_STAFF.some((s) => s.cafeId === cafe.id)).map((cafe, i) =>
    barista(`${cafe.id}-barista`, cafe.id, MORE_NAMES[i % MORE_NAMES.length]!, '8888'),
  ),
  // Owners of the cafés that host community events, who answer event requests (14.3, 17.1).
  {
    id: 'nadia',
    cafeId: juniper.id,
    role: 'owner',
    name: 'Nadia Karim',
    userId: null,
    pin: '9999',
  },
  {
    id: 'tariq',
    cafeId: lantern.id,
    role: 'owner',
    name: 'Tariq Mehmood',
    // His own account, so he can open Manage café for both Lantern cafés (14.1's café switch).
    userId: 'tariq',
    pin: '9898',
  },
  {
    id: 'rehan',
    cafeId: oakline.id,
    role: 'owner',
    name: 'Rehan Qadir',
    userId: null,
    pin: '9797',
  },
];

/** The simulated barista, who scans at a café while a customer is played: the first one there. */
export const counterStaffAt = (cafeId: string): StaffMember | undefined => {
  const here = STAFF.filter((s) => s.cafeId === cafeId && !s.left);
  return here.find((s) => s.role === 'barista') ?? here[0];
};

export type Person = {
  id: string;
  phone: string;
  name: string;
  area: string;
};

export const AYESHA: Person = {
  id: 'ayesha',
  phone: '+923000000011',
  name: 'Ayesha Rana',
  area: 'Gulberg III',
};
export const HIRA: Person = {
  id: 'hira',
  phone: '+923000000012',
  name: 'Hira Javed',
  area: 'Gulberg III',
};
/** Grove's owner, who has a customer account too and earns nothing at Grove. */
export const HINA: Person = {
  id: 'hina',
  phone: '+923000000013',
  name: 'Hina Saleem',
  area: 'Gulberg III',
};

export const PEOPLE: readonly Person[] = [AYESHA, HIRA, HINA];

/** A visit before the world began: so many days before it started, at a time of day. */
export type PastVisit = {
  userId: string;
  cafeId: string;
  daysAgo: number;
  hour: number;
  minute: number;
  drinks: number;
  /** The barista; null where the history names none. */
  staffId: string | null;
  /** Added at the counter by phone, or a scan of the pass. */
  method: 'pass' | 'phone';
};

const visit = (
  userId: string,
  cafeId: string,
  daysAgo: number,
  [hour, minute]: [number, number],
  drinks: number,
  staffId: string | null,
  method: 'pass' | 'phone' = 'pass',
): PastVisit => ({ userId, cafeId, daysAgo, hour, minute, drinks, staffId, method });

/** Oldest first. Each card starts with the visit at the counter that added the customer. */
export const PAST_VISITS: readonly PastVisit[] = [
  // Lantern: filled across both cafés 85 days ago, so its reward expires in 5 days.
  visit('ayesha', lanternModelTown.id, 150, [17, 20], 1, null, 'phone'),
  visit('ayesha', lantern.id, 130, [9, 10], 3, 'mahnoor'),
  visit('ayesha', lanternModelTown.id, 110, [18, 45], 2, 'usman'),
  // Grove at 4 of 6, since 3 Sep when it is 15 Dec (board 8b).
  visit('ayesha', groveCoffee.id, 103, [16, 30], 1, null, 'phone'),
  visit('ayesha', lantern.id, 85, [18, 10], 2, 'mahnoor'),
  visit('ayesha', groveCoffee.id, 64, [8, 5], 2, 'hamza'),
  visit('ayesha', groveCoffee.id, 52, [8, 40], 1, 'bilal'),
  visit('ayesha', oakline.id, 40, [12, 15], 2, null, 'phone'),
  visit('ayesha', oakline.id, 9, [15, 40], 1, 'zoya'),
  // Started at the counter six days ago, with nothing since.
  visit('ayesha', ferrow.id, 6, [11, 20], 1, null, 'phone'),
];

/** Ayesha's XP this season, as Home draws it: #47 with 890 XP, 30 behind #46. */
export const AYESHA_SEASON_XP = 890;

/** How long before the world began Hira was added at the Grove counter. */
export const HIRA_ADDED_MINUTES_AGO = 3;

/**
 * The rest of this season's board: invented people's XP, best first. Ayesha's 890 is #47, with #46
 * on 920 and #45 on 935, as the check-in boards draw it (7b).
 */
export function fieldXp(): number[] {
  const above = [935, 920];
  for (let xp = 950; above.length < 46; xp += 35) above.unshift(xp);
  const below: number[] = [];
  for (let xp = 875; below.length < 40; xp -= 20) below.push(Math.max(10, xp));
  return [...above, ...below];
}
