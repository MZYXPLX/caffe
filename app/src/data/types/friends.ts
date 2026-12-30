// Friends, and sharing an order's punches with them (D128). The server half is
// docs/contracts/friends.md. Whether a punch can still be shared, and what a share does to a reward,
// always comes from the source at that moment, never from a saved copy.

/** As others see somebody: the first name. `photo` is null for none, and the initials show. */
export type FriendTag = { id: string; name: string; initials: string; photo: string | null };
export type Friend = FriendTag & {
  /** When the two became friends (ISO). */
  since: string;
};

/** The code to show now. The QR code is drawn from `link`. */
export type FriendCode = {
  link: string;
  /** After this nobody can scan it (ISO). */
  expiresAt: string;
  /** When to ask for the next one, a minute before (ISO). */
  refreshAt: string;
};

/** What scanning a code did. `wrong_code` never says why: it ran out, or never was one. */
export type AddFriendResult =
  | { status: 'added' | 'already'; friend: FriendTag }
  | { status: 'wrong_code' | 'yourself' }
  | { status: 'you_blocked'; person: FriendTag }
  | { status: 'wait'; tryAgainAt: string }
  | { status: 'day_limit'; whose: 'yours' | 'theirs'; tryAgainAt: string };

/** Whose code a link is: as others see them, with no id, because nobody is added yet. */
export type CodePerson = Omit<FriendTag, 'id'>;

/**
 * What looking at a code says, before anybody is added. `wrong_code` is every code that adds nobody
 * and never says which: it ran out, never was one, or they are friends already.
 */
export type LookResult =
  | { status: 'person'; person: CodePerson }
  | { status: 'wrong_code' | 'yourself' }
  | { status: 'you_blocked'; person: CodePerson }
  | { status: 'wait'; tryAgainAt: string };

/** An order of the last 24 hours, with what is left of it to share. */
export type ShareOrder = {
  visitId: string;
  cafe: { id: string; name: string };
  brandId: string;
  at: string;
  /** The last moment to share (ISO). */
  until: string;
  drinks: number;
  shared: number;
  /** 0 once anything of the order was shared: an order is shared once, also when punches are left in it. */
  canShare: number;
};

/** `person` is null when they left, or when either blocked the other. */
export type ShareMade = { id: string; person: FriendTag | null; punches: number; at: string };

/**
 * The payer's card after sharing so many punches, and the rewards that go away with them. `rewardText` is
 * what one gives, in the café's words: "1 free drink".
 */
export type ShareAfter = {
  punches: number;
  card: { slots: number; punches: number };
  loses: { id: string; rewardText: string }[];
};

export type ShareOptions = ShareOrder & {
  friends: (FriendTag & { canReceive: boolean })[];
  shares: ShareMade[];
  /** For sharing 1, 2, … `canShare` punches, in that order: empty when nothing can be shared. */
  after: ShareAfter[];
};

export type ShareWish = { personId: string; punches: number };
/** `item` is what it gives, in the café's words: "1 free drink". */
export type LostReward = { id: string; item: string };

/** What sharing would do to the payer's own card. */
export type SharePreview = {
  punches: number;
  /** Always 0: an order is shared once. */
  canShareAfter: number;
  card: { slots: number; punches: number };
  /** The rewards that go away. */
  loses: LostReward[];
};

/** Why nothing was shared. */
export type ShareRefusal =
  | 'not_found'
  | 'undone'
  | 'changed'
  | 'too_late'
  /** An order is shared once, and this one was. */
  | 'already_shared'
  | 'not_enough'
  | 'not_friends'
  | 'cannot_receive'
  | 'signed_out'
  /** Something the app should not have sent. */
  | 'refused';

export type ShareAnswer<T> = { ok: true; data: T } | { ok: false; reason: ShareRefusal };
export type ShareDone = {
  punches: number;
  shares: ShareMade[];
  card: { slots: number; punches: number; rewardsReady: number };
};

/** One share, given or got, for the card's history in Wallet. */
export type PunchShare = {
  id: string;
  way: 'given' | 'received';
  person: FriendTag | null;
  punches: number;
  /** How many of them came back when the order was undone. */
  takenBack: number;
  cafe: { id: string; name: string };
  brandId: string;
  at: string;
};

/** A code to scan where there is no second phone. On the simulated world only. */
export type SimulatedFriendCode = { label: string; note: string; read: () => Promise<string> };

export type FriendsSource = {
  /** Null where there is no data or nobody is signed in, as everywhere below. */
  code(): Promise<FriendCode | null>;
  /** Whose code it is. It adds nobody, and the code works on as before. */
  look(code: string): Promise<LookResult | null>;
  add(code: string): Promise<AddFriendResult | null>;
  /** By name. */
  list(): Promise<Friend[] | null>;
  /** Quiet: nobody is told. */
  remove(id: string): Promise<void>;
  /** The newest first; only those with something to share, or something shared. */
  orders(): Promise<ShareOrder[] | null>;
  /** Null when there is no such order of theirs. */
  options(visitId: string): Promise<ShareOptions | null>;
  preview(visitId: string, wishes: ShareWish[]): Promise<ShareAnswer<SharePreview>>;
  /**
   * `loses`: the rewards the person was told go away (those of `after`). The same `requestId` shares
   * once, however often it is sent.
   */
  share(
    visitId: string,
    wishes: ShareWish[],
    loses: string[],
    requestId: string,
  ): Promise<ShareAnswer<ShareDone>>;
  /** What the person gave and got, the newest first. */
  history(): Promise<PunchShare[] | null>;
  simulatedCodes?(): Promise<SimulatedFriendCode[]>;
};

const none = async () => null;
const refused = async () => ({ ok: false as const, reason: 'signed_out' as const });

export const emptyFriends: FriendsSource = {
  code: none,
  look: none,
  add: none,
  list: none,
  remove: async () => {},
  orders: none,
  options: none,
  preview: refused,
  share: refused,
  history: none,
};
