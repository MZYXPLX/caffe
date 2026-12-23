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
  SeasonChallenges,
  SeasonPeople,
  Wallet,
  WalletCard,
} from './types';
import type { PunchShare } from './types/friends';
import type { MyPage, PersonPage } from './types/people';

/** Every read with a copy. The last three have one for each id: `cafe:<id>`. */
export type Kept = {
  home: Home;
  wallet: Wallet;
  explore: Explore;
  communities: CommunitiesTab;
  people: SeasonPeople;
  challenges: SeasonChallenges;
  board: CommunityBoard;
  ownPage: PersonPage;
  myPage: MyPage;
  /**
   * What the person gave and got: lines of a card's history, true whenever they are read. The friends
   * themselves have no copy, for either side can end it unseen. Nor has an order that can be shared.
   */
  punchShares: PunchShare[];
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
 * Never from a copy, however it is marked: places at an event, its button, who is checked, a code, and
 * whether an order's punches can still be shared, and with whom.
 */
export const NEVER_FROM_A_COPY = [
  'placesLeft',
  'going',
  'button',
  'verified',
  'verification',
  'codeFor',
  'canShare',
  'canReceive',
] as const;

/**
 * Only under the line that says how old the copy is: a reward (ready, used or run out) and the tick.
 * Without internet the reward's code still works (18.5), so there it has to show.
 */
export const ONLY_WITH_ITS_AGE = ['rewards', 'rewardReady', 'scanned'] as const;

type Hidden = (typeof NEVER_FROM_A_COPY)[number] | (typeof ONLY_WITH_ITS_AGE)[number];
const never: ReadonlySet<string> = new Set(NEVER_FROM_A_COPY);
const withAge: ReadonlySet<string> = new Set(ONLY_WITH_ITS_AGE);

/** An empty list and a plain no promise nothing: they stay, so nothing is held open for them. */
const saysNothing = (value: unknown) =>
  value === false || (Array.isArray(value) && value.length === 0);

/**
 * A copy as a screen may show it, with what may have changed as null. `old`: under the line that says
 * how old it is; else while the fresh answer is on its way.
 */
export function fromCopy<T>(copy: T, old: boolean): T {
  if (Array.isArray(copy)) return copy.map((item) => fromCopy(item as unknown, old)) as T;
  if (!copy || typeof copy !== 'object') return copy;
  const all = copy as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(all)) {
    const hide = never.has(name) || (!old && withAge.has(name) && !saysNothing(value));
    out[name] = hide ? null : fromCopy(value, old);
  }
  // A full card is a reward that waits, said in cups (PunchCard). On the map null means no card at
  // all (MapCafe), so there it is the empty card behind the reward: the café keeps its pink ring.
  const { punches, slots } = all;
  if (!old && typeof punches === 'number' && typeof slots === 'number' && punches >= slots) {
    out.punches = 'rewardReady' in all ? 0 : null;
  }
  return out as T;
}

/** The fields in T, at any depth, that would have to be hidden and cannot be, and any function. */
type Unsafe<T> = T extends (...args: never[]) => unknown
  ? 'a function'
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
