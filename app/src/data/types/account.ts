// What Profile, Delete account, Notifications and Ask for notifications (7.3 to 7.8 and 18.3) ask
// of the data. Name, show my name and hide from the leaderboard are the person's own row and stay
// in lib/profile. A read answers null where its source cannot answer yet, and the screen says so.
import type { SignInMethods } from '../../lib/signInMethods';
import type { Provider, SignInReason } from '../../lib/signInProblem';
import type { Notice, NoticeTarget } from './notifications';

/**
 * The switches of 7.3, in its order. `hangouts`: the person's own and the ones they are in, with their
 * messages. `friend_hangouts`: a friend started one at a café.
 */
export const NOTICE_SWITCHES = [
  'punches',
  'rewards',
  'challenges',
  'events',
  'hangouts',
  'friend_hangouts',
  'season',
] as const;
export type NoticeSwitch = (typeof NOTICE_SWITCHES)[number];
export type NoticeSwitches = Record<NoticeSwitch, boolean>;

/** 7.3, beside the person's own row. */
export type AccountSettings = {
  /** Where their photo is, or null for initials. */
  photo: string | null;
  /** False where there is nowhere to keep one yet: Profile then has no way to add it. */
  canChangePhoto: boolean;
  /** Their home neighbourhood, or the words for none yet. */
  area: string;
  /** The neighbourhoods with partner cafés, to pick a home from. */
  areas: string[];
  switches: NoticeSwitches;
  /** Whether this phone lets the app show notifications at all. */
  phoneAllows: boolean;
};

/** 7.5: what deleting takes, in real numbers. */
export type AccountLosses = {
  cards: number;
  punches: number;
  /** Rewards that are ready; `cafe` names the café when they are all at one. */
  rewards: { count: number; cafe: string | null };
  /** This season's XP, and whether it holds a place on the board. */
  xp: number;
  ranked: boolean;
  communities: number;
  reviews: number;
  /** Events ahead they are going to: those places go to the waitlist. */
  events: number;
  /** They are the only owner of this café, or the only organiser of this community. */
  blockedBy: { kind: 'cafe' | 'community'; name: string } | null;
};

export type DeleteResult =
  /** `appleLeft`: Apple still lists the app under the person's name, and only they can end that. */
  | { ok: true; appleLeft?: boolean }
  | {
      ok: false;
      /** `signIn`: the fresh sign-in is too old by now. `newSignIn`: it was added today. */
      reason: 'wrong' | 'tooMany' | 'blocked' | 'unavailable' | 'signIn' | 'newSignIn';
    };

export type SignInAnswer = { ok: true } | { ok: false; reason: SignInReason };

/** How somebody proves that it is them: Google or Apple, or the test login's password. */
export type Proof = Provider | { password: string };

export type AccountSource = {
  /** 7.8: the last 30 days, newest first. */
  notices(): Promise<Notice[] | null>;
  markNoticeRead(id: string): Promise<void>;
  markAllNoticesRead(): Promise<void>;
  /**
   * A push came while the app is open: the list has something new, and so has what it is about when
   * that is a hangout.
   */
  noticeArrived(about?: NoticeTarget | null): void;
  settings(): Promise<AccountSettings | null>;
  setPhoto(uri: string): Promise<void>;
  setArea(area: string): Promise<void>;
  setSwitch(which: NoticeSwitch, on: boolean): Promise<void>;
  /** The phone's own question; where it was refused before, the phone's settings. */
  turnOnNotifications(): Promise<void>;
  /** Whether 18.3 is due: after the first punch or Going, once more after a full card, then never. */
  askDue(): Promise<boolean>;
  /** 18.3 is on screen: it counts as asked. */
  markAsked(): Promise<void>;
  losses(): Promise<AccountLosses | null>;
  /** The person's own Google and Apple sign-ins. */
  signIns(): Promise<SignInMethods | null>;
  /** Adds the other one, with the phone's own sheet. */
  addSignIn(provider: Provider): Promise<SignInAnswer>;
  /** Delete account: a fresh sign-in, which has to be the same person. Good for a few minutes. */
  confirmDelete(proof: Proof): Promise<SignInAnswer>;
  /**
   * Deletes the account after `confirmDelete`, and signs out every phone. With phone codes on, the
   * code sent to its number confirms it instead.
   */
  deleteAccount(code?: string): Promise<DeleteResult>;
  /** Everything held about the person, as readable text. */
  exportData(): Promise<string | null>;
};

/** Where the server has none of it yet: nothing to show, and nothing changes. */
export const emptyAccount: AccountSource = {
  notices: async () => null,
  markNoticeRead: async () => {},
  markAllNoticesRead: async () => {},
  noticeArrived: () => {},
  settings: async () => null,
  setPhoto: async () => {},
  setArea: async () => {},
  setSwitch: async () => {},
  turnOnNotifications: async () => {},
  askDue: async () => false,
  markAsked: async () => {},
  losses: async () => null,
  signIns: async () => null,
  addSignIn: async () => ({ ok: false, reason: 'notSetUp' }),
  confirmDelete: async () => ({ ok: false, reason: 'notSetUp' }),
  deleteAccount: async () => ({ ok: false, reason: 'unavailable' }),
  exportData: async () => null,
};
