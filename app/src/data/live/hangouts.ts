// Hangouts, from the server (docs/contracts/hangouts.md). Every rule is the server's: this file only
// words the question and reads the answer.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  Hangout,
  HangoutAnswer,
  HangoutButton,
  HangoutChanges,
  HangoutPage,
  HangoutPerson,
  HangoutPlace,
  HangoutRefusal,
  HangoutRequests,
  HangoutsSource,
  HangoutStatus,
  HangoutsTab,
  MyPlace,
  NearEvent,
  NearHangouts,
} from '../types/hangouts';
import type { PageCommunity } from '../types/people';

type PersonJson = {
  id: string;
  name: string;
  initials: string;
  /** In verification-pictures. */
  picture: string | null;
  since: string;
  communities: PageCommunity[];
};
export type HangoutJson = {
  id: string;
  title: string;
  verify: boolean;
  /** Left out by a server that has none that are on now. */
  now?: boolean;
  status: HangoutStatus;
  until?: string | null;
  where?: string | null;
  coming?: string[] | null;
  day: string;
  area: string | null;
  city: string;
  mine: { status: MyPlace };
  button: { kind: HangoutButton } | null;
  starts_at?: string;
  women_only?: boolean;
  /** Null, as `going`, for a friend who is not verified. */
  people?: number | null;
  going?: number | null;
  places_left?: number;
  starter?: PersonJson | null;
  waiting?: number;
};
type PlaceJson =
  | {
      kind: 'cafe';
      cafe: {
        id: string;
        name: string;
        area: string;
        city: string;
        address: string | null;
        lat: number;
        lon: number;
      };
    }
  | { kind: 'elsewhere'; name: string };
export type HangoutPageJson = HangoutJson & {
  guests?: PersonJson[];
  place?: PlaceJson | null;
  chat_id?: string | null;
};
export type HangoutsJson = {
  access: HangoutsTab['access'];
  own: string | null;
  own_now?: string | null;
  on_now?: HangoutJson[];
  yours: HangoutJson[];
  open: HangoutJson[];
};
export type NearJson = {
  access: HangoutsTab['access'];
  groups: { group: string; areas: string[] }[];
  hangouts: (HangoutJson & { group: string | null })[];
  events: (Omit<NearEvent, 'community'> & {
    /** `mark`: where its picture is; null while it has none. */
    community: { id: string; name: string; mark: string | null };
  })[];
};
export type HangoutRequestsJson = {
  id: string;
  title: string;
  now?: boolean;
  until?: string | null;
  status: HangoutStatus;
  people: number;
  going: number;
  full: boolean;
  waiting: PersonJson[];
  guests: PersonJson[];
};

type LinkOf = (person: PersonJson) => string | null;
const NO_LINKS: LinkOf = () => null;

const personOf = (json: PersonJson, linkOf: LinkOf): HangoutPerson => ({
  id: json.id,
  name: json.name,
  initials: json.initials,
  photo: linkOf(json),
  since: json.since,
  communities: json.communities.map(({ id, name, kind }) => ({ id, name, kind })),
});

/**
 * Whether this person may know where it is: the starter, who they accepted, and somebody else only while
 * it is on now, for the server gives the café to the starter's friends then. Whatever an answer holds,
 * the place goes no further.
 */
const mayKnowWhere = ({ mine, now, status, verify }: HangoutJson) =>
  mine.status === 'starter' ||
  mine.status === 'going' ||
  (mine.status !== 'declined' && !verify && now === true && status === 'on');

export const hangoutOf = (json: HangoutJson, linkOf: LinkOf = NO_LINKS): Hangout => ({
  id: json.id,
  title: json.title,
  locked: json.verify,
  now: json.now ?? false,
  status: json.status,
  until: json.until ?? null,
  where: (mayKnowWhere(json) && json.where) || null,
  coming: (json.mine.status === 'starter' && json.coming) || null,
  day: json.day,
  area: json.area,
  city: json.city,
  startsAt: json.starts_at ?? null,
  womenOnly: json.women_only ?? false,
  people: json.people ?? null,
  going: json.going ?? null,
  placesLeft: json.places_left ?? null,
  starter: json.starter ? personOf(json.starter, linkOf) : null,
  mine: json.mine.status,
  waiting: json.waiting ?? null,
  button: json.button?.kind ?? null,
});

function placeOf(json: PlaceJson): HangoutPlace {
  if (json.kind === 'elsewhere') return { kind: 'elsewhere', name: json.name };
  const { id, name, area, city, address, lat, lon } = json.cafe;
  return { kind: 'cafe', cafe: { id, name, area, city, address: address ?? '', lat, lon } };
}

/** The chat goes to who is in it, and the place no further than `where`. */
export function hangoutPageOf(json: HangoutPageJson, linkOf: LinkOf = NO_LINKS): HangoutPage {
  const inIt = json.mine.status === 'starter' || json.mine.status === 'going';
  return {
    ...hangoutOf(json, linkOf),
    // Who comes to one that is on now is for who is in it; to a planned one, for verified people.
    guests:
      json.button?.kind === 'verify' || (json.now && !inIt)
        ? []
        : (json.guests ?? []).map((p) => personOf(p, linkOf)),
    place: mayKnowWhere(json) && json.place ? placeOf(json.place) : null,
    chatId: (inIt && json.chat_id) || null,
  };
}

export const requestsOf = (
  json: HangoutRequestsJson,
  linkOf: LinkOf = NO_LINKS,
): HangoutRequests => ({
  id: json.id,
  title: json.title,
  // Left out, it shows by who waits: while it is on, that is only in one that is on now.
  now: json.now ?? (json.status === 'on' && json.waiting.length > 0),
  status: json.status,
  until: json.until ?? null,
  people: json.people,
  going: json.going,
  full: json.full,
  waiting: json.waiting.map((p) => personOf(p, linkOf)),
  guests: json.guests.map((p) => personOf(p, linkOf)),
});

export const nearOf = (json: NearJson, linkOf: LinkOf = NO_LINKS): NearHangouts => ({
  access: json.access,
  groups: json.groups.map(({ group, areas }) => ({ group, areas })),
  hangouts: json.hangouts.map((h) => ({ ...hangoutOf(h, linkOf), group: h.group })),
  events: json.events.map(({ id, title, day, area, group, community }) => ({
    id,
    title,
    day,
    area,
    group,
    community: { id: community.id, name: community.name, mark: Boolean(community.mark) },
  })),
});

type DbError = { code?: string; details?: string | null; hint?: string | null };

/** By the code; where a code has several meanings, `details` says which. */
const BY_CODE: Record<string, HangoutRefusal> = {
  P0002: 'not_found',
  '42501': 'signed_out',
  CF164: 'verify',
  CF070: 'terms',
  CF071: 'suspended',
  CF073: 'words',
  CF074: 'contact',
  CF122: 'day',
  CF180: 'one_open',
  CF181: 'full',
  CF182: 'declined',
  CF184: 'women',
  CF186: 'place_in_title',
  CF187: 'hangout_on',
  CF188: 'not_here',
};
const BY_DETAILS: Record<string, readonly HangoutRefusal[]> = {
  CF183: ['cancelled', 'started', 'over'],
  CF185: ['going', 'who'],
  '22023': ['starts_at', 'point'],
};

/** Null for an error that is no refusal: it did not get there, and may be tried again. */
export function hangoutRefusalOf(
  error: DbError,
): { reason: HangoutRefusal; until?: string; hangoutId?: string } | null {
  const { code = '', details, hint } = error;
  const several = BY_DETAILS[code];
  if (several) return { reason: several.find((one) => one === details) ?? 'refused' };
  const reason = BY_CODE[code];
  if (!reason) return null;
  if (reason === 'day' && hint) return { reason, until: hint };
  if ((reason === 'one_open' || reason === 'hangout_on') && hint)
    return { reason, hangoutId: hint };
  return { reason };
}

/** What a draft says to the server. A value that is left out stays as it is. */
export function draftJson({ title, startsAt, people, womenOnly, place }: HangoutChanges) {
  return {
    p_title: title,
    p_starts_at: startsAt,
    p_people: people,
    p_women_only: womenOnly,
    ...(place?.kind === 'cafe' ? { p_cafe_id: place.cafeId } : {}),
    ...(place?.kind === 'elsewhere'
      ? { p_place: place.name, p_lat: place.near.lat, p_lon: place.near.lon }
      : {}),
  };
}

const PICTURES = 'verification-pictures';
const LINK_SECONDS = 60;
/** A link is used again while it has this long left, so a list read twice does not load twice. */
const SPARE_MS = 10_000;

export function liveHangouts({
  client,
  signedInUser,
  hangoutsChanged,
  nowChanged,
}: {
  /** Throws while the phone has no connection. */
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Only the hangouts, and the pages opened from them, read again. */
  hangoutsChanged: () => void;
  /** The same, with the check-in it is in and the friends at cafés: one began, or was found gone. */
  nowChanged: () => void;
}): HangoutsSource {
  const links = new Map<string, { uri: string; until: number }>();

  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  /** The pictures of these people. One that got no link shows the initials. */
  async function linksFor(
    db: TypedSupabaseClient,
    people: (PersonJson | null | undefined)[],
  ): Promise<LinkOf> {
    const paths = [...new Set(people.flatMap((p) => p?.picture ?? []))];
    const missing = paths.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
      const { data } = await db.storage
        .from(PICTURES)
        .createSignedUrls(missing, LINK_SECONDS)
        .catch(() => ({ data: null }));
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return ({ picture }) => (picture ? (links.get(picture)?.uri ?? null) : null);
  }
  const pageFrom = async (db: TypedSupabaseClient, json: HangoutPageJson) =>
    hangoutPageOf(json, await linksFor(db, [json.starter, ...(json.guests ?? [])]));
  const pageOrNone = (db: TypedSupabaseClient, json: HangoutPageJson | null) =>
    json ? pageFrom(db, json) : null;
  const requestsFrom = async (db: TypedSupabaseClient, json: HangoutRequestsJson) =>
    requestsOf(json, await linksFor(db, [...json.waiting, ...json.guests]));

  async function write<J, T>(
    run: (db: TypedSupabaseClient) => PromiseLike<{ data: unknown; error: DbError | null }>,
    read: (db: TypedSupabaseClient, json: J) => T | Promise<T>,
    moved: () => void = hangoutsChanged,
  ): Promise<HangoutAnswer<T>> {
    const db = await signedIn();
    if (!db) return { ok: false, reason: 'signed_out' };
    const { data, error } = await run(db);
    const refusal = error && hangoutRefusalOf(error);
    if (error && !refusal) throw error;
    // Done, or refused because something moved: what the phone shows is behind either way.
    moved();
    return refusal ? { ok: false, ...refusal } : { ok: true, data: await read(db, data as J) };
  }

  return {
    async tab() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_hangouts');
      if (error) throw error;
      const json = data as HangoutsJson;
      const onNow = json.on_now ?? [];
      const linkOf = await linksFor(
        db,
        [...onNow, ...json.yours, ...json.open].map((h) => h.starter),
      );
      return {
        access: json.access,
        own: json.own,
        ownNow: json.own_now ?? null,
        onNow: onNow.map((h) => hangoutOf(h, linkOf)),
        yours: json.yours.map((h) => hangoutOf(h, linkOf)),
        open: json.open.map((h) => hangoutOf(h, linkOf)),
      };
    },
    async near() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('hangouts_near');
      if (error) throw error;
      const json = data as NearJson;
      return nearOf(
        json,
        await linksFor(
          db,
          json.hangouts.map((h) => h.starter),
        ),
      );
    },
    async page(id) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('hangout_page', { p_hangout_id: id });
      // 22P02: a link with something in it that is no id.
      if (error && ['P0002', '22P02'].includes(error.code)) return null;
      if (error) throw error;
      return data ? pageFrom(db, data as HangoutPageJson) : null;
    },
    async requests(id) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('hangout_requests', { p_hangout_id: id });
      if (error && ['P0002', '22P02'].includes(error.code)) return null;
      if (error) throw error;
      return requestsFrom(db, data as HangoutRequestsJson);
    },

    start: ({ title, startsAt, people, ...draft }) =>
      write(
        (db) =>
          db.rpc('start_hangout', {
            ...draftJson(draft),
            p_title: title,
            p_starts_at: startsAt,
            p_people: people,
          }),
        pageFrom,
      ),
    startNow: ({ id, checkInId, title, people, womenOnly }) =>
      write(
        (db) =>
          db.rpc('start_hangout_now', {
            p_id: id,
            p_check_in_id: checkInId,
            p_title: title,
            p_people: people,
            p_women_only: womenOnly,
          }),
        pageFrom,
        nowChanged,
      ),
    change: (id, changes) =>
      write(
        (db) => db.rpc('change_hangout', { ...draftJson(changes), p_hangout_id: id }),
        pageFrom,
      ),
    cancel: (id) => write((db) => db.rpc('cancel_hangout', { p_hangout_id: id }), pageFrom),

    ask: (id) => write((db) => db.rpc('ask_hangout', { p_hangout_id: id }), pageFrom),
    withdraw: (id) =>
      write((db) => db.rpc('withdraw_hangout_request', { p_hangout_id: id }), pageOrNone),
    leave: (id) => write((db) => db.rpc('leave_hangout', { p_hangout_id: id }), pageOrNone),
    answer: (id, personId, accept) =>
      write(
        (db) =>
          db.rpc('answer_hangout_request', {
            p_hangout_id: id,
            p_person_id: personId,
            p_accept: accept,
          }),
        requestsFrom,
      ),
    remove: (id, personId) =>
      write(
        (db) => db.rpc('remove_from_hangout', { p_hangout_id: id, p_person_id: personId }),
        requestsFrom,
      ),

    report: (id, reason, note) =>
      write(
        (db) => db.rpc('report_hangout', { p_hangout_id: id, p_reason: reason, p_note: note }),
        () => null,
      ),
    reportPerson: (id, personId, reason, note) =>
      write(
        (db) =>
          db.rpc('report_from_hangout', {
            p_hangout_id: id,
            p_person_id: personId,
            p_reason: reason,
            p_note: note,
          }),
        () => null,
      ),
    refresh: hangoutsChanged,
  };
}
