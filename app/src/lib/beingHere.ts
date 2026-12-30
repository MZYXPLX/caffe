// Who is at a café now, in words and in order: friends who let this person see them, and the person
// (docs/LAUNCH-FLOWS.md, flow 7). The same on the map, in its box, on the café's sheet and on its page.
import type { CheckIn, FriendAtCafe } from '../data/types/checkIn';
import type { FriendTag } from '../data/types/friends';
import { clock } from './dates';

/** One café, as the box, the sheet and the page have it. */
export type AtCafe = {
  /** This person's own check-in here, while it is on. */
  mine: CheckIn | null;
  /** Their friends here: the one who checked in last first. */
  friends: readonly FriendAtCafe[];
};

export const NOBODY_HERE: AtCafe = { mine: null, friends: [] };

export function atCafe(
  cafeId: string,
  mine: CheckIn | null,
  friends: readonly FriendAtCafe[],
): AtCafe {
  const here = friends.filter((friend) => friend.cafe.id === cafeId);
  if (here.length === 0 && mine?.cafe.id !== cafeId) return NOBODY_HERE;
  return {
    mine: mine?.cafe.id === cafeId ? mine : null,
    // Every visit is as long, so the one that ends last began last.
    friends: [...here].sort((a, b) => Date.parse(b.until) - Date.parse(a.until)),
  };
}

/** Their own hangout, while it is on: it ends with the check-in, and the check-in with it. */
export const hangoutOf = (at: AtCafe) => at.mine?.hangout ?? null;

/** Friends can see them here: they said yes, or their hangout is on, which friends hear of. */
export const isSeen = ({ mine }: AtCafe) =>
  mine !== null && (mine.share === true || !!mine.hangout);

/** "Sana is here", "Sana and Hamza are here", "You, Sana and 2 others are here"; null for nobody. */
export function hereWords(names: readonly string[], you: boolean): string | null {
  const [first, second] = names;
  if (first === undefined) return you ? "You're here" : null;
  const others =
    second === undefined ? null : names.length === 2 ? second : `${names.length - 1} others`;
  if (you) return others ? `You, ${first} and ${others} are here` : `You and ${first} are here`;
  return others ? `${first} and ${others} are here` : `${first} is here`;
}

/** The friends who are here and, once friends can see them, the person. */
export const whoIsHere = (at: AtCafe) =>
  hereWords(
    at.friends.map((friend) => friend.person.name),
    isSeen(at),
  );

/** "until 4:30 pm": never how long it still is. */
export const untilText = (until: string) => `until ${clock(new Date(until))}`;

/** "Your hangout is on · until 4:30 pm" (7.37, 21.29). */
export const hangoutOnText = ({ until }: Pick<CheckIn, 'until'>) =>
  `Your hangout is on · ${untilText(until)}`;

/** The two bubbles at a café's door (5.16, 9.6, 9.9): the second counts the others. */
export type DoorPeople = {
  /** `asking`: what friends would see, before the answer (9.5). */
  you: 'asking' | 'seen' | null;
  /** The friend with a bubble of their own. */
  friend: Pick<FriendTag, 'name' | 'photo'> | null;
  /** How many the last bubble counts. */
  more: number;
  /** For a screen reader, after the café's own words. */
  spoken: string | null;
};

/**
 * Null for a café where nobody shows. One friend beside the person has their own bubble; from two on
 * the second bubble says how many.
 */
export function atTheDoor(at: AtCafe, asking: boolean): DoorPeople | null {
  const you = isSeen(at) ? 'seen' : asking && at.mine ? 'asking' : null;
  const [first, ...rest] = at.friends;
  if (!you && !first) return null;
  const spoken = whoIsHere(at);
  if (!first) return { you, friend: null, more: 0, spoken };
  if (you && rest.length > 0) return { you, friend: null, more: at.friends.length, spoken };
  const { name, photo } = first.person;
  return { you, friend: { name, photo }, more: rest.length, spoken };
}

/** The letter of a friend without a picture. */
export const letterOf = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '';
