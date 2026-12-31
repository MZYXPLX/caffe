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
  type PhotoPile,
} from '../types/people';

type PhotoJson = { id: string; path: string; pile: PhotoPile };
type OpenJson = {
  state: 'open';
  you: boolean;
  name: string;
  initials: string;
  scanned: boolean;
  area: string | null;
  city: string | null;
  /** In verification-pictures. */
  picture: string | null;
  photos: PhotoJson[];
  prompts: { key: string; prompt: string; answer: string }[];
  communities: { id: string; name: string; kind: string; events: number }[];
  shared: { id: string; name: string }[];
  since: string;
  coffee: { visits: number; cafes: number; new_this_month: number };
  activities: { events: number; events_hosted: number; hangouts: number; hangouts_hosted: number };
};
export type PersonPageJson =
  | OpenJson
  | { state: 'private'; name: string; initials: string }
  | { state: 'left' }
  | { state: 'unavailable' };

export type MyPageJson = {
  visibility: 'everyone' | 'hangouts' | 'private';
  picture: string | null;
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
  photos.map(({ id, path, pile }) => ({ id, uri: uriOf(path), pile }));
const pictureOf = (path: string | null, uriOf: UriOf) => (path ? { uri: uriOf(path) } : null);

export function personPageOf(json: PersonPageJson, uriOf: UriOf): PersonPage {
  if (json.state !== 'open') return json;
  const { coffee, activities } = json;
  return {
    state: 'open',
    you: json.you,
    name: json.name,
    initials: json.initials,
    scanned: json.scanned,
    picture: pictureOf(json.picture, uriOf),
    area: json.area,
    city: json.city,
    photos: photosOf(json.photos, uriOf),
    prompts: json.prompts,
    communities: json.communities,
    shared: json.shared,
    since: json.since,
    coffee: {
      visits: coffee.visits,
      cafes: coffee.cafes,
      newThisMonth: coffee.new_this_month,
    },
    activities: {
      events: activities.events,
      eventsHosted: activities.events_hosted,
      hangouts: activities.hangouts,
      hangoutsHosted: activities.hangouts_hosted,
    },
  };
}

export const myPageOf = (json: MyPageJson, uriOf: UriOf): MyPage => ({
  // "Nobody" is not on the boards; the nearest one that is.
  audience: json.visibility === 'everyone' ? 'everyone' : 'hangouts',
  picture: pictureOf(json.picture, uriOf),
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
const PICTURES = 'verification-pictures';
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

  async function ask(db: TypedSupabaseClient, bucket: string, files: string[]): Promise<void> {
    const missing = files.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length === 0) return;
    const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
    const { data } = await db.storage.from(bucket).createSignedUrls(missing, LINK_SECONDS);
    // One that got no link keeps its place, marked.
    data?.forEach(({ path, signedUrl }) => {
      if (path && signedUrl) links.set(path, { uri: signedUrl, until });
    });
  }

  /** The photos and the profile picture are in a bucket each. */
  async function linksFor(
    db: TypedSupabaseClient,
    { photos, picture }: { photos: PhotoJson[]; picture: string | null },
  ): Promise<UriOf> {
    photos.forEach(({ id, path }) => paths.set(id, path));
    await Promise.all([
      ask(
        db,
        BUCKET,
        photos.map((p) => p.path),
      ),
      ask(db, PICTURES, picture ? [picture] : []),
    ]);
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
      return personPageOf(json, json.state === 'open' ? await linksFor(db, json) : () => null);
    });

  return {
    person: (id) => pageOf(id),
    own: () => pageOf(null),
    myPage: () =>
      read(async ({ db }) => {
        const { data, error } = await db.rpc('my_page');
        if (error) throw error;
        const json = data as MyPageJson;
        return myPageOf(json, await linksFor(db, json));
      }),

    setAudience: (audience) =>
      write(({ db }) => db.rpc('set_page_visibility', { p_visibility: audience })),
    addPhoto: async ({ bytes }, pile) => {
      if (!bytes) return { ok: false, reason: 'no_file' };
      return write(async ({ db, userId }) => {
        const path = `${userId}/${newFileId()}.jpg`;
        const sent = await db.storage
          .from(BUCKET)
          .upload(path, bytes.slice().buffer, { contentType: 'image/jpeg' });
        if (sent.error) throw sent.error;
        return db.rpc('add_page_photo', { p_path: path, p_pile: pile });
      });
    },
    removePhoto: (id) => write(({ db }) => db.rpc('remove_page_photo', { p_photo_id: id })),
    // Without a pile it goes back to the one it was in.
    restorePhoto: async (id) => {
      const path = paths.get(id);
      if (!path) return { ok: false, reason: 'changed' };
      return write(({ db }) => db.rpc('add_page_photo', { p_path: path }));
    },
    arrangePhotos: ({ coffee, activities }) =>
      write(({ db }) =>
        db.rpc('arrange_page_photos', { p_coffee: coffee, p_activities: activities }),
      ),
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
