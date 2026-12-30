// Where friends are now, for the rows and the chat that name it. Another part of piece 3a brings the
// server's answer (`friends_at_cafes`): this is the one place that takes it.

/** The café a friend is checked in at, given only while they let their friends see it. */
export type FriendAtCafe = {
  cafeId: string;
  cafeName: string;
  /** The end of it at the latest. */
  until: string;
};

const NOBODY: Readonly<Record<string, FriendAtCafe>> = {};

/**
 * The friends who are at a café and let this person see it, by the friend's id. Everybody else is not
 * in it, whatever the reason, and no screen says a word about them. Never from a copy on the phone.
 */
export function useFriendsAtCafes(): Readonly<Record<string, FriendAtCafe>> {
  return NOBODY;
}
