// What the Explore map says about cafés (canvas 3a to 3f, C1a to C1c and the map guide): which
// are open, the order they stand in up the map, which ones a filter keeps, what colour each hut
// is, and the words on its label, in the card and for a screen reader. No drawing here.
import type { Explore, MapCafe, MapEvent } from '../../data';
import { clock } from '../dates';
import { LEADERBOARD_SHOWN } from '../firstVersion';

export type Tone = 'pink' | 'cyan' | 'white';
/** The three chips over the map. A filter takes cafés off the map; it never dims them. */
export type Filters = { openNow: boolean; myCards: boolean; events: boolean };

export const NO_FILTERS: Filters = { openNow: false, myCards: false, events: false };

/** "Every café within a 20 min walk has closed". */
export const QUIET_WALK_MINUTES = 20;
/** Names longer than this show the café's short name on a label (map guide, Labels). */
export const LABEL_NAME_MAX = 18;

const DAY = 24 * 60;

export function isOpen(cafe: Pick<MapCafe, 'opens' | 'closes'>, now: number): boolean {
  // A café that closes past midnight has `closes` above a day.
  if (cafe.closes > DAY && now < cafe.closes - DAY) return true;
  return now >= cafe.opens && now < cafe.closes;
}

/** "7:30 am", "6 pm", "12 am". */
export function timeOfDay(minutes: number): string {
  return clock(new Date(2000, 0, 1, 0, minutes));
}

/** A café that never closes. */
export const allDay = ({ opens, closes }: Pick<MapCafe, 'opens' | 'closes'>) =>
  closes - opens >= DAY;

/** Beside hours nobody confirmed: the general ones, until the café tells its own (5.15, 8.14, 8.16). */
export const NOT_CONFIRMED = 'Not confirmed';

/** A working walking pace, in metres a minute in a straight line (D25 is still open). */
export const METRES_A_MINUTE = 78;
/** Nobody walks this long to a coffee: from here on how far it is says more than how long it takes. */
const FAR_WALK_MINUTES = 60;

/** Whether a café is an hour's walk away or more. */
export const isFar = (minutes: number | null) => minutes !== null && minutes >= FAR_WALK_MINUTES;

/**
 * How far a café is, wherever that is said: "4 min", and from an hour's walk on "8 km". Nothing with
 * location off.
 */
export function walkTime(minutes: number | null): string | null {
  if (minutes === null) return null;
  return isFar(minutes) ? `${Math.round((minutes * METRES_A_MINUTE) / 1000)} km` : `${minutes} min`;
}

/** The same where there is room to say it is a walk: "4 min walk", and "8 km". */
export const walkText = (minutes: number | null) =>
  minutes === null || isFar(minutes) ? walkTime(minutes) : `${walkTime(minutes)} walk`;

/** "Open until 6 pm", "Open 24 hours" for a café that never closes, or "Closed · opens 8 am". */
export function statusText(cafe: Pick<MapCafe, 'opens' | 'closes'>, now: number): string {
  if (allDay(cafe)) return 'Open 24 hours';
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

/** The cafés a short walk away, when every one of them has closed (canvas 3d); else empty. */
export function closedNearby(explore: Explore): MapCafe[] {
  const close = explore.cafes.filter((cafe) => within(cafe, QUIET_WALK_MINUTES));
  return close.every((cafe) => !isOpen(cafe, explore.clock)) ? close : [];
}

/** The customer is located and every café they could walk to has closed (canvas 3d). */
export const nothingOpen = (explore: Explore) => closedNearby(explore).length > 0;

/** The best ranked first: by place in the city, then the unranked by their stars. */
function byRank(a: MapCafe, b: MapCafe): number {
  if (a.rank && b.rank) return a.rank.inCity - b.rank.inCity;
  if (a.rank || b.rank) return a.rank ? -1 : 1;
  return (b.rating ?? 0) - (a.rating ?? 0);
}

/**
 * The cafés nearest first, or with location off the best ranked first (5.9). The map itself stands
 * them as the list has them, to the metre (lib/cafeList), so the two never disagree.
 */
export function mapOrder(explore: Pick<Explore, 'cafes' | 'position'>): MapCafe[] {
  const located = explore.position !== null;
  return [...explore.cafes].sort((a, b) =>
    located ? (a.walkMinutes ?? 0) - (b.walkMinutes ?? 0) : byRank(a, b),
  );
}

/** The events by café, worked out once for each read: a city has a thousand cafés to ask it for. */
const byCafe = new WeakMap<MapEvent[], Map<string, MapEvent[]>>();
const NO_EVENTS: MapEvent[] = [];

/** A café's events this week, soonest first. */
export function eventsAt({ events }: Pick<Explore, 'events'>, cafeId: string): MapEvent[] {
  let known = byCafe.get(events);
  if (!known) {
    known = new Map();
    for (const event of [...events].sort((a, b) => a.day - b.day || a.starts - b.starts)) {
      const there = known.get(event.cafeId);
      if (there) there.push(event);
      else known.set(event.cafeId, [event]);
    }
    byCafe.set(events, known);
  }
  return known.get(cafeId) ?? NO_EVENTS;
}

/** Whether a filter keeps a café on the map. */
export function keeps(
  explore: Pick<Explore, 'clock' | 'events'>,
  filters: Filters,
  cafe: MapCafe,
): boolean {
  if (filters.openNow && !isOpen(cafe, explore.clock)) return false;
  if (filters.myCards && cafe.punches === null) return false;
  if (filters.events && eventsAt(explore, cafe.id).length === 0) return false;
  return true;
}

/** The cafés on the map, front first. Those a filter leaves out are not on it at all. */
export function shownCafes(explore: Explore, filters: Filters): MapCafe[] {
  return mapOrder(explore).filter((cafe) => keeps(explore, filters, cafe));
}

export const cafesWord = (count: number) => (count === 1 ? 'café' : 'cafés');

/** A challenge you are doing still needs this café. Never while challenges are hidden. */
const inChallenge = ({ challenge }: Pick<MapCafe, 'challenge'>) => LEADERBOARD_SHOWN && challenge;

/** Pink where you hold a card, cyan where a challenge counts, white otherwise. */
export function hutTone({ punches, challenge }: Pick<MapCafe, 'punches' | 'challenge'>): Tone {
  if (punches !== null) return 'pink';
  return inChallenge({ challenge }) ? 'cyan' : 'white';
}

type Card = Pick<MapCafe, 'punches' | 'slots' | 'rewardReady'>;
/**
 * What the read says where it does; else a waiting reward is a full card. Not from a kept copy,
 * which cannot say (data/copies.ts): then no reward is spoken of.
 */
export const rewardReady = ({ punches, slots, rewardReady: said }: Card): boolean =>
  said === undefined ? punches !== null && slots !== null && punches >= slots : said === true;

/** The person's card here as its cups show it; null while a kept copy cannot say. */
export const knownPunches = ({ punches, rewardReady: said }: Card): number | null =>
  said === null ? null : punches;

/** A café where a challenge counts gets the small cyan diamond on its label (5.12). */
export const hasDiamond = (cafe: Pick<MapCafe, 'challenge'>) => inChallenge(cafe);

/** The name a label has room for. */
export const labelName = (cafe: Pick<MapCafe, 'name' | 'shortName'>) =>
  cafe.name.length > LABEL_NAME_MAX ? cafe.shortName : cafe.name;

/**
 * A hut's label: the café in focus by name only; the others with the walk, or with Events on
 * the next event's time; "Closed" in place of either at a closed café. No walk to where they are.
 */
export function labelText(
  cafe: MapCafe,
  { now, focus, when, here }: { now: number; focus: boolean; when: string | null; here?: boolean },
): string {
  const name = labelName(cafe);
  if (!isOpen(cafe, now)) return `${name} · Closed`;
  const extra = when ?? (here ? null : walkTime(cafe.walkMinutes));
  return focus || !extra ? name : `${name} · ${extra}`;
}

/** What a screen reader says for a hut: "Grove Coffee, your card, 4 min walk, open until 6 pm". */
export function spokenCafe(cafe: MapCafe, now: number, here = false): string {
  return [
    cafe.name,
    cafe.punches === null ? null : 'your card',
    rewardReady(cafe) ? 'reward ready' : null,
    inChallenge(cafe)
      ? cafe.challengeTitle
        ? `counts toward your challenge, ${cafe.challengeTitle}`
        : 'counts toward a challenge'
      : null,
    here ? null : walkText(cafe.walkMinutes),
    statusText(cafe, now).replace(' · ', ', ').toLowerCase(),
    cafe.hoursConfirmed === false ? NOT_CONFIRMED.toLowerCase() : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** A café is ranked from this many reviews; before that it shows "New" (CLAUDE.md, Ranking). */
export const RANKED_FROM_REVIEWS = 5;
export const isRanked = (cafe: Pick<MapCafe, 'reviews'>) => cafe.reviews >= RANKED_FROM_REVIEWS;
const ranked = (cafe: MapCafe) => isRanked(cafe) && cafe.rating !== null;
/** "#2 in Gulberg", "New" under 5 reviews, or null for a café that has a rating and no place yet. */
const rankWords = (cafe: MapCafe): string | null =>
  !ranked(cafe) ? 'New' : cafe.rank ? `#${cafe.rank.inArea} in ${cafe.rank.area}` : null;

/** "1,204": a city has more than a thousand cafés. */
const number = (n: number) => n.toLocaleString('en-GB');
const line = (parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

/**
 * The box's muted lines under the name (5.1, 5.9, 5.15): "4 min walk · Open until 6 pm · 1 of 10", with
 * location off the rank in place of the walk. Hours nobody confirmed have a line of their own. With
 * large text each has its own, and the place in the order is only spoken (5.11). A café on its own has
 * no place in an order. `here`: they are checked in at it, so there is no walk (9.10).
 */
export function focusMeta(
  cafe: MapCafe,
  now: number,
  place: number,
  count: number,
  large = false,
  here = false,
): string[] {
  const walk = walkText(cafe.walkMinutes);
  const unsure = cafe.hoursConfirmed === false;
  const hours = unsure ? `${statusText(cafe, now)} · ${NOT_CONFIRMED}` : statusText(cafe, now);
  const order = count > 1 && !large ? `${number(place)} of ${number(count)}` : null;
  if (here) return [unsure ? line([order, hours]) : line([hours, order])];
  const where = walk ?? rankWords(cafe);
  let lines: string[];
  if (unsure) lines = [line([where, order]), hours];
  else if (large) lines = walk ? [walk, hours] : [hours, where ?? ''];
  else lines = [walk ? line([walk, hours, order]) : line([hours, where, order])];
  return lines.filter(Boolean);
}

/**
 * What a full card gives, as the café says it: "6 punches = 1 free drink". Null without a card. The words
 * are missing only from a read that does not have them.
 */
export const cardGives = ({ slots, rewardText }: Pick<MapCafe, 'slots' | 'rewardText'>) =>
  slots === null ? null : (rewardText ?? `${slots} punches = 1 reward`);

/** What a full card gives, from the café's own words: "1 free drink" of "6 punches = 1 free drink". */
const rewardOf = (text: string | null | undefined): string | null =>
  /=\s*(.+?)\s*$/.exec(text ?? '')?.[1] ?? null;

/**
 * The box's accent line, in the café's colour: the punch card in pink, the challenge in cyan, the
 * rating in white. Null when the line above it has said it already.
 */
export function focusNote(cafe: MapCafe): { text: string; tone: Tone } | null {
  const tone = hutTone(cafe);
  if (tone === 'pink') {
    if (knownPunches(cafe) === null) return { tone, text: 'Your card' };
    if (rewardReady(cafe)) return { tone, text: line(['Reward ready', rewardOf(cafe.rewardText)]) };
    const left = (cafe.slots ?? 0) - (cafe.punches ?? 0);
    return { tone, text: `${left} more for your reward` };
  }
  if (tone === 'cyan') {
    const title = cafe.challengeTitle;
    return {
      tone,
      // The challenge by its short title as 11.3 names it: "Challenge: Try 3 partner cafés…".
      text: title ? `Challenge: ${title}` : 'Counts toward a challenge',
    };
  }
  const located = cafe.walkMinutes !== null;
  if (!ranked(cafe)) return located ? { tone, text: 'New' } : null;
  const stars = cafe.rating!.toFixed(1);
  return { tone, text: located ? line([stars, rankWords(cafe)]) : `Rated ${stars}` };
}

/**
 * What the punch card here gives, plain white until the person holds one (5.14): "6 punches = 1 free
 * drink". Null at a café without a card, and once they hold it.
 */
export const focusOffer = (cafe: MapCafe): string | null =>
  cafe.punches === null ? cardGives(cafe) : null;

/** What the Events filter leaves, after "2 cafés". Without "this week" where it would be cut. */
export const withEvents = (tight: boolean) => (tight ? 'with events' : 'with events this week');

/**
 * "Gulberg III · 10 cafés nearby", or what else the map is showing. "Nearby" only while every one of them
 * is a short walk away: with the whole city on the map it is "Gulberg III · 28 cafés". `tight`: with
 * larger text a long line leaves its last words out.
 */
export function subLine(
  explore: Explore,
  filters: Filters,
  cafes: readonly MapCafe[],
  tight = false,
): string {
  const { area } = explore;
  const shown = cafes.length;
  if (filters.events) {
    return shown === 0
      ? `${area} · no events this week`
      : `${area} · ${number(shown)} ${cafesWord(shown)} ${withEvents(tight)}`;
  }
  if (!explore.position) return `${area} · location is off`;
  // With one further away open, that is on the map and counted: 5.5 is only for none at all.
  if (filters.openNow && shown === 0 && nothingOpen(explore))
    return `${area} · ${timeOfDay(explore.clock)}`;
  // 5.4: "3 cafés with your card".
  if (filters.myCards) return `${area} · ${number(shown)} ${cafesWord(shown)} with your card`;
  const near = cafes.every((cafe) => within(cafe, QUIET_WALK_MINUTES));
  return `${area} · ${number(shown)} ${cafesWord(shown)}${near ? ' nearby' : ''}`;
}

/** Today's event: full brightness on the map; later this week: 50% (CLAUDE.md, Communities). */
export const eventBrightness = (event: Pick<MapEvent, 'day'>) =>
  event.day === 0 ? ('today' as const) : ('thisWeek' as const);

/**
 * The events whose community marks float over a café (D67): tonight's always, at full strength,
 * whatever the filters; later this week's only with Events on. Soonest first.
 */
export function markedEvents(
  explore: Pick<Explore, 'events'>,
  filters: Filters,
  cafeId: string,
): MapEvent[] {
  const events = eventsAt(explore, cafeId);
  return filters.events ? events : events.filter((event) => event.day === 0);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue" for an event so many days from `today`. */
export function weekday(day: number, today: Date): string {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + day);
  return WEEKDAYS[date.getDay()]!;
}

/** What a host café's label says with Events on: "9 pm" today, else the day, "Tue". */
export const eventWhen = (event: MapEvent, today: Date) =>
  event.day === 0 ? timeOfDay(event.starts) : weekday(event.day, today);

/** "tonight", "today" or "Tue". */
export function eventDay(event: MapEvent, today: Date): string {
  if (event.day > 0) return weekday(event.day, today);
  return event.starts >= 17 * 60 ? 'tonight' : 'today';
}

/** "9 to 11 pm", or "11 am to 1 pm" across midday. */
export function eventHours({ starts, ends }: Pick<MapEvent, 'starts' | 'ends'>): string {
  const from = timeOfDay(starts);
  const to = timeOfDay(ends);
  const half = (text: string) => text.split(' ')[1];
  return half(from) === half(to) ? `${from.split(' ')[0]} to ${to}` : `${from} to ${to}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** An event's line in a list of several (5.7): "Tonight, 7 to 9 pm" or "Sat 7 Nov, 8 am". */
export function eventListWhen(event: MapEvent, today: Date): string {
  if (event.day === 0) {
    const day = eventDay(event, today);
    return `${day[0]!.toUpperCase()}${day.slice(1)}, ${eventHours(event)}`;
  }
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + event.day);
  return `${weekday(event.day, today)} ${date.getDate()} ${MONTHS[date.getMonth()]}, ${timeOfDay(event.starts)}`;
}

/** A few places left: a list row then counts against the capacity (canvas C1b, "9 of 12"). */
export const FEW_PLACES = 3;

/**
 * An event's row in a list: "9 of 12" when few places are left, else "11 going". Null in a kept copy,
 * which cannot say.
 */
export function goingText({ going, capacity }: Pick<MapEvent, 'going' | 'capacity'>) {
  if (going === null) return null;
  return capacity - going <= FEW_PLACES ? `${going} of ${capacity}` : `${going} going`;
}

/** What a screen reader says for a mark: "Margin Notes at Juniper, tonight". */
export const spokenEvent = (event: MapEvent, cafe: Pick<MapCafe, 'name'>, today: Date) =>
  `${event.community.name} at ${cafe.name}, ${eventDay(event, today)}`;
