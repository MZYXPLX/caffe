// The friends part: who is friends with whom, the codes on people's screens, and the tries that count
// toward the limits. Its rules are in ../rules/friends. The shares themselves are in the loyalty part,
// beside the cards they move punches between.

export type SimFriendship = { a: string; b: string; at: string };

export type FriendsPart = {
  friendships: SimFriendship[];
  codes: { code: string; userId: string; expiresAt: string }[];
  tries: { userId: string; kind: 'wrong' | 'added'; at: string }[];
};
