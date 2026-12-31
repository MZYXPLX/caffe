// Notifications (7.8), as the push list on 7.9 has them. The server answers one list; the screen
// groups it by day, picks the icon from the kind and opens the target.

/** What happened: picks the icon, its colour and the switch on Profile that speaks for it. */
export type NoticeKind =
  | 'punches'
  | 'reward_ready'
  | 'reward_ending'
  | 'reward_used'
  | 'visit_undone'
  /** A café the person asked for has its punch card. */
  | 'card_here'
  | 'challenge'
  | 'season'
  | 'review_reply'
  /** Reminders, changes, waitlist places and answers to a request to join. */
  | 'event'
  /** A new event or an announcement, and what a café answered an organiser. */
  | 'community'
  /** Someone wants to join an approval event. */
  | 'organiser'
  /** Someone took a walk-in place: `picture` in the target is a path in verification-pictures. */
  | 'walk_in'
  /** Hangouts: who asked, the answer, a change. Never the place, and never the area. */
  | 'hangout'
  /** A friend started one: the café is in it, so it goes from the list when that ends. */
  | 'friend_hangout'
  /** One they are in starts soon. */
  | 'hangout_soon'
  /** Somebody wrote in the chat of one. Only ever a push, as `message`. */
  | 'hangout_message'
  /** A place at a paid event: held, ran out, what the organisers said, a refund. No price in it. */
  | 'payment'
  /** An event request is waiting, or the team checked a report. */
  | 'owner'
  /** Something waits for the Commotion team. */
  | 'team'
  /** A chat message. Only ever a push: its row in the list is the app's own (useNoticeChats). */
  | 'message';

/**
 * The screen it is about, as ids: the app knows its own routes, the server does not. The same goes
 * for a push. How to add a kind or a screen: docs/contracts/pushes.md.
 */
export type NoticeTarget =
  | { screen: 'card' | 'reviews' | 'cafe'; cafeId: string }
  /** Which of the rewards there; left out in older notices: the one that ends first. */
  | { screen: 'reward'; cafeId: string; rewardId?: string }
  | { screen: 'leaderboard' | 'challenges' }
  /** A finished season, "2026-11". */
  | { screen: 'season'; seasonId: string }
  | { screen: 'event'; eventId: string; picture?: string | null }
  | { screen: 'community'; communityId: string }
  /** The team's answer to the person's request for a community (12.21). */
  | { screen: 'communityRequest' }
  /** The team's answer to the person's picture and video. */
  | { screen: 'verification' }
  /** The organiser's own events, one of them, or who is asking to join it. */
  | { screen: 'organiser'; communityId: string }
  | { screen: 'organiserEvent'; communityId: string; eventId: string; picture?: string | null }
  | { screen: 'joinRequests'; communityId: string; eventId: string }
  /** To the hosts: tickets can be scanned now, and who was not scanned can be marked by hand. */
  | { screen: 'scanTickets' | 'markGuests'; communityId: string; eventId: string }
  /** The person's own payment at an event, and the organisers' list of them. */
  | { screen: 'payment'; eventId: string }
  | { screen: 'eventPayments'; communityId: string; eventId: string }
  | { screen: 'ownerRequest'; cafeId: string; eventId: string }
  | { screen: 'ownerReviews'; cafeId: string }
  /** `hangoutId`: the chat of a hangout that has ended. */
  | { screen: 'chat'; chatId: string; hangoutId?: string }
  /** A hangout, or for its starter who asks to join. */
  | { screen: 'hangout' | 'hangoutRequests'; hangoutId: string };

export type Notice = {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  /** When it was sent (ISO). */
  at: string;
  read: boolean;
  /** Null when there is no screen for it: tapping it only marks it as read. */
  target: NoticeTarget | null;
  /** Of the person it is about, to show beside it; null when there is none to show. */
  picture?: string | null;
};

/** Notifications are kept this long (CLAUDE.md, Account and notifications). */
export const NOTICE_DAYS = 30;
