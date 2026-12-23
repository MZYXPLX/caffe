// Friends and shared punches, from the server (docs/contracts/friends.md). Every rule is the
// server's: this file only words the question and reads the answer.
import type { TypedSupabaseClient } from '../../lib/supabase';
import { rewardItemOf } from './map';
import type {
  AddFriendResult,
  CodePerson,
  Friend,
  FriendsSource,
  FriendTag,
  LookResult,
  PunchShare,
  ShareAnswer,
  ShareMade,
  ShareOptions,
  ShareOrder,
  ShareRefusal,
  ShareWish,
} from '../types/friends';

type CafeJson = { id: string; name: string };
type OrderJson = {
  visit_id: string;
  cafe: CafeJson;
  brand_id: string;
  at: string;
  until: string;
  drinks: number;
  shared: number;
  can_share: number;
};
export type OptionsJson = OrderJson & {
  friends: (FriendTag & { can_receive: boolean })[];
  shares: ShareMade[];
};
type LosesJson = { id: string; reward_text: string }[];
type PreviewJson = {
  punches: number;
  can_share_after: number;
  card: { slots: number; punches: number };
  loses: LosesJson;
};
type DoneJson = {
  punches: number;
  shares: ShareMade[];
  card: { slots: number; punches: number; rewards_ready: number };
};
type HistoryJson = {
  id: string;
  way: 'given' | 'received';
  person: FriendTag | null;
  punches: number;
  taken_back: number;
  cafe: CafeJson;
  brand_id: string;
  at: string;
};
export type AddJson = {
  status: AddFriendResult['status'];
  friend?: FriendTag;
  person?: FriendTag;
  try_again_at?: string;
  whose?: 'yours' | 'theirs';
};

export type LookJson = {
  status: LookResult['status'];
  person?: CodePerson;
  try_again_at?: string;
};

type PhotoOf = (path: string | null) => string | null;
const NO_PHOTOS: PhotoOf = () => null;

const tagOf = ({ id, name, initials, photo }: FriendTag, photoOf: PhotoOf): FriendTag => ({
  id,
  name,
  initials,
  photo: photoOf(photo),
});

export const orderOf = (json: OrderJson): ShareOrder => ({
  visitId: json.visit_id,
  cafe: json.cafe,
  brandId: json.brand_id,
  at: json.at,
  until: json.until,
  drinks: json.drinks,
  shared: json.shared,
  canShare: json.can_share,
});

const madeOf = (shares: ShareMade[], photoOf: PhotoOf): ShareMade[] =>
  shares.map(({ id, person, punches, at }) => ({
    id,
    person: person && tagOf(person, photoOf),
    punches,
    at,
  }));

export const optionsOf = (json: OptionsJson, photoOf: PhotoOf = NO_PHOTOS): ShareOptions => ({
  ...orderOf(json),
  friends: json.friends.map((f) => ({ ...tagOf(f, photoOf), canReceive: f.can_receive })),
  shares: madeOf(json.shares, photoOf),
});

export function addResultOf(json: AddJson, photoOf: PhotoOf = NO_PHOTOS): AddFriendResult {
  const tryAgainAt = json.try_again_at ?? '';
  switch (json.status) {
    case 'added':
    case 'already':
      return { status: json.status, friend: tagOf(json.friend!, photoOf) };
    case 'you_blocked':
      return { status: json.status, person: tagOf(json.person!, photoOf) };
    case 'wait':
      return { status: json.status, tryAgainAt };
    case 'day_limit':
      return { status: json.status, whose: json.whose ?? 'yours', tryAgainAt };
    default:
      return { status: json.status };
  }
}

export function lookResultOf(json: LookJson, photoOf: PhotoOf = NO_PHOTOS): LookResult {
  switch (json.status) {
    case 'person':
    case 'you_blocked': {
      const { name, initials, photo } = json.person!;
      return { status: json.status, person: { name, initials, photo: photoOf(photo) } };
    }
    case 'wait':
      return { status: json.status, tryAgainAt: json.try_again_at ?? '' };
    default:
      return { status: json.status };
  }
}

/** The contract's refusals: by the code, and by `details` where a code has several. */
const REFUSALS: Record<string, ShareRefusal> = {
  CF111: 'too_late',
  CF112: 'not_enough',
  CF113: 'not_friends',
  CF114: 'cannot_receive',
  P0002: 'not_found',
  '42501': 'signed_out',
  '22023': 'refused',
};
type DbError = { code?: string; details?: string | null };
/** Null for an error that is not a refusal: it did not get there, and may be tried again. */
export function shareRefusalOf(error: DbError): ShareRefusal | null {
  if (error.code === '55000') return error.details === 'undone' ? 'undone' : 'changed';
  return REFUSALS[error.code ?? ''] ?? null;
}

const wishesJson = (wishes: ShareWish[]) =>
  wishes.map(({ personId, punches }) => ({ person_id: personId, punches }));

const PHOTOS = 'person-photos';
const LINK_SECONDS = 60;
/** A link is used again while it has this long left, so a list read twice does not load twice. */
const SPARE_MS = 10_000;

export function liveFriends({
  client,
  signedInUser,
  peopleChanged,
  changed,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** The friends list and the person pages read again. */
  peopleChanged: () => void;
  /** Everything reads again: a share moves punches and rewards. */
  changed: () => void;
}): FriendsSource {
  const links = new Map<string, { uri: string; until: number }>();
  /** Who was in the list when it was last read; null when this phone has changed it since. */
  let known: string | null = null;

  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  /** The photos of these people. One that got no link shows the initials. */
  async function photosFor(
    db: TypedSupabaseClient,
    people: (CodePerson | null | undefined)[],
  ): Promise<PhotoOf> {
    const paths = [...new Set(people.flatMap((p) => p?.photo ?? []))];
    const missing = paths.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
      const { data } = await db.storage
        .from(PHOTOS)
        .createSignedUrls(missing, LINK_SECONDS)
        .catch(() => ({ data: null }));
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return (path) => (path ? (links.get(path)?.uri ?? null) : null);
  }

  async function answer<J, T>(
    run: (db: TypedSupabaseClient) => PromiseLike<{ data: unknown; error: DbError | null }>,
    read: (json: J, db: TypedSupabaseClient) => T | Promise<T>,
  ): Promise<ShareAnswer<T>> {
    const db = await signedIn();
    if (!db) return { ok: false, reason: 'signed_out' };
    const { data, error } = await run(db);
    if (!error) return { ok: true, data: await read(data as J, db) };
    const reason = shareRefusalOf(error);
    if (!reason) throw error;
    return { ok: false, reason };
  }

  return {
    async code() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_friend_code');
      if (error) throw error;
      const json = data as { link: string; expires_at: string; refresh_at: string };
      return { link: json.link, expiresAt: json.expires_at, refreshAt: json.refresh_at };
    },
    async look(code) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('look_at_friend_code', { p_code: code });
      if (error) throw error;
      const json = data as LookJson;
      return lookResultOf(json, await photosFor(db, [json.person]));
    },
    async add(code) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('add_friend', { p_code: code });
      if (error) throw error;
      const json = data as AddJson;
      if (json.status === 'added') {
        known = null;
        peopleChanged();
      }
      return addResultOf(json, await photosFor(db, [json.friend, json.person]));
    },
    async list() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_friends');
      if (error) throw error;
      const { friends } = data as { friends: Friend[] };
      // Somebody scanned this person's code, or left them: this phone is not told, so the first read
      // that finds out, as on the code's screen, has the list behind it read again.
      const ids = friends.map((f) => f.id).join();
      const moved = known !== null && known !== ids;
      known = ids;
      if (moved) peopleChanged();
      const photoOf = await photosFor(db, friends);
      return friends.map((f) => ({ ...tagOf(f, photoOf), since: f.since }));
    },
    async remove(id) {
      const db = await signedIn();
      if (!db) return;
      const { error } = await db.rpc('remove_friend', { p_person_id: id });
      if (error) throw error;
      known = null;
      peopleChanged();
    },

    async orders() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_shareable_orders');
      if (error) throw error;
      return (data as OrderJson[]).map(orderOf);
    },
    async options(visitId) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('share_options', { p_visit_id: visitId });
      if (error && shareRefusalOf(error) === 'not_found') return null;
      if (error) throw error;
      const json = data as OptionsJson;
      const people = [...json.friends, ...json.shares.map((s) => s.person)];
      return optionsOf(json, await photosFor(db, people));
    },
    preview: (visitId, wishes) =>
      answer(
        (db) => db.rpc('share_preview', { p_visit_id: visitId, p_shares: wishesJson(wishes) }),
        (json: PreviewJson) => ({
          punches: json.punches,
          canShareAfter: json.can_share_after,
          card: json.card,
          loses: json.loses.map((r) => ({ id: r.id, item: rewardItemOf(r.reward_text) })),
        }),
      ),
    async share(visitId, wishes, loses, requestId) {
      const done = await answer(
        (db) =>
          db.rpc('share_punches', {
            p_visit_id: visitId,
            p_shares: wishesJson(wishes),
            p_loses: loses,
            p_request_id: requestId,
          }),
        async (json: DoneJson, db) => ({
          punches: json.punches,
          shares: madeOf(
            json.shares,
            await photosFor(
              db,
              json.shares.map((s) => s.person),
            ),
          ),
          card: {
            slots: json.card.slots,
            punches: json.card.punches,
            rewardsReady: json.card.rewards_ready,
          },
        }),
      );
      // Shared, or refused because something moved: what the phone shows is behind either way.
      changed();
      return done;
    },
    async history() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_punch_shares');
      if (error) throw error;
      // The rows show names only, so no photo is asked for.
      return (data as HistoryJson[]).map(
        ({ taken_back: takenBack, brand_id: brandId, person, ...share }): PunchShare => ({
          id: share.id,
          way: share.way,
          person: person && tagOf(person, NO_PHOTOS),
          punches: share.punches,
          takenBack,
          cafe: share.cafe,
          brandId,
          at: share.at,
        }),
      );
    },
  };
}
