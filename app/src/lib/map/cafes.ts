// What the map says about cafés: which are open, which the filters keep, what colour each hut
// is, which huts merge into a cluster and which labels have room (canvas map guide).
import type { Explore, MapCafe } from '../../data';
import { clock } from '../dates';
import type { Point } from './geo';

export type Tone = 'pink' | 'lime' | 'cyan';
export type Filters = { openNow: boolean; myCards: boolean };

/** "3 cafés within a 15 min walk". */
export const NEARBY_WALK_MINUTES = 15;
/** "Every café within a 20 min walk has closed". */
export const QUIET_WALK_MINUTES = 20;
/** Zoomed out, huts closer than this on screen merge into one. */
export const CLUSTER_WITHIN = 56;
export const MAX_LABELS = 6;

const DAY = 24 * 60;

export function isOpen(cafe: Pick<MapCafe, 'opens' | 'closes'>, now: number): boolean {
  // A café that closes past midnight has `closes` above a day.
  if (cafe.closes > DAY && now < cafe.closes - DAY) return true;
  return now >= cafe.opens && now < cafe.closes;
}

/** "7:30 am", "6 pm", "midnight". */
export function timeOfDay(minutes: number): string {
  if (minutes === DAY) return 'midnight';
  return clock(new Date(2000, 0, 1, Math.floor(minutes / 60) % 24, minutes % 60));
}

/** "Open until 6 pm" or "Closed · opens 8 am". */
export function statusText(cafe: Pick<MapCafe, 'opens' | 'closes'>, now: number): string {
  return isOpen(cafe, now)
    ? `Open until ${timeOfDay(cafe.closes)}`
    : `Closed · opens ${timeOfDay(cafe.opens)}`;
}

/** The café within reach that opens soonest. */
export function opensFirst(cafes: MapCafe[], now: number): MapCafe | null {
  const wait = (cafe: MapCafe) => (cafe.opens - now + DAY) % DAY;
  return [...cafes].sort((a, b) => wait(a) - wait(b))[0] ?? null;
}

const within = (cafe: MapCafe, minutes: number) =>
  cafe.walkMinutes !== null && cafe.walkMinutes <= minutes;

/** The customer is located and every café they could walk to has closed (canvas 3d). */
export function nothingOpen(explore: Explore): boolean {
  const close = explore.cafes.filter((cafe) => within(cafe, QUIET_WALK_MINUTES));
  return close.length > 0 && close.every((cafe) => !isOpen(cafe, explore.clock));
}

/**
 * The cafés the map shows. "Open now" leaves out closed ones, except when nothing nearby is
 * open: then those nearby stay, dimmed, so the map says when each one opens.
 */
export function shownCafes(explore: Explore, { openNow, myCards }: Filters): MapCafe[] {
  const quiet = nothingOpen(explore);
  return explore.cafes.filter(
    (cafe) =>
      (!myCards || cafe.punches !== null) &&
      (!openNow || isOpen(cafe, explore.clock) || (quiet && within(cafe, QUIET_WALK_MINUTES))),
  );
}

/** How many of the shown cafés are open and a short walk away. */
export function nearbyCount(explore: Explore, filters: Filters): number {
  return shownCafes(explore, filters).filter(
    (cafe) => within(cafe, NEARBY_WALK_MINUTES) && isOpen(cafe, explore.clock),
  ).length;
}

export const cafesWord = (count: number) => (count === 1 ? 'café' : 'cafés');

/** Pink where you hold a card, lime where a challenge counts, cyan otherwise. */
export function hutTone({ punches, challenge }: Pick<MapCafe, 'punches' | 'challenge'>): Tone {
  if (punches !== null) return 'pink';
  return challenge ? 'lime' : 'cyan';
}

export const rewardReady = ({ punches, slots }: Pick<MapCafe, 'punches' | 'slots'>) =>
  punches !== null && punches >= slots;

/** What a screen reader says for a hut. Never colour alone. */
export function spokenCafe(cafe: MapCafe, now: number, selected: boolean): string {
  return [
    cafe.name,
    cafe.punches === null ? 'café' : 'your card',
    rewardReady(cafe) ? 'reward ready' : null,
    cafe.challenge ? 'counts toward a challenge' : null,
    cafe.walkMinutes === null ? null : `${cafe.walkMinutes} min walk`,
    statusText(cafe, now).replace(' · ', ', ').toLowerCase(),
    selected ? 'selected' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export type Placed = { cafe: MapCafe; at: Point };

/** Huts closer than `distance` px end up in the same group, directly or through others. */
export function groupNear(spots: Placed[], distance: number = CLUSTER_WITHIN): Placed[][] {
  const groups: Placed[][] = [];
  for (const spot of spots) {
    const near = groups.filter((group) =>
      group.some((o) => Math.hypot(o.at.x - spot.at.x, o.at.y - spot.at.y) < distance),
    );
    for (const group of near) groups.splice(groups.indexOf(group), 1);
    groups.push([...near.flat(), spot]);
  }
  return groups;
}

export type Cluster = {
  id: string;
  cafes: MapCafe[];
  /** The middle of its huts. */
  at: Point;
  /** The strongest colour inside: pink, then lime, then cyan. */
  tone: Tone;
  /** A challenge café is inside. */
  challenge: boolean;
  /** The stack dims only when every café in it is closed. */
  closed: boolean;
  area: string;
  label: string;
};

export function toCluster(group: Placed[], now: number): Cluster {
  const cafes = group.map((spot) => spot.cafe);
  const tones = cafes.map(hutTone);
  const areas = cafes.map((cafe) => cafe.area);
  const count = (area: string) => areas.filter((a) => a === area).length;
  const area = [...areas].sort((a, b) => count(b) - count(a))[0]!;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  return {
    id: cafes
      .map((cafe) => cafe.id)
      .sort()
      .join('+'),
    cafes,
    at: { x: mean(group.map((s) => s.at.x)), y: mean(group.map((s) => s.at.y)) },
    tone: tones.includes('pink') ? 'pink' : tones.includes('lime') ? 'lime' : 'cyan',
    challenge: cafes.some((cafe) => cafe.challenge),
    closed: cafes.every((cafe) => !isOpen(cafe, now)),
    area,
    label: `${area} · ${cafes.length} ${cafesWord(cafes.length)}`,
  };
}

export type Box = { left: number; top: number; width: number; height: number };

const overlap = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height;

/**
 * Which labels to draw: by priority (lowest number first), dropping any that would cover one
 * already kept, at most six. A dropped label's hut stays.
 */
export function placeLabels<T extends Box & { priority: number }>(
  labels: T[],
  max: number = MAX_LABELS,
): T[] {
  const kept: T[] = [];
  for (const label of [...labels].sort((a, b) => a.priority - b.priority)) {
    if (kept.length === max) break;
    if (!kept.some((other) => overlap(other, label))) kept.push(label);
  }
  return kept;
}
