// Verifying a person (docs/contracts/verification.md): a profile picture and a short live video, which
// a reviewer compares. What the server says about it, and what the screens can ask it to do.
import type { ReadyPhoto } from './people';

/** `left` and `right` are always the person's own. */
export type Turn = 'straight' | 'left' | 'right';

export type VerificationState = 'not_started' | 'waiting' | 'approved' | 'declined';

/** How the person stands. Never shown from a saved copy. */
export type MyVerification = {
  /** Whether they get in. It stays true while a new picture waits, and when that one is declined. */
  verified: boolean;
  /** How the last request stands. */
  state: VerificationState;
  /** What they said last; null before a first request. Private. */
  saysWoman: boolean | null;
  declined: { text: string; note: string } | null;
  /** The approved picture, ready to show, or null. */
  picture: string | null;
  canStart: boolean;
  blockedBy: 'waiting' | 'limit' | 'suspended' | null;
  /** When they may start again, after too many tries (ISO). */
  againAt: string | null;
  /** When requests are looked at, every day: "12:00" to "22:00". */
  hours: { from: string; to: string };
};

type Slot = { bucket: string; path: string };
/** One recording: its turns, in the order the server picked, and where its files go. */
export type VerificationTry = {
  id: string;
  turns: Turn[];
  video: Slot & { maxBytes: number; minSeconds: number; maxSeconds: number };
  /** `small`: where its small copy goes. A server without it takes none. */
  picture: Slot & { small?: string };
};

/** A finished recording, on this phone only until it is sent. */
export type Recording = {
  uri: string;
  seconds: number;
  type: 'video/mp4' | 'video/quicktime';
  /** The simulated camera made it: there is no file. */
  simulated?: boolean;
};

/**
 * A refusal is the server's own word: `waiting`, `limit`, `expired`, `no_video`, `no_picture`,
 * `suspended`, `signed_out`, `closed` (storage takes no more files for this try). Anything that did
 * not get there is thrown instead, and can be tried again.
 */
export type Answer<T = null> = { ok: true; value: T } | { ok: false; reason: string };

/** What films: the phone's own camera, or in the simulated world a drawn face that acts one of these. */
export type CameraScene =
  | 'phone'
  | 'well'
  | 'noFace'
  | 'twoFaces'
  /** The face never turns, so the time runs out. */
  | 'still'
  /** The camera is not allowed. */
  | 'refused'
  /** The camera does not answer. */
  | 'broken'
  /** Something stops the recording half-way, as a call does. */
  | 'call'
  /** The first time the video is sent, the connection breaks. */
  | 'sendFails';

export type VerificationSource = {
  /** Null when nobody is signed in. */
  mine(): Promise<MyVerification | null>;
  /** The turns for one recording. The clock runs from here, and an order is never used twice. */
  start(): Promise<Answer<VerificationTry>>;
  sendPicture(attempt: VerificationTry, picture: ReadyPhoto): Promise<Answer>;
  /** `onProgress` hears the share sent, 0 to 1. */
  sendVideo(
    attempt: VerificationTry,
    video: Recording,
    onProgress: (share: number) => void,
  ): Promise<Answer>;
  /** Safe to call again for the same try. */
  send(attempt: VerificationTry, woman: boolean, seconds: number): Promise<Answer<MyVerification>>;
  /** Counts a showing of "Verify it's you", or a tap on "Not now". Started and finished: the server. */
  count(step: 'seen' | 'not_now'): Promise<void>;
  /** Reads again wherever the state shows. */
  refresh(): void;
  camera(): Promise<CameraScene>;
};

export const emptyVerification: VerificationSource = {
  mine: async () => null,
  start: async () => ({ ok: false, reason: 'signed_out' }),
  sendPicture: async () => ({ ok: false, reason: 'signed_out' }),
  sendVideo: async () => ({ ok: false, reason: 'signed_out' }),
  send: async () => ({ ok: false, reason: 'signed_out' }),
  count: async () => {},
  refresh: () => {},
  camera: async () => 'phone',
};
