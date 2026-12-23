// The friends part at the start of the world: Ayesha's three friends. Hira can be played on the same
// phone, to see what a friend gets; Hina owns Grove, so she gets no punches from it.
import { AYESHA, HINA, HIRA, OMAR_PAGE } from '../../invented';
import { DAY_MS } from '../time';
import type { FriendsPart } from '../types';

export const EMPTY_FRIENDS: FriendsPart = { friendships: [], codes: [], tries: [] };

export const seedFriends = (start: number): FriendsPart => ({
  ...EMPTY_FRIENDS,
  friendships: (
    [
      [HINA.id, 41],
      [OMAR_PAGE, 16],
      [HIRA.id, 3],
    ] as const
  ).map(([id, days]) => ({
    a: AYESHA.id,
    b: id,
    at: new Date(start - days * DAY_MS).toISOString(),
  })),
});
