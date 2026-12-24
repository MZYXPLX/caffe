// Friends, as the server has them (docs/contracts/friends.md). Pure.
// - A code works for 5 minutes and makes way for the next one in its last minute.
// - 10 wrong codes in 15 minutes, and 20 new friends in 24 hours, for either of the two.
// - A block ends the friendship. Nobody is told of anything.
import { initials } from '../../../lib/staffCopy';
import type {
  AddFriendResult,
  Friend,
  FriendCode,
  FriendTag,
  LookResult,
} from '../../types/friends';
import { DAY_MS, MINUTE_MS } from '../time';
import type { FriendsPart, World } from '../types';

export const FRIEND_LINK = 'https://thecommotion.app/f/';
export const CODE_LIFE_MS = 5 * MINUTE_MS;
export const CODE_LAST_MS = MINUTE_MS;
export const WRONG_TRIES = 10;
export const WRONG_WITHIN_MS = 15 * MINUTE_MS;
export const NEW_FRIENDS = 20;

const iso = (ms: number) => new Date(ms).toISOString();

const nameOf = (world: World, id: string): string | null =>
  world.pages.left.includes(id)
    ? null
    : (world.pages.met[id]?.name ?? world.auth.accounts.find((a) => a.id === id)?.name ?? null);

/** Somebody as others see them; null when they left. Invented people have no photo to show. */
export function tagOf(world: World, id: string): FriendTag | null {
  const name = nameOf(world, id);
  return name ? { id, name: name.split(' ')[0]!, initials: initials(name), photo: null } : null;
}

const between = (a: string, b: string) => (f: { a: string; b: string }) =>
  (f.a === a && f.b === b) || (f.a === b && f.b === a);

const blocked = (world: World, a: string, b: string) =>
  world.pages.blocks.some((x) => (x.by === a && x.id === b) || (x.by === b && x.id === a));

export const areFriends = (world: World, a: string, b: string): boolean =>
  a !== b && world.friends.friendships.some(between(a, b)) && !blocked(world, a, b);

/** By first name. */
export function friendsOf(world: World, me: string): Friend[] {
  return world.friends.friendships
    .flatMap(({ a, b, at }) => {
      const other = a === me ? b : b === me ? a : null;
      const tag = other && !blocked(world, me, other) ? tagOf(world, other) : null;
      return tag ? [{ ...tag, since: at }] : [];
    })
    .sort((x, y) => x.name.localeCompare(y.name) || x.id.localeCompare(y.id));
}

/** The person's code now: the one there is, or `fresh` in its last minute. */
export function codeNow(
  part: FriendsPart,
  me: string,
  now: number,
  fresh: string,
): { part: FriendsPart; code: FriendCode; text: string } {
  const live = part.codes.find(
    (c) => c.userId === me && Date.parse(c.expiresAt) > now + CODE_LAST_MS,
  );
  const code = live ?? { code: fresh, userId: me, expiresAt: iso(now + CODE_LIFE_MS) };
  return {
    part: live
      ? part
      : { ...part, codes: [...part.codes.filter((c) => Date.parse(c.expiresAt) > now), code] },
    code: {
      link: `${FRIEND_LINK}${code.code}`,
      expiresAt: code.expiresAt,
      refreshAt: iso(Date.parse(code.expiresAt) - CODE_LAST_MS),
    },
    text: code.code,
  };
}

/** When the oldest of the last `most` tries is `within` ago, or null while there is room. */
function limitedUntil(
  part: FriendsPart,
  userId: string,
  kind: 'wrong' | 'added',
  most: number,
  within: number,
  now: number,
): string | null {
  const recent = part.tries
    .filter((t) => t.userId === userId && t.kind === kind && Date.parse(t.at) > now - within)
    .map((t) => Date.parse(t.at))
    .sort((a, b) => b - a);
  const oldest = recent[most - 1];
  return oldest === undefined ? null : iso(oldest + within);
}

const CODE = /^(?:https:\/\/thecommotion\.app\/f\/)?([0-9a-f]{32})\/?$/;

const tried = (userId: string, kind: 'wrong' | 'added', now: number) => ({
  userId,
  kind,
  at: iso(now),
});

const wrongTry = (part: FriendsPart, me: string, now: number) => ({
  part: { ...part, tries: [...part.tries, tried(me, 'wrong', now)] },
  result: { status: 'wrong_code' as const },
});

type NotUsable = Extract<
  AddFriendResult,
  { status: 'wrong_code' | 'yourself' | 'you_blocked' | 'wait' }
>;

/** Whose code it is, for a look and for adding alike, or why it cannot be used. */
function readCode(
  world: World,
  me: string,
  text: string,
  now: number,
): { id: string; tag: FriendTag } | { part: FriendsPart; result: NotUsable } {
  const part = world.friends;
  const waits = limitedUntil(part, me, 'wrong', WRONG_TRIES, WRONG_WITHIN_MS, now);
  if (waits) return { part, result: { status: 'wait', tryAgainAt: waits } };
  const code = CODE.exec(text.trim().toLowerCase())?.[1];
  const id =
    part.codes.find((c) => c.code === code && Date.parse(c.expiresAt) > now)?.userId ?? null;
  if (id === me) return { part, result: { status: 'yourself' } };
  const tag = id && tagOf(world, id);
  if (tag && world.pages.blocks.some((b) => b.by === me && b.id === id)) {
    return { part, result: { status: 'you_blocked', person: tag } };
  }
  if (!id || !tag || blocked(world, me, id)) return wrongTry(part, me, now);
  return { id, tag };
}

const withoutId = ({ name, initials: letters, photo }: FriendTag) => ({
  name,
  initials: letters,
  photo,
});

/** What a link shows before anybody is added. A code that adds nobody says no more than that. */
export function lookAtCode(
  world: World,
  me: string,
  text: string,
  now: number,
): { part: FriendsPart; result: LookResult } {
  const read = readCode(world, me, text, now);
  if ('result' in read) {
    if (read.result.status !== 'you_blocked') return { part: read.part, result: read.result };
    return {
      part: read.part,
      result: { status: 'you_blocked', person: withoutId(read.result.person) },
    };
  }
  if (areFriends(world, me, read.id)) return wrongTry(world.friends, me, now);
  return { part: world.friends, result: { status: 'person', person: withoutId(read.tag) } };
}

export function addFriend(
  world: World,
  me: string,
  text: string,
  now: number,
): { part: FriendsPart; result: AddFriendResult } {
  const read = readCode(world, me, text, now);
  if ('result' in read) return read;
  const part = world.friends;
  const { id, tag } = read;
  if (areFriends(world, me, id)) return { part, result: { status: 'already', friend: tag } };
  for (const [who, whose] of [
    [me, 'yours'],
    [id, 'theirs'],
  ] as const) {
    const tryAgainAt = limitedUntil(part, who, 'added', NEW_FRIENDS, DAY_MS, now);
    if (tryAgainAt) return { part, result: { status: 'day_limit', whose, tryAgainAt } };
  }
  return {
    part: {
      ...part,
      friendships: [...part.friendships, { a: me, b: id, at: iso(now) }],
      tries: [...part.tries, tried(me, 'added', now), tried(id, 'added', now)],
    },
    result: { status: 'added', friend: tag },
  };
}

export const endFriendship = (part: FriendsPart, a: string, b: string): FriendsPart =>
  part.friendships.some(between(a, b))
    ? { ...part, friendships: part.friendships.filter((f) => !between(a, b)(f)) }
    : part;
