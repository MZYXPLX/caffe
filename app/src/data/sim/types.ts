// The simulated world's parts (D63). Each part is plain data, saved on its own and given its own
// version, so a later step can add a part (communities, events, RSVPs, reviews, challenges,
// seasons) without wiping the others. Dates are ISO strings; times in rules are milliseconds.

/** Where the app's services come from: the world on the phone, or the caffe-dev test server. */
export type Services = 'simulated' | 'server';

/** Which side of the counter the phone shows. S2 opens the counter phone for staff. */
export type PlayAs = { side: 'customer' } | { side: 'staff'; staffId: string };

export type SettingsPart = {
  services: Services;
  playAs: PlayAs;
  /** What the simulated barista does while the counter screens wait for S2. */
  counter: {
    /** Drinks scanned once a pass shows; 0 means nobody scans. */
    scanDrinks: number;
    /** Whether a reward code that shows is redeemed. */
    redeem: boolean;
  };
};

/** World time is the phone's time plus this offset, a whole number of 30-second code windows. */
export type ClockPart = { offsetMs: number };

/** Where the simulated customer stands. */
export type Location =
  /** In Gulberg III, where the Explore boards stand: 4 min from Grove. */
  | { kind: 'spot' }
  /** Inside a café, well within the 150 m where Check in is offered. */
  | { kind: 'cafe'; cafeId: string }
  /** More than 150 m from every café. */
  | { kind: 'away' }
  | { kind: 'off' }
  /** The phone's own location. */
  | { kind: 'phone' };

export type PlacePart = {
  location: Location;
  /** Where location goes back to when it is turned on again. */
  lastOn: Exclude<Location, { kind: 'off' }>;
};

export type SimAccount = {
  id: string;
  /** E.164, +923001234567. */
  phone: string;
  name: string | null;
  /** The neighbourhood Home names. */
  area: string;
  showName: boolean;
  hiddenFromBoards: boolean;
  createdAt: string;
};

/** A phone signed in to an account, with its check-in secret (base32), as public.devices. */
export type SimDevice = {
  id: string;
  userId: string;
  secret: string;
  createdAt: string;
  revokedAt: string | null;
};

/** A sign-in code sent to a number. */
export type SentCode = { phone: string; code: string; sentAt: number; tries: number };

export type AuthPart = {
  accounts: SimAccount[];
  devices: SimDevice[];
  /** Who is signed in on the customer's phone: the person the screens read. */
  session: { userId: string; deviceId: string } | null;
  codes: SentCode[];
  seq: number;
};

export type VisitMethod = 'pass' | 'phone';

export type SimVisit = {
  id: string;
  userId: string;
  cafeId: string;
  brandId: string;
  /** The staff member who recorded it; null for invented visits before the world began. */
  staffId: string | null;
  drinks: number;
  method: VisitMethod;
  deviceId: string | null;
  codeWindow: number | null;
  at: string;
  undoneAt: string | null;
  undoneStaffId: string | null;
  /** Punches left on the card by this visit: its drinks less the full cards it turned into rewards. */
  punchesNet: number;
  rewardIds: string[];
};

export type SimCard = { userId: string; brandId: string; punches: number; joinedAt: string };

export type SimReward = {
  id: string;
  userId: string;
  brandId: string;
  /** The café whose visit filled the card (D48). */
  cafeId: string;
  visitId: string;
  /** The brand's reward text when the card filled. */
  item: string;
  earnedAt: string;
  expiresAt: string;
  redeemedAt: string | null;
  redeemedCafeId: string | null;
  redeemedStaffId: string | null;
  voidedAt: string | null;
};

export type XpSource = 'visit' | 'first_visit' | 'undo' | 'seed';

/** One row of the append-only XP ledger. */
export type XpRow = {
  id: string;
  userId: string;
  /** "Lahore:2026-12": one season per city per calendar month. */
  season: string;
  delta: number;
  source: XpSource;
  cafeId: string | null;
  visitId: string | null;
  at: string;
  /** For an undo row: the row it reverses. */
  reverses: string | null;
};

export type SimFlag = {
  id: string;
  kind: 'large_order';
  cafeId: string;
  userId: string;
  staffId: string | null;
  visitId: string;
  drinks: number;
  at: string;
};

export type CardInvite = {
  id: string;
  phone: string;
  brandId: string;
  /** The Lahore day it was sent, 2026-12-15: one invite per number, brand and day. */
  day: string;
  visitId: string;
  status: 'sending' | 'sent' | 'failed';
  channel: string | null;
};

/** Season XP of the invented people on the leaderboard: [id, xp, reached at (ms)]. */
export type FieldEntry = [string, number, number];

export type LoyaltyPart = {
  visits: SimVisit[];
  cards: SimCard[];
  rewards: SimReward[];
  xp: XpRow[];
  flags: SimFlag[];
  /** The first result of each recent visit, so a repeat scan returns it (private.visit_results). */
  results: Record<string, Json>;
  /** Adds by phone, per café and request id, so a retry returns the first result. */
  addRequests: { cafeId: string; requestId: string; visitId: string; result: JsonObject }[];
  invites: CardInvite[];
  /** Everyone else on this season's board. */
  field: { season: string; entries: FieldEntry[] };
  seq: number;
};

/** A simulated WhatsApp or SMS message to a number: the owner holds every phone, so all show. */
export type SimMessage = {
  id: string;
  channel: 'whatsapp' | 'sms';
  to: string;
  text: string;
  /** Opens in the app when the banner is tapped. */
  link: string | null;
  at: string;
  bannered: boolean;
};

export type PushKind = 'punch' | 'reward' | 'expiring' | 'redeemed' | 'undone';

/** A push to one person. The banner shows it to the person being played; S4 lists them all. */
export type SimPush = {
  id: string;
  userId: string;
  kind: PushKind;
  title: string;
  body: string;
  link: string | null;
  at: string;
  readAt: string | null;
  bannered: boolean;
  /** What it is about, so a notice is sent once: a reward id for 'expiring'. */
  about: string | null;
};

/** A note from the simulated counter, until S2 shows the barista's own screens. */
export type CounterNote = { id: string; text: string; at: string; bannered: boolean };

export type InboxPart = {
  messages: SimMessage[];
  pushes: SimPush[];
  counter: CounterNote[];
  seq: number;
};

/** A community event at a partner café, as Explore and Home show it until S3. */
export type SimEvent = {
  id: string;
  cafeId: string;
  community: { id: string; name: string; kind: string };
  title: string;
  startsAt: string;
  endsAt: string;
  going: number;
  capacity: number;
};

export type CataloguePart = {
  events: SimEvent[];
  /** The events each person is going to, until S3 brings RSVPs. */
  going: Record<string, string[]>;
  /** Cafés shown as new, with under 5 reviews (board 4d shows Grove so). */
  newCafes: string[];
};

export type World = {
  settings: SettingsPart;
  clock: ClockPart;
  place: PlacePart;
  auth: AuthPart;
  loyalty: LoyaltyPart;
  inbox: InboxPart;
  catalogue: CataloguePart;
};

export type PartName = keyof World;

export const PART_NAMES: readonly PartName[] = [
  'settings',
  'clock',
  'place',
  'auth',
  'loyalty',
  'inbox',
  'catalogue',
];

/**
 * Each part's shape version. Bump one when its shape changes: a saved part of an older version
 * starts afresh from the start, and the other parts are kept.
 */
export const PART_VERSIONS: Record<PartName, number> = {
  settings: 1,
  clock: 1,
  place: 1,
  auth: 1,
  loyalty: 1,
  inbox: 1,
  catalogue: 1,
};

/** JSON, as the server's functions answer. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
