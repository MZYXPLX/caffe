// The person page, blocking, hiding and reporting, from the server (docs/contracts/people.md).
// Photos are in a private bucket: a link is asked for when a page is read, and works for a minute.
import { clearPictures } from '../../lib/pictures';
import type { TypedSupabaseClient } from '../../lib/supabase';
import {
  type BlockedPerson,
  type MeetingAccess,
  type MyPage,
  type PagePhoto,
  type PeopleResult,
  type PeopleSource,
  type PersonPage,
} from '../types/people';

type PhotoJson = { id: string; path: string };
type OpenJson = {
  state: 'open';
  you: boolean;
  name: string;
  initials: string;
  scanned: boolean;
  area: string | null;
  city: string | null;
  photos: PhotoJson[];
  prompts: { key: string; prompt: string; answer: string }[];
  communities: { id: string; name: string; kind: string }[];
  shared: { id: string; name: string }[];
  season: { xp: number; rank: number | null } | null;
  since: string;
  cafe_visits: number;
  hangouts: number;
};
export type PersonPageJson =
  | OpenJson
  | { state: 'private'; name: string; initials: string }
  | { state: 'left' }
  | { state: 'unavailable' };

export type MyPageJson = {
  visibility: 'everyone' | 'hangouts' | 'private';
  photos: PhotoJson[];
  prompts: { key: string; prompt: string; answer: string }[];
  choices: { key: string; prompt: string }[];
  area: string | null;
  communities: { id: string; name: string; kind: string; shown: boolean }[];
};
type AccessJson = {
  terms: string | null;
  suspended: { reason: string } | null;
  ask_photo: boolean;
};

type UriOf = (path: string) => string | null;
const photosOf = (photos: PhotoJson[], uriOf: UriOf): PagePhoto[] =>
  photos.map(({ id, path }) => ({ id, uri: uriOf(path) }));

export function personPageOf(json: PersonPageJson, uriOf: UriOf): PersonPage {
  if (json.state !== 'open') return json;
  const { photos, cafe_visits: cafeVisits, ...page } = json;
  return { ...page, cafeVisits, photos: photosOf(photos, uriOf) };
}

export const myPageOf = (json: MyPageJson, uriOf: UriOf): MyPage => ({
  // "Nobody" is not on the boards; the nearest one that is.
  audience: json.visibility === 'everyone' ? 'everyone' : 'hangouts',
  photos: photosOf(json.photos, uriOf),
  prompts: json.prompts,
  choices: json.choices.map(({ key, prompt }) => ({ key, prompt })),
  area: json.area,
  communities: json.communities,
});

const accessOf = (json: AccessJson): MeetingAccess => ({
  terms: json.terms,
  suspended: json.suspended?.reason ?? null,
  askPhoto: json.ask_photo,
});

/** The server's own refusals; anything else did not get there. */
const OURS = /^(42501|P0002|22023|55000|CF0\d\d|CF122)$/;

type DbError = { code?: string; details?: string | null };
/** The server's word. An error that is not a refusal is thrown: the screen says to try again. */
export function answerOf(error: DbError | null): PeopleResult {
  if (!error) return { ok: true };
  if (!OURS.test(error.code ?? '')) throw error;
  const word = error.details ?? '';
  return { ok: false, reason: /^[a-z_]+$/.test(word) ? word : 'not_saved' };
}

/** A name nobody else has for the file. Not a secret: the policy keeps the photo, not its name. */
const newFileId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });

const BUCKET = 'person-photos';
const LINK_SECONDS = 60;
/** A link is used again while it has this long left, so a page read twice does not load twice. */
const SPARE_MS = 10_000;

type Me = { db: TypedSupabaseClient; userId: string };

export function livePeople({
  client,
  signedInUser,
  peopleChanged,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Only the person pages read again. */
  peopleChanged: () => void;
}): PeopleSource {
  const links = new Map<string, { uri: string; until: number }>();
  /** By photo: its file, for Undo. */
  const paths = new Map<string, string>();

  async function signedIn(): Promise<Me | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  async function linksFor(db: TypedSupabaseClient, photos: PhotoJson[]): Promise<UriOf> {
    photos.forEach(({ id, path }) => paths.set(id, path));
    const missing = photos
      .map((p) => p.path)
      .filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
      const { data } = await db.storage.from(BUCKET).createSignedUrls(missing, LINK_SECONDS);
      // One that got no link keeps its place, marked.
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return (path) => links.get(path)?.uri ?? null;
  }

  async function read<T>(run: (me: Me) => Promise<T>): Promise<T | null> {
    const me = await signedIn();
    return me ? run(me) : null;
  }
  async function write(
    run: (me: Me) => PromiseLike<{ error: DbError | null }>,
  ): Promise<PeopleResult> {
    const me = await signedIn();
    if (!me) return { ok: false, reason: 'signed_out' };
    const result = answerOf((await run(me)).error);
    if (result.ok) peopleChanged();
    return result;
  }

  /** Somebody this person does not want to see: no picture of them stays in memory. */
  const away: typeof write = async (run) => {
    const result = await write(run);
    if (result.ok) clearPictures();
    return result;
  };

  const pageOf = (id: string | null) =>
    read(async ({ db, userId }) => {
      const { data, error } = await db.rpc('person_page', { p_person_id: id ?? userId });
      if (error) throw error;
      const json = data as PersonPageJson;
      return personPageOf(json, await linksFor(db, json.state === 'open' ? json.photos : []));
    });

  return {
    person: (id) => pageOf(id),
    own: () => pageOf(null),
    myPage: () =>
      read(async ({ db }) => {
        const { data, error } = await db.rpc('my_page');
        if (error) throw error;
        const json = data as MyPageJson;
        return myPageOf(json, await linksFor(db, json.photos));
      }),

    setAudience: (audience) =>
      write(({ db }) => db.rpc('set_page_visibility', { p_visibility: audience })),
    addPhoto: async ({ bytes }) => {
      if (!bytes) return { ok: false, reason: 'no_file' };
      return write(async ({ db, userId }) => {
        const path = `${userId}/${newFileId()}.jpg`;
        const sent = await db.storage
          .from(BUCKET)
          .upload(path, bytes.slice().buffer, { contentType: 'image/jpeg' });
        if (sent.error) throw sent.error;
        return db.rpc('add_page_photo', { p_path: path });
      });
    },
    removePhoto: (id) => write(({ db }) => db.rpc('remove_page_photo', { p_photo_id: id })),
    restorePhoto: async (id) => {
      const path = paths.get(id);
      if (!path) return { ok: false, reason: 'changed' };
      return write(({ db }) => db.rpc('add_page_photo', { p_path: path }));
    },
    orderPhotos: (ids) => write(({ db }) => db.rpc('order_page_photos', { p_photo_ids: ids })),
    setPrompt: (key, answer) =>
      write(({ db }) => db.rpc('set_page_prompt', { p_prompt: key, p_answer: answer })),
    removePrompt: (key) => write(({ db }) => db.rpc('remove_page_prompt', { p_prompt: key })),

    access: () =>
      read(async ({ db }) => {
        const { data, error } = await db.rpc('meeting_access');
        if (error) throw error;
        return accessOf(data as AccessJson);
      }),
    acceptTerms: (version) =>
      write(({ db }) => db.rpc('accept_meeting_terms', { p_version: version, p_adult: true })),
    async photoAsked() {
      await write(({ db }) => db.rpc('mark_photo_asked'));
    },

    block: (id) => away(({ db }) => db.rpc('block_person', { p_person_id: id })),
    unblock: (id) => write(({ db }) => db.rpc('unblock_person', { p_person_id: id })),
    hide: (id) => away(({ db }) => db.rpc('hide_person', { p_person_id: id })),
    blocked: () =>
      read(async ({ db }) => {
        const { data, error } = await db.rpc('my_blocked_people');
        if (error) throw error;
        return (data as { blocked: BlockedPerson[] }).blocked.map(({ id, name, initials }) => ({
          id,
          name,
          initials,
        }));
      }),
    reportPerson: (id, reason, note) =>
      write(({ db }) =>
        db.rpc('report_person', { p_person_id: id, p_reason: reason, p_note: note }),
      ),
    reportPhoto: (id, reason, note) =>
      write(({ db }) =>
        db.rpc('report_page_photo', { p_photo_id: id, p_reason: reason, p_note: note }),
      ),
  };
}
