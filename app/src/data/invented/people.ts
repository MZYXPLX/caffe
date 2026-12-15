// The invented people and brands of the simulated world, and the visits that happened before it
// began (canvas 8a to 8d, 2 and 2b). Ayesha holds the four cards the boards draw: Lantern, a chain
// of two cafés, whose reward expires in 5 days; Grove Coffee at 4 of 6, its history as board 8b
// lists it; Oakline at 3 of 10; and Ferrow, started at the counter with nothing since. Hira was
// added at the Grove counter a moment ago. Every café, person and number is invented.
import { ferrow, groveCoffee, lantern, lanternModelTown, oakline } from './cafes';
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
  /** As the counter and the card history show it: "Bilal". */
  name: string;
  /** Their own customer account, if they have one: staff earn nothing at their own café. */
  userId: string | null;
};

const NAMED_STAFF: StaffMember[] = [
  { id: 'bilal', cafeId: groveCoffee.id, role: 'barista', name: 'Bilal', userId: null },
  { id: 'hamza', cafeId: groveCoffee.id, role: 'barista', name: 'Hamza', userId: null },
  { id: 'nadia', cafeId: groveCoffee.id, role: 'owner', name: 'Nadia', userId: 'nadia' },
  { id: 'sana', cafeId: lantern.id, role: 'barista', name: 'Sana', userId: null },
  { id: 'usman', cafeId: lanternModelTown.id, role: 'barista', name: 'Usman', userId: null },
  { id: 'zoya', cafeId: oakline.id, role: 'barista', name: 'Zoya', userId: null },
  { id: 'imran', cafeId: ferrow.id, role: 'barista', name: 'Imran', userId: null },
];

const MORE_NAMES = ['Ali', 'Mehwish', 'Kamran', 'Rabia', 'Danish', 'Amna', 'Faisal', 'Iqra'];

/** Every café has someone at its counter: the named staff, and one barista at each other café. */
export const STAFF: readonly StaffMember[] = [
  ...NAMED_STAFF,
  ...CITY_CAFES.filter((cafe) => !NAMED_STAFF.some((s) => s.cafeId === cafe.id)).map((cafe, i) => ({
    id: `${cafe.id}-barista`,
    cafeId: cafe.id,
    role: 'barista' as const,
    name: MORE_NAMES[i % MORE_NAMES.length]!,
    userId: null,
  })),
];

/** The barista who scans at a café when nobody is chosen: the first one there. */
export const counterStaffAt = (cafeId: string): StaffMember | undefined =>
  STAFF.find((s) => s.cafeId === cafeId && s.role === 'barista') ??
  STAFF.find((s) => s.cafeId === cafeId);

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
/** Grove's owner, who is a customer too: she earns nothing at Grove. */
export const NADIA: Person = {
  id: 'nadia',
  phone: '+923000000013',
  name: 'Nadia Qureshi',
  area: 'Gulberg III',
};

export const PEOPLE: readonly Person[] = [AYESHA, HIRA, NADIA];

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
  visit('ayesha', lantern.id, 130, [9, 10], 3, 'sana'),
  visit('ayesha', lanternModelTown.id, 110, [18, 45], 2, 'usman'),
  // Grove at 4 of 6, since 3 Sep when it is 15 Dec (board 8b).
  visit('ayesha', groveCoffee.id, 103, [16, 30], 1, null, 'phone'),
  visit('ayesha', lantern.id, 85, [18, 10], 2, 'sana'),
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
