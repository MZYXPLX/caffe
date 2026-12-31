// What Home shows first, and what stays under it as quiet rows (docs/LAUNCH-FLOWS.md, flow 20). One thing
// comes first: the first of these that is true. No drawing here, so every order can be tested on its own.
import type {
  Explore,
  Home,
  HomeEvent,
  MapCafe,
  Place,
  PunchCard,
  ReadyReward,
} from '../data/types';
import type { CheckIn, FriendAtCafe } from '../data/types/checkIn';
import { distanceMetres, walkMinutesTo } from './cafe';
import { cafeList } from './cafeList';
import { daysBetween } from './dates';

export type HomeFirst =
  /** They are checked in: that café, until they leave or its two hours are over. */
  | { kind: 'here'; mine: CheckIn }
  /** The friend who checked in last; `more`: how many others are out, wherever they are. */
  | { kind: 'friend'; friend: FriendAtCafe; more: number }
  | { kind: 'event'; event: HomeEvent }
  | { kind: 'reward'; reward: HomeReward }
  /** Nothing yet: how far the first coffee is. Null: no café is known. */
  | { kind: 'firstDay'; cafe: MapCafe | null }
  | { kind: 'near'; cafe: MapCafe }
  | null;

/** A reward with the walk to it, worked out here: the server is never told where somebody is. */
export type HomeReward = ReadyReward & { here: boolean };

type Known = Pick<Home, 'event' | 'newOnes'>;

/** Whether its ticket opens from Home: not for its hosts, and not once the host has scanned it (7.36). */
export const hasTicket = (event: HomeEvent): boolean =>
  event.ticket && !event.checkedIn && !event.hosting && !event.verification;

/**
 * Tonight counts from the morning on, and an event that began goes on being tonight's until it ends, also
 * past midnight. With only its day known there is no café to show.
 */
export const isTonight = (event: HomeEvent, now: Date): boolean =>
  event.place !== null &&
  !event.dayOnly &&
  Date.parse(event.endsAt) > now.getTime() &&
  (Date.parse(event.startsAt) <= now.getTime() || daysBetween(now, new Date(event.startsAt)) === 0);

/** The one who checked in last first. Every visit is as long, so the one that ends last began last. */
export function lastFirst(friends: readonly FriendAtCafe[], now: Date): FriendAtCafe[] {
  return friends
    .filter((friend) => Date.parse(friend.until) > now.getTime())
    .sort(
      (a, b) =>
        Date.parse(b.until) - Date.parse(a.until) ||
        a.person.name.localeCompare(b.person.name) ||
        a.person.id.localeCompare(b.person.id),
    );
}

export function homeFirst({
  now,
  mine,
  friends,
  home,
  rewards,
  near,
}: {
  now: Date;
  mine: CheckIn | null;
  /** Nobody while it is not known, as without internet. */
  friends: readonly FriendAtCafe[];
  home: Known;
  /** In order (`homeRewards`); nothing while a kept copy cannot say whether they still wait. */
  rewards: readonly HomeReward[];
  near: MapCafe | null;
}): HomeFirst {
  if (mine?.on && Date.parse(mine.until) > now.getTime()) return { kind: 'here', mine };
  const [friend, ...others] = lastFirst(friends, now);
  if (friend) return { kind: 'friend', friend, more: others.length };
  if (home.event && isTonight(home.event, now)) return { kind: 'event', event: home.event };
  if (rewards[0]) return { kind: 'reward', reward: rewards[0] };
  if (home.newOnes) return { kind: 'firstDay', cafe: near };
  return near && { kind: 'near', cafe: near };
}

/**
 * The café Home speaks of when nothing else is true: the nearest, or with location off the best ranked in
 * the neighbourhood they live in, and in the city where that has none.
 */
export function cafeNearHome(
  explore: Pick<Explore, 'position' | 'cafes'>,
  area: string | null | undefined,
): MapCafe | null {
  const { position, cafes } = explore;
  if (position) {
    let nearest: { cafe: MapCafe; metres: number } | null = null;
    for (const cafe of cafes) {
      const metres = distanceMetres(position, cafe);
      const by = nearest
        ? metres - nearest.metres || cafe.name.localeCompare(nearest.cafe.name)
        : -1;
      if (by < 0) nearest = { cafe, metres };
    }
    return nearest?.cafe ?? null;
  }
  const best = (areas?: readonly string[]) => cafeList(explore, 'topRated', areas).cafes[0];
  return (area ? best([area]) : undefined) ?? best() ?? null;
}

/** The reward at the café they are at, then the nearest; those with no known walk as they came. */
export function homeRewards(
  rewards: readonly ReadyReward[],
  position: Place | null,
  hereId: string | null,
): HomeReward[] {
  const walk = (reward: ReadyReward) =>
    position && reward.place ? distanceMetres(position, reward.place) : Infinity;
  return rewards
    .map((reward) => ({ reward, here: reward.cafe.id === hereId, metres: walk(reward) }))
    .sort((a, b) => {
      if (a.here !== b.here) return a.here ? -1 : 1;
      return a.metres === b.metres ? 0 : a.metres - b.metres;
    })
    .map(({ reward, here }) => ({
      ...reward,
      here,
      walkMinutes: position && reward.place ? walkMinutesTo(position, reward.place) : null,
    }));
}

/** Two cards show on Home, the one in the scene among them; "All 4" leads to the rest. */
const CARDS_SHOWN = 2;

/**
 * The rows under what comes first. What stands there is not said twice, but a reward stays while they are
 * checked in: it is another thing than being there. Cards with punches on them come before empty ones, whose
 * reward may be a row of its own.
 */
export function homeRows(
  first: HomeFirst,
  home: Pick<Home, 'event' | 'cards'>,
  rewards: readonly HomeReward[],
): {
  rewards: HomeReward[];
  event: HomeEvent | null;
  cards: PunchCard[];
  /** The card of the café they are at stands in the scene. */
  other: boolean;
} {
  const inScene =
    first?.kind === 'here' ? home.cards.find((card) => card.cafe.id === first.mine.cafe.id) : null;
  const started = ({ punches, slots }: PunchCard) => Number(punches !== 0 && punches !== slots);
  return {
    rewards: rewards.filter((one) => first?.kind !== 'reward' || one.id !== first.reward.id),
    event: first?.kind === 'event' ? null : home.event,
    cards: home.cards
      .filter((card) => card !== inScene)
      .sort((a, b) => started(b) - started(a))
      .slice(0, CARDS_SHOWN - (inScene ? 1 : 0)),
    other: Boolean(inScene),
  };
}
