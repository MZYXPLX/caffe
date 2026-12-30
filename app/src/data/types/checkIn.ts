// "Check in", and friends at a café (docs/LAUNCH-FLOWS.md, flow 7; docs/contracts/check-in.md). Where
// somebody is, is never kept on the phone and is in no other read: not in the map's, a café's page or
// the friends list. A screen that shows it asks for it beside those (useCheckIn.ts).
import type { FriendTag } from './friends';

export type CheckInCafe = { id: string; name: string; area: string };

/** The person's own check-in. */
export type CheckIn = {
  id: string;
  cafe: CheckInCafe;
  at: string;
  /** The visit ends here, and so does showing it, if they do not leave before. */
  until: string;
  /** "Allow friends to see you're here": null until they answered, so it is asked once a visit. */
  share: boolean | null;
  /** Not left, and not over. */
  on: boolean;
  /**
   * The hangout they started from it, while that is on: `waiting` is how many wait for an answer. The
   * check-in lasts as long as it does, and leaving ends both. Never kept on the phone.
   */
  hangout: { id: string; title: string; waiting: number } | null;
};

/** A friend who let this person see where they are, until then at the latest. */
export type FriendAtCafe = { person: FriendTag; cafe: CheckInCafe; until: string };

/**
 * - `signed_out`: nobody is signed in on this phone;
 * - `suspended`: the team suspended this person from hangouts, photos and messages;
 * - `not_found`: no such café, or no such check-in;
 * - `day_limit`: five other cafés today already;
 * - `too_often`: twenty check-ins today already;
 * - `over`: the check-in is over, so there is nothing to show;
 * - `hangout_on`: their hangout is on at another café, and would end: `hangoutId`.
 */
export type CheckInRefusal =
  'signed_out' | 'suspended' | 'not_found' | 'day_limit' | 'too_often' | 'over' | 'hangout_on';

export type CheckInResult =
  { ok: true; checkIn: CheckIn } | { ok: false; reason: CheckInRefusal; hangoutId?: string };

export type CheckInSource = {
  /** Where the person is checked in now, or null. */
  mine(): Promise<CheckIn | null>;
  /**
   * Checks in at a café. The screen has looked first whether the phone is within 150 m of it: the
   * server is told which café, never where the phone is. `id` is made once for each tap that means
   * "Check in" (a uuid): trying again with the same one gives the same check-in. Still checked in
   * here gives that one, with its own id. While their hangout is on elsewhere it is refused
   * (`hangout_on`) until `endHangout` says that they know it ends. Throws when it did not get there.
   */
  checkIn(cafeId: string, id: string, how?: { endHangout?: boolean }): Promise<CheckInResult>;
  /** The answer to "Allow friends to see you're here", or a change of it. `id` is the check-in's. */
  share(id: string, on: boolean): Promise<CheckInResult>;
  /** "I've left", which ends their hangout there as well. Gives what `mine` gives now: null, or a check-in made on another phone since. */
  leave(id: string): Promise<CheckIn | null>;
  /** By first name. Only who said yes, is there now and is a friend now; null when signed out. */
  friends(): Promise<FriendAtCafe[] | null>;
};

export const emptyCheckIn: CheckInSource = {
  mine: async () => null,
  checkIn: async () => ({ ok: false, reason: 'signed_out' }),
  share: async () => ({ ok: false, reason: 'signed_out' }),
  leave: async () => null,
  friends: async () => null,
};
