// What Profile, Notifications and Help can ask of the data (7.3 to 7.11 and 18.3). Reads answer
// null where there is no data: nobody signed in, or a production build before the server has it.
import type { Cafe } from './types';

/** The five switches of 7.3, in its order. */
export const NOTICE_SWITCHES = ['punches', 'rewards', 'challenges', 'events', 'season'] as const;
export type NoticeSwitch = (typeof NOTICE_SWITCHES)[number];
export type NoticeSwitches = Record<NoticeSwitch, boolean>;

/** What a notification is about: it picks the icon and its colour. */
export type NoticeAbout =
  'punch' | 'reward' | 'challenge' | 'season' | 'event' | 'community' | 'review' | 'cafe';

export type Notice = {
  id: string;
  about: NoticeAbout;
  title: string;
  body: string;
  at: string;
  unread: boolean;
  /** The screen it is about. */
  link: string | null;
};

/** 7.8: Today, This week, and the rest of the 30 days. Empty groups are left out. */
export type NoticeGroup = { label: 'Today' | 'This week' | 'Earlier'; items: Notice[] };

/** 7.3 and 7.4, beside the account's name and its leaderboard switch (lib/profile). */
export type ProfileSettings = {
  userId: string;
  photo: string | null;
  area: string;
  /** The neighbourhoods with partner cafés, to pick a home from. */
  areas: string[];
  switches: NoticeSwitches;
  /** Whether the phone lets the app show notifications at all. */
  phoneAllows: boolean;
  /** The cafés this person owns (7.4). */
  cafes: Cafe[];
  /** The communities they run. */
  organises: { id: string; name: string }[];
};

/** 7.5: what deleting takes, in real numbers. */
export type Losses = {
  cards: number;
  punches: number;
  /** Rewards that are ready, by café: "1 reward ready at Lantern". */
  rewards: { count: number; place: string | null };
  xp: number;
  ranked: boolean;
  communities: number;
  reviews: number;
  /** Events they are going to that have not started: those places go to the waitlist. */
  events: number;
  /** They are the only owner of this café, or the only organiser of this community. */
  blockedBy: { kind: 'cafe' | 'community'; name: string } | null;
};

export type DeleteResult =
  | { ok: true }
  | { ok: false; reason: 'wrong' | 'tooMany' | 'only_owner' | 'only_organiser' | 'signed_out' };

export type ProfileSource = {
  /** 7.8; null when nobody is signed in. */
  notifications(): Promise<NoticeGroup[] | null>;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
  settings(): Promise<ProfileSettings | null>;
  setArea(area: string): Promise<void>;
  setPhoto(uri: string | null): Promise<void>;
  setSwitch(which: NoticeSwitch, on: boolean): Promise<void>;
  /** What the phone says about notifications now, after its question or its settings. */
  setPhoneAllows(allowed: boolean): Promise<void>;
  /** Whether 18.3 is due: after the first punch or Going, and once more after a full card. */
  askDue(): Promise<boolean>;
  /** 18.3 is on screen: it counts as asked. */
  asked(): Promise<void>;
  losses(): Promise<Losses | null>;
  /** Deletes the account when the code is right. Signs out every phone. */
  deleteAccount(code: string): Promise<DeleteResult>;
  /** Everything held about the person, as readable text. */
  exportData(): Promise<string | null>;
};

export const emptyProfile: ProfileSource = {
  notifications: async () => null,
  markRead: async () => {},
  markAllRead: async () => {},
  settings: async () => null,
  setArea: async () => {},
  setPhoto: async () => {},
  setSwitch: async () => {},
  setPhoneAllows: async () => {},
  askDue: async () => false,
  asked: async () => {},
  losses: async () => null,
  deleteAccount: async () => ({ ok: false, reason: 'signed_out' }),
  exportData: async () => null,
};
