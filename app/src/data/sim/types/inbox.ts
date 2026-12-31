// The inbox part: WhatsApp messages, pushes and counter notes. Notifications (7.8) read it.
import type { Side } from './world';

/** A simulated WhatsApp or SMS message to a number. */
export type SimMessage = {
  id: string;
  channel: 'whatsapp' | 'sms';
  to: string;
  text: string;
  /** Opens in the app when the banner is tapped. */
  link: string | null;
  /** The phone it shows on: a sign-in code, the one that asked for it; an invite, the customer's. */
  side: Side;
  at: string;
  bannered: boolean;
};

export type PushKind =
  | 'punch'
  | 'reward'
  | 'expiring'
  | 'redeemed'
  | 'undone'
  /** A café the person asked for has its punch card. */
  | 'card_here'
  | 'challenge'
  | 'season'
  /** A place, a change or an answer about an event the person asked to be at. */
  | 'event'
  /** To the organisers: somebody is walking in. */
  | 'walk_in'
  /** The person's own payment at an event, and to the organisers what waits for them. */
  | 'payment'
  | 'hosting'
  /** To the organisers: the event began, and how many were not scanned when it ended. */
  | 'scan_now'
  | 'not_scanned'
  | 'community'
  /** Somebody asks to join, the answer, a change. */
  | 'hangout'
  /** A friend started one, with the café in it: it is gone when that hangout is over. */
  | 'friend_hangout'
  /** A café replied to the customer's review (14.5). */
  | 'review';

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
  /** Sent from the counter phone: it waits for that customer's side to show, however long. */
  waits: boolean;
  /** The person whose picture stands beside it. */
  personId?: string;
  /** What it is about, so a notice is sent once: a reward id for 'expiring'. */
  about: string | null;
  /** The list names the friend where the push names nobody: "<name>" and `title`, then `body`. */
  list?: { from: string; title: string; body: string };
};

/** What the simulated barista says when the counter refuses, while a customer is played. */
export type CounterNote = { id: string; text: string; at: string; bannered: boolean };

export type InboxPart = {
  messages: SimMessage[];
  pushes: SimPush[];
  counter: CounterNote[];
  seq: number;
};
