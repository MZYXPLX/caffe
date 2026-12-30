// Where friends are now, for the rows and the chat that name it: the server's answer (`friends_at_cafes`)
// by friend. This is the one place that takes it for them.
import { useMemo } from 'react';

import { useFriendsAtCafes as useWhoIsOut } from '../../data';

/** The café a friend is checked in at, given only while they let their friends see it. */
export type FriendAtCafe = {
  cafeId: string;
  cafeName: string;
  /** The end of it at the latest. */
  until: string;
};

/**
 * The friends who are at a café and let this person see it, by the friend's id. Everybody else is not
 * in it, whatever the reason, and no screen says a word about them. Never from a copy on the phone.
 */
export function useFriendsAtCafes(): Readonly<Record<string, FriendAtCafe>> {
  const out = useWhoIsOut();
  return useMemo(
    () =>
      Object.fromEntries(
        out.map(({ person, cafe, until }) => [
          person.id,
          { cafeId: cafe.id, cafeName: cafe.name, until },
        ]),
      ),
    [out],
  );
}
