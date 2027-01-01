// Explore and the café page from the server (C2): the map, the ranked lists, search and one café,
// by explore_map, search_cafes and cafe_page. Signed-out people may read them too: the server
// then gives no card, no reward and no events. What the server does not know yet (reviews, ranks,
// challenges) is null or empty, never made up.
import { distanceMetres, hoursText, walkMinutesTo } from '../../lib/cafe';
import type { Database } from '../../lib/database.types';
import { rankOrder } from '../../lib/rankedList';
import { dateNow } from '../../lib/serverClock';
import type { TypedSupabaseClient } from '../../lib/supabase';
import { turnOnLocation } from '../location';
import type { DataSource } from '../source';
import type {
  AreaGroup,
  CafeDetails,
  EventAudience,
  MapCafe,
  MapEvent,
  Neighbourhood,
  Place,
} from '../types';
import { myRsvpOf, type MineJson } from './myRsvp';

type Functions = Database['public']['Functions'];
type Returned = Functions['explore_cafes']['Returns'][number];
type Unset =
  | 'punches'
  | 'popular_place'
  | 'rating'
  | 'rank_in_area'
  | 'rank_in_city'
  // Null for a café without a punch card or a brand.
  | 'brand_id'
  | 'brand_name'
  | 'slots'
  | 'days_since_joined'
  // Null below 10.
  | 'visits_30_days'
  // Null without a card.
  | 'reward_text';
/** One café of explore_map. The generated types leave out that these columns can be null. */
export type ExploreRow = Omit<Returned, Unset> & { [K in Unset]: Returned[K] | null };

type EventJson = {
  id: string;
  starts_at: string;
  ends_at: string;
  day: number;
  going: number;
  capacity: number;
  title: string;
  places_left: number;
  audience: EventAudience;
  approval: boolean;
  walk_in_open: boolean;
  mine: MineJson | null;
  in?: boolean;
  community: { id: string; name: string; kind: string };
};
type SearchJson = {
  query: string;
  city: Neighbourhood | null;
  groups: AreaGroup[];
  neighbourhoods: Neighbourhood[];
  in_area: { area: string; areas: string[]; total: number; cafes: ExploreRow[] } | null;
  named: ExploreRow[];
  named_total: number;
};
type PageJson = {
  cafe: ExploreRow;
  details: {
    description: string | null;
    address: string | null;
    phone: string | null;
    reward_text: string | null;
  };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The city the server answers for unless told another. */
const CITY = 'Lahore';

const MINUTE_MS = 60_000;
const DAY = 24 * 60;
/** Lahore is five hours ahead of UTC all year. */
const LAHORE_MS = 5 * 60 * MINUTE_MS;

/** The day of the week (0 is Sunday) and the minutes after midnight in Lahore. */
export function lahoreTime(at: Date): { day: number; minute: number } {
  const there = new Date(at.getTime() + LAHORE_MS);
  return { day: there.getUTCDay(), minute: there.getUTCHours() * 60 + there.getUTCMinutes() };
}

// By getUTCDay.
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** Minutes after midnight; `closes` is above a day when the café closes after midnight. */
type Range = { opens: number; closes: number };

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}

/** cafes.hours for one day, earliest first; none on a closed day. */
function rangesOn(hours: unknown, day: number): Range[] {
  const given = (hours as Record<string, [string, string][] | undefined> | null)?.[DAY_KEYS[day]!];
  return (given ?? [])
    .map(([from, to]) => {
      const [opens, closes] = [minutesOf(from), minutesOf(to)];
      return { opens, closes: closes <= opens ? closes + DAY : closes };
    })
    .sort((a, b) => a.opens - b.opens);
}

/**
 * The hours that matter now, in the app's one pair: those the café is open on, else the next ones.
 * The pair is always closed by the app's rule (lib/map/cafes `isOpen`) when the café is closed. A
 * café that has given no hours reads as closed.
 */
export function hoursNow(hours: unknown, now: Date): Range {
  const { day, minute } = lahoreTime(now);
  const lastNight = rangesOn(hours, (day + 6) % 7).find((r) => minute < r.closes - DAY);
  if (lastNight) return lastNight;
  const today = rangesOn(hours, day);
  const open = today.find((r) => minute >= r.opens && minute < r.closes);
  if (open) return open;
  const later = today.find((r) => r.opens > minute);
  // Early in the day, a close past midnight would read as last night's, which was not open.
  if (later) return minute < later.closes - DAY ? { ...later, closes: DAY } : later;
  for (let ahead = 1; ahead <= 7; ahead++) {
    const next = rangesOn(hours, (day + ahead) % 7)[0];
    if (next) return { opens: next.opens, closes: next.opens };
  }
  return { opens: 0, closes: 0 };
}

/** The week as the café page lists it, days with the same hours together; none when not given. */
export function weekOf(hours: unknown, now: Date): CafeDetails['week'] {
  if (DAY_KEYS.every((_, day) => rangesOn(hours, day).length === 0)) return [];
  const today = lahoreTime(now).day;
  const groups: { days: number[]; hours: string }[] = [];
  for (const day of MONDAY_FIRST) {
    const ranges = rangesOn(hours, day);
    const text = ranges.map((r) => hoursText(r.opens, r.closes)).join(', ') || 'Closed';
    const last = groups[groups.length - 1];
    if (last?.hours === text) last.days.push(day);
    else groups.push({ days: [day], hours: text });
  }
  return groups.map(({ days, hours: text }) => {
    const first = DAY_NAMES[days[0]!]!;
    const last = DAY_NAMES[days[days.length - 1]!]!;
    const named =
      days.length === 7
        ? 'Every day'
        : days.length === 1
          ? first
          : `${first} ${days.length === 2 ? 'and' : 'to'} ${last}`;
    return { days: named, hours: text, today: days.includes(today) };
  });
}

/**
 * The punches a card shows: while a reward waits and nothing is on the new card yet, the full card
 * that made it, as in Wallet (lib/wallet `cardFace`). A card begun before the café lowered its
 * slots is not full until the server says so: its next punch fills it.
 */
function facePunches({ punches, slots, reward_ready }: ExploreRow): number | null {
  // No punch card here.
  if (slots === null) return null;
  if (reward_ready && !punches) return slots;
  return punches === null ? null : Math.min(punches, slots - 1);
}

export function mapCafeOf(row: ExploreRow, position: Place | null, now: Date): MapCafe {
  const place = { lat: row.lat, lon: row.lon };
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    look: { building: row.building, paint: row.paint },
    area: row.area,
    city: row.city,
    ...place,
    ...hoursNow(row.hours, now),
    hoursConfirmed: row.hours_confirmed,
    slots: row.slots,
    rewardText: row.reward_text,
    punches: facePunches(row),
    rewardReady: row.reward_ready,
    // The server has no challenges yet.
    challenge: false,
    walkMinutes: position ? walkMinutesTo(position, place) : null,
    visits30Days: row.visits_30_days,
    rating: row.rating,
    reviews: row.reviews,
    rank:
      row.rank_in_area !== null && row.rank_in_city !== null
        ? { area: row.area, inArea: row.rank_in_area, inCity: row.rank_in_city }
        : null,
    activity: {
      checkInsLastHour: row.check_ins_last_hour,
      popular: row.is_popular,
      daysSinceJoined: row.days_since_joined,
      cafesInArea: row.cafes_in_area,
    },
  };
}

/** A café's events this week. One that began last night starts before midnight, below 0. */
export function mapEventsOf(row: Pick<ExploreRow, 'id' | 'events'>, now: Date): MapEvent[] {
  const { minute } = lahoreTime(now);
  const midnight = Math.floor(now.getTime() / MINUTE_MS) - minute;
  return (row.events as EventJson[]).map((event) => {
    const from = midnight + event.day * DAY;
    const { id, name, kind } = event.community;
    return {
      id: event.id,
      cafeId: row.id,
      community: { id, name, kind },
      day: event.day,
      starts: Math.floor(Date.parse(event.starts_at) / MINUTE_MS) - from,
      ends: Math.floor(Date.parse(event.ends_at) / MINUTE_MS) - from,
      going: event.going,
      capacity: event.capacity,
      title: event.title,
      placesLeft: event.places_left,
      audience: event.audience,
      approval: event.approval,
      walkInOpen: event.walk_in_open,
      ...(event.mine ? { mine: myRsvpOf(event.mine) } : {}),
      checkedIn: event.in,
    };
  });
}

/** Days since 1970 in Lahore. */
export const lahoreDays = (at: Date): number =>
  Math.floor((at.getTime() + LAHORE_MS) / (DAY * MINUTE_MS));

/** What the live source already has, handed over so the two files do not import each other. */
export type ExploreTools = {
  client: () => TypedSupabaseClient | null;
  position: () => Promise<Place | null>;
  /** Every screen that shows the person's own data reads again. */
  changed: () => void;
};

export function liveExplore({
  client,
  position,
  changed,
}: ExploreTools): Pick<
  DataSource,
  'explore' | 'rankedCafes' | 'searchCafes' | 'cafePage' | 'turnOnLocation'
> {
  /** The live cafés of the city or one area, nearest first, or by name with location off. */
  async function read(db: TypedSupabaseClient, area?: string) {
    const [result, place] = await Promise.all([
      // One list of any length; as rows, 1,000 would be all that comes.
      db.rpc('explore_map', area === undefined ? {} : { p_area: area }),
      position(),
    ]);
    if (result.error) throw result.error;
    const found = (result.data ?? []) as unknown as ExploreRow[];
    const now = dateNow();
    const all = found.map((row) => mapCafeOf(row, place, now));
    const cafes = place
      ? all
          .map((cafe) => ({ cafe, metres: distanceMetres(place, cafe) }))
          .sort((a, b) => a.metres - b.metres)
          .map(({ cafe }) => cafe)
      : all;
    return { found, cafes, place, now, clock: lahoreTime(now).minute };
  }

  return {
    // The whole city's cafés: nearest first, in the nearest one's neighbourhood. With location off
    // there is no neighbourhood to name, as the server knows no home one, so it is the city (5.9).
    async explore() {
      const db = client();
      if (!db) return null;
      const { found, cafes, place, now, clock } = await read(db);
      if (cafes.length === 0) return null;
      return {
        area: place ? cafes[0]!.area : CITY,
        city: CITY,
        position: place,
        clock,
        cafes,
        events: found.flatMap((row) => mapEventsOf(row, now)),
      };
    },

    async rankedCafes(scope) {
      const db = client();
      if (!db) return null;
      const { cafes, place, clock } = await read(
        db,
        scope.kind === 'area' ? scope.area : undefined,
      );
      if (cafes.length === 0) return null;
      const area =
        scope.kind === 'area'
          ? scope.area
          : scope.kind === 'nearby' && place
            ? cafes[0]!.area
            : null;
      return {
        area,
        city: CITY,
        clock,
        position: place,
        cafes:
          area === null
            ? rankOrder(cafes, 'city')
            : rankOrder(
                cafes.filter((cafe) => cafe.area === area),
                'area',
              ),
      };
    },

    async searchCafes(query) {
      const db = client();
      if (!db) return null;
      const [result, place] = await Promise.all([
        db.rpc('search_cafes', { p_query: query }),
        position(),
      ]);
      if (result.error) throw result.error;
      const found = result.data as unknown as SearchJson;
      const now = dateNow();
      const cafes = (list: ExploreRow[]) => list.map((row) => mapCafeOf(row, place, now));
      return {
        query: found.query,
        city: found.city,
        groups: found.groups,
        neighbourhoods: found.neighbourhoods,
        inArea: found.in_area && { ...found.in_area, cafes: cafes(found.in_area.cafes) },
        named: cafes(found.named),
        namedTotal: found.named_total,
        clock: lahoreTime(now).minute,
      };
    },

    async cafePage(id) {
      const db = client();
      if (!db || !UUID.test(id)) return null;
      const [result, place] = await Promise.all([
        db.rpc('cafe_page', { p_cafe_id: id }),
        position(),
      ]);
      if (result.error) throw result.error;
      const page = result.data as unknown as PageJson | null;
      if (!page) return null;
      const now = dateNow();
      const { description, address, phone, reward_text } = page.details;
      return {
        cafe: mapCafeOf(page.cafe, place, now),
        clock: lahoreTime(now).minute,
        position: place,
        details: {
          description,
          address: address ?? '',
          ...(phone ? { phone } : {}),
          // The page draws captions of placeholders, not yet the café's own pictures.
          photos: [],
          week: weekOf(page.cafe.hours, now),
          rewardText: reward_text,
          scores: null,
          tags: [],
          reviews: [],
        },
        events: mapEventsOf(page.cafe, now),
      };
    },

    async turnOnLocation() {
      if (await turnOnLocation()) changed();
    },
  };
}
