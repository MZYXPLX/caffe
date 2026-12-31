// The world as a whole: its parts, their versions, settings, clock and place.
import type { AuthPart } from './auth';
import type { CataloguePart } from './catalogue';
import type { ChatsPart } from './chats';
import type { CommunitiesPart } from './communities';
import type { CounterPart } from './counter';
import type { DoorPart } from './door';
import type { CheckInsPart } from './checkIns';
import type { FriendsPart } from './friends';
import type { HangoutsPart } from './hangouts';
import type { InboxPart } from './inbox';
import type { LoyaltyPart } from './loyalty';
import type { OwnerPart } from '../owner';
import type { PagesPart } from './pages';
import type { PaymentsPart } from './payments';
import type { PersonPart } from './person';
import type { ReviewsPart } from '../reviews';
import type { SeasonPart } from './season';
import type { VerificationPart } from './verification';

/** Where the app's services come from: the world on the phone, or the caffe-dev test server. */
export type Services = 'simulated' | 'server';

/**
 * Which phone the owner is holding: a customer's, or the café's counter phone (D44). One phone
 * plays both, and each keeps its own sign-in while the other shows.
 */
export type Side = 'customer' | 'counter';

/**
 * The preview page's Connection switch. offline: the app was open before, so what it kept shows.
 * nothingSaved: offline, and never opened before. down: the server does not answer.
 */
/** `slow`: answers take a while, over what the phone kept; `slowFirst`: over nothing kept. */
export type Connection = 'online' | 'offline' | 'nothingSaved' | 'down' | 'slow' | 'slowFirst';

export type SettingsPart = {
  services: Services;
  /** Left out: online. */
  connection?: Connection;
  /** When the connection last changed, on the world's clock. */
  connectionAt?: number;
  /** This version is too old for the server (18.10). */
  oldVersion?: boolean;
  /** 'counter' only while a counter phone is set up (`CounterPart.phone`). */
  side: Side;
  /** What the simulated barista does while a customer is played. */
  counter: {
    /** Drinks scanned once a pass shows; 0 means nobody scans. */
    scanDrinks: number;
    /** Whether a reward code that shows is redeemed. */
    redeem: boolean;
    /** Whether an event's host scans a ticket that shows, while it can be scanned (11.2). */
    scanTicket?: boolean;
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

export type World = {
  settings: SettingsPart;
  clock: ClockPart;
  place: PlacePart;
  auth: AuthPart;
  counter: CounterPart;
  loyalty: LoyaltyPart;
  inbox: InboxPart;
  catalogue: CataloguePart;
  reviews: ReviewsPart;
  communities: CommunitiesPart;
  season: SeasonPart;
  owner: OwnerPart;
  person: PersonPart;
  pages: PagesPart;
  verification: VerificationPart;
  friends: FriendsPart;
  chats: ChatsPart;
  hangouts: HangoutsPart;
  payments: PaymentsPart;
  checkIns: CheckInsPart;
  door: DoorPart;
};

export type PartName = keyof World;

export const PART_NAMES: readonly PartName[] = [
  'settings',
  'clock',
  'place',
  'auth',
  'counter',
  'loyalty',
  'inbox',
  'catalogue',
  'reviews',
  'communities',
  'season',
  'owner',
  'person',
  'pages',
  'verification',
  'friends',
  'chats',
  'hangouts',
  'payments',
  'checkIns',
  'door',
];

/**
 * Each part's shape version. Bump one when its shape changes: a saved part of an older version
 * starts afresh from the start, and the other parts are kept. S2 renamed Grove's staff across
 * parts, so every part went to 2 together.
 */
export const PART_VERSIONS: Record<PartName, number> = {
  settings: 2,
  clock: 2,
  place: 2,
  auth: 2,
  counter: 1,
  // 3: the field's top three as board 11.1 draws them, and challenge XP (N8).
  loyalty: 3,
  inbox: 2,
  catalogue: 3,
  // 2: who accepted the review terms. 3: which are from a check-in.
  reviews: 3,
  // 2: approval and walk-ins on every event. 3: a community's photos one by one, and one answer about
  // showing your name. 4: whether a café was asked, events at a café without a card, and no host with a
  // place. 5: being there stands by itself, and the month's guests.
  communities: 5,
  season: 1,
  owner: 1,
  person: 1,
  // 2: requests to join are in the hangouts part. 3: more people to meet.
  pages: 3,
  // 2: the communities' people are verified. 3: two more of them.
  verification: 3,
  friends: 1,
  chats: 1,
  // 2: hangouts that are on now.
  hangouts: 2,
  payments: 1,
  checkIns: 1,
  door: 1,
};

/** JSON, as the server's functions answer. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export type JsonObject = { [key: string]: Json };
