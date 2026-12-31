// What the phone keeps of a read, and what of it a screen may show before the server has answered
// (owner's direction 2). A copy shows first and the fresh answer replaces it, so a copy must never
// say something that may have changed as if it were so now.
//
// The rule is by the name of the field, here and nowhere else: `useData` hands every copy through
// `fromCopy`, so a screen gets null for these and cannot act on them. A new read with a copy goes in
// `Kept`; the type check at the bottom then fails until each such field in it can be null.
import type {
  CafePage,
  CommunitiesTab,
  CommunityBoard,
  CommunityPage,
  Explore,
  Home,
  MostVisited,
  SeasonChallenges,
  SeasonPeople,
  Wallet,
  WalletCard,
} from './types';
import type { CheckIn, FriendAtCafe } from './types/checkIn';
import type { PunchShare } from './types/friends';
import type { HangoutPage, HangoutsTab, NearHangouts } from './types/hangouts';
import type { MyPage, PersonPage } from './types/people';
import { dayOnlyCafe, dayOf, endOfDay, eventBy, namesPlace } from './eventDay';

/** Every read with a copy. The last three have one for each id: `cafe:<id>`. */
export type Kept = {
  home: Home;
  wallet: Wallet;
  explore: Explore;
  communities: CommunitiesTab;
  people: SeasonPeople;
  challenges: SeasonChallenges;
  board: CommunityBoard;
  /** 12.24: names of communities and two numbers each, and nothing of an event. */
  mostVisited: MostVisited;
  ownPage: PersonPage;
  myPage: MyPage;
  /**
   * What the person gave and got: lines of a card's history, true whenever they are read. The friends
   * themselves have no copy, for either side can end it unseen. Nor has an order that can be shared.
   */
  punchShares: PunchShare[];
  /**
   * The Hangouts tab: titles, days and areas of planned ones, never where, and none that is on now. One
   * hangout's page has no copy, for the place is on it: somebody who was taken out must not find it on
   * their phone. Nor has the line above the map: it is about now.
   */
  hangouts: HangoutsTab;
  /** The cafés they asked for a punch card at (8.15): asking cannot be taken back, so it stays true. */
  cardAsks: string[];
  /** From the wallet's copy. */
  card: WalletCard;
  /** This launch only, as `community`. An event's page has no copy: it is all places and buttons. */
  cafe: CafePage;
  community: CommunityPage;
};
export type KeptName = keyof Kept;

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** The names a read of T may be kept under: only those whose copy is a T. */
export type CopyKey<T> = {
  [N in KeptName]: Same<Kept[N], NonNullable<T>> extends true ? N | `${N}:${string}` : never;
}[KeptName];

/**
 * Never from a copy, however it is marked: places at an event, its button, its price, what the person
 * pays there and until when, who is checked, a code, whether an order's punches can still be shared,
 * and with whom, whether they may review a café, and where a hangout is, who comes to it and which of
 * theirs is on now.
 */
export const NEVER_FROM_A_COPY = [
  'placesLeft',
  'going',
  'button',
  'price',
  'payment',
  'verified',
  'verification',
  'codeFor',
  'canShare',
  'canReceive',
  'reviewAccess',
  'where',
  'coming',
  'ownNow',
] as const;

/**
 * Only under the line that says how old the copy is: a reward (ready, used or run out) and the tick.
 * Without internet the reward's code still works (18.5), so there it has to show.
 */
export const ONLY_WITH_ITS_AGE = ['rewards', 'rewardReady', 'scanned'] as const;

type Hidden = (typeof NEVER_FROM_A_COPY)[number] | (typeof ONLY_WITH_ITS_AGE)[number];
const never: ReadonlySet<string> = new Set(NEVER_FROM_A_COPY);
const withAge: ReadonlySet<string> = new Set(ONLY_WITH_ITS_AGE);

/**
 * Where and when an event is: never from a copy. Who may know it can change while the phone is away
 * (they are no longer verified, an event became one for women), so a copy says the day and the city.
 * An event for women is not in a copy at all. `undefined`: this is not an event.
 */
function eventInCopy(all: Record<string, unknown>): Record<string, unknown> | null | undefined {
  const { title, startsAt, cafe, community } = all;
  if (typeof title !== 'string' || typeof startsAt !== 'string') return undefined;
  if (!cafe || typeof cafe !== 'object') return undefined;
  if (all.audience === 'women') return null;
  // A place that is held runs out while the phone is away: a copy says nothing of it.
  const { status } = (all.mine ?? {}) as { status?: string };
  const mine = status === 'held' ? { mine: { status: 'none' } } : {};
  // Read by a person who was told no more than this.
  if (all.dayOnly === true) return { ...all, ...mine };
  // Whether its café has a card says something of where it is.
  const { cafeHasCard: _, ...rest } = all;
  const { name, shortName, city } = cafe as Record<'name' | 'shortName' | 'city', string>;
  const by = typeof community === 'string' ? community : (community as { name?: string })?.name;
  const names = [name, shortName];
  return {
    ...rest,
    ...mine,
    title: namesPlace(title, names) ? (by ? eventBy(by) : '') : title,
    cafe: dayOnlyCafe(city),
    ...('place' in all ? { place: null } : {}),
    startsAt: dayOf(startsAt),
    ...(typeof all.endsAt === 'string' ? { endsAt: endOfDay(startsAt) } : {}),
    dayOnly: true,
  };
}

/**
 * A hangout says no more in a copy than to somebody who was not checked: the title, the day and the
 * area. Who started it, the time and how it stands with this person may all have changed. One for women
 * is not in a copy at all, nor one that is on now. `undefined`: this is not a hangout.
 */
function hangoutInCopy(all: Record<string, unknown>): Record<string, unknown> | null | undefined {
  if (!('womenOnly' in all) || !('locked' in all)) return undefined;
  if (all.womenOnly !== false || all.now === true) return null;
  const unknown = {
    startsAt: null,
    until: null,
    where: null,
    coming: null,
    starter: null,
    mine: null,
    waiting: null,
  };
  return 'place' in all
    ? { ...all, ...unknown, place: null, chatId: null, guests: [] }
    : { ...all, ...unknown };
}

/**
 * Where somebody is at a café: a friend who let this person see it, or the person's own check-in. Never
 * on the phone, whatever read it is in (docs/contracts/check-in.md).
 */
const saysWhoIsWhere = (all: Record<string, unknown>): boolean =>
  'cafe' in all && 'until' in all && ('person' in all || ('share' in all && 'on' in all));

/** The Hangouts tab: what is on now is in no copy, and one written before there was any gets the names. */
const hangoutsInCopy = (all: Record<string, unknown>) =>
  'own' in all && 'yours' in all && 'open' in all ? { ownNow: null, onNow: [] } : null;

/** Lists that are about where events are: the map's and a café's events, past ones, usual cafés. */
const LISTS_OF_PLACES: ReadonlySet<string> = new Set([
  'events',
  'past',
  'meetsAt',
  'announcements',
]);

/** Such a list, or the names of the cafés a community met at on the board. */
const saysWhere = (name: string, value: unknown): boolean =>
  Array.isArray(value) &&
  (LISTS_OF_PLACES.has(name) || (name === 'cafes' && typeof value[0] === 'string'));

/** A community's photos: a link to one has run out by the time a copy is read. */
const withoutLinks = (photos: unknown): unknown =>
  Array.isArray(photos)
    ? photos.map((p: unknown) =>
        p && typeof p === 'object' && 'path' in p && 'uri' in p ? { ...p, uri: null } : p,
      )
    : photos;

/**
 * A read as the phone may keep it: nothing in it says when or where an event or a hangout is, or who is
 * at a café.
 */
export function withoutPlaces<T>(copy: T): T {
  if (Array.isArray(copy)) {
    return copy
      .map((item) => withoutPlaces(item as unknown))
      .filter((item, i) => item !== null || copy[i] === null) as T;
  }
  if (!copy || typeof copy !== 'object') return copy;
  const all = copy as Record<string, unknown>;
  if (saysWhoIsWhere(all)) return null as T;
  const hangout = hangoutInCopy(all);
  const event = hangout === undefined ? eventInCopy(all) : hangout;
  if (event === null) return null as T;
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries({ ...(event ?? copy), ...hangoutsInCopy(all) })) {
    out[name] = saysWhere(name, value)
      ? []
      : withoutPlaces(name === 'photos' ? withoutLinks(value) : value);
  }
  // The café a community usually meets at, on its row of the Communities tab.
  if ('meetsAt' in out && !Array.isArray(out.meetsAt)) out.meetsAt = null;
  return out as T;
}

/** An empty list and a plain no promise nothing: they stay, so nothing is held open for them. */
const saysNothing = (value: unknown) =>
  value === false || (Array.isArray(value) && value.length === 0);

/**
 * A copy as a screen may show it, with what may have changed as null. `old`: under the line that says
 * how old it is; else while the fresh answer is on its way.
 */
export function fromCopy<T>(copy: T, old: boolean): T {
  // Copies written before `withoutPlaces` was there still have times and cafés in them.
  return hidden(withoutPlaces(copy), old);
}

function hidden<T>(copy: T, old: boolean): T {
  if (Array.isArray(copy)) return copy.map((item) => hidden(item as unknown, old)) as T;
  if (!copy || typeof copy !== 'object') return copy;
  const all = copy as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(all)) {
    const hide = never.has(name) || (!old && withAge.has(name) && !saysNothing(value));
    out[name] = hide ? null : hidden(value, old);
  }
  // A punch card's rewards stay as rows that say they are saved (WalletCard), for the wallet never says
  // from a copy that one is ready.
  if (Array.isArray(all.rewards) && Array.isArray(all.history) && 'brand' in all) {
    out.savedRewards = hidden(all.rewards as unknown, old);
  }
  // A full card is a reward that waits, said in cups (PunchCard). On the map null means no card at
  // all (MapCafe), so there it is the empty card behind the reward: the café keeps its pink ring.
  const { punches, slots } = all;
  if (!old && typeof punches === 'number' && typeof slots === 'number' && punches >= slots) {
    out.punches = 'rewardReady' in all ? 0 : null;
  }
  return out as T;
}

/** What in T, at any depth, would have to be hidden and cannot be, where somebody is, and any function. */
type Unsafe<T> = T extends (...args: never[]) => unknown
  ? 'a function'
  : T extends CheckIn | FriendAtCafe | HangoutPage | NearHangouts
    ? 'where somebody is'
    : T extends readonly (infer Item)[]
      ? Unsafe<Item>
      : T extends object
        ? {
            [K in keyof T]-?: K extends Hidden ? (null extends T[K] ? never : K) : Unsafe<T[K]>;
          }[keyof T]
        : never;

/** Does not compile while a kept read holds one of the fields above as a value that cannot be null. */
export const EVERY_COPY_CAN_BE_HIDDEN: [Unsafe<Kept[KeptName]>] extends [never]
  ? true
  : Unsafe<Kept[KeptName]> = true;
