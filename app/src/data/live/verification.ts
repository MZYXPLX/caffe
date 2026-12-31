// Verifying a person, from the server (docs/contracts/verification.md). The files go straight to
// private storage; nobody but a reviewer can read the video back.
import { getSupabase, readSupabaseConfig, type TypedSupabaseClient } from '../../lib/supabase';
import { uploadRecording } from '../../lib/verify/recordings';
import type {
  Answer,
  MyVerification,
  Turn,
  VerificationSource,
  VerificationState,
  VerificationTry,
} from '../types/verification';

export type MyVerificationJson = {
  verified: boolean;
  woman: boolean;
  state: VerificationState;
  says_woman: boolean | null;
  sent_at: string | null;
  declined: { reason: string; text: string; note: string; at: string } | null;
  picture: string | null;
  new_picture: string | null;
  can_start: boolean;
  blocked_by: MyVerification['blockedBy'];
  again_at: string | null;
  answer_hours: { from: string; to: string };
};
export type VerificationTryJson = {
  id: string;
  turns: Turn[];
  expires_at: string;
  video: {
    bucket: string;
    path: string;
    max_bytes: number;
    min_seconds: number;
    max_seconds: number;
  };
  picture: { bucket: string; path: string; small?: string };
};

export const myVerificationOf = (
  json: MyVerificationJson,
  picture: string | null,
): MyVerification => ({
  verified: json.verified,
  state: json.state,
  saysWoman: json.says_woman,
  declined: json.declined && { text: json.declined.text, note: json.declined.note },
  picture,
  canStart: json.can_start,
  blockedBy: json.blocked_by,
  againAt: json.again_at,
  hours: json.answer_hours,
});

export const verificationTryOf = ({
  id,
  turns,
  video,
  picture,
}: VerificationTryJson): VerificationTry => ({
  id,
  turns,
  video: {
    bucket: video.bucket,
    path: video.path,
    maxBytes: video.max_bytes,
    minSeconds: video.min_seconds,
    maxSeconds: video.max_seconds,
  },
  picture: { bucket: picture.bucket, path: picture.path, small: picture.small },
});

type DbError = { code?: string; details?: string | null };
/** The server's own refusals. Anything else did not get there, and is thrown. */
const OURS = /^(CF16[0-4]|CF071|22023|P0002|42501)$/;
export function verificationRefusal(error: DbError): { ok: false; reason: string } {
  if (!OURS.test(error.code ?? '')) throw error;
  if (error.code === '42501') return { ok: false, reason: 'signed_out' };
  return { ok: false, reason: error.details || 'expired' };
}

/**
 * What storage said to one file. A path takes one file, once: "already there" means an earlier upload
 * arrived and only its answer was lost. A 403 means the try takes no more files; the server says why
 * when the request is sent. Storage puts the real code in the body and often answers 400 itself.
 */
export function storageAnswer(status: number, body: string): Answer {
  if (status >= 200 && status < 300) return { ok: true, value: null };
  if (status === 409 || /"?409"?|Duplicate|already exists/.test(body)) {
    return { ok: true, value: null };
  }
  if (status === 403 || /"statusCode":\s*"?403|row-level security/.test(body)) {
    return { ok: false, reason: 'closed' };
  }
  throw new Error(`Storage answered ${status}`);
}

const PICTURES = 'verification-pictures';
const LINK_SECONDS = 60;

export function liveVerification({
  client,
  signedInUser,
  changed,
  verificationChanged,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Everything about the person reads again: events and hangouts open once they are verified. */
  changed: () => void;
  /** Only what shows the state reads again. */
  verificationChanged: () => void;
}): VerificationSource {
  /** Who was verified at the last read, to notice when the answer comes in. */
  let last: { userId: string; verified: boolean } | null = null;
  let link: { path: string; uri: string; until: number } | null = null;

  async function me(): Promise<{ db: TypedSupabaseClient; userId: string } | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  async function pictureLink(db: TypedSupabaseClient, path: string | null): Promise<string | null> {
    if (!path) return null;
    if (link?.path === path && link.until > Date.now()) return link.uri;
    const { data } = await db.storage.from(PICTURES).createSignedUrl(path, LINK_SECONDS);
    if (!data) return null;
    link = { path, uri: data.signedUrl, until: Date.now() + (LINK_SECONDS - 10) * 1000 };
    return data.signedUrl;
  }

  async function understood(db: TypedSupabaseClient, userId: string, json: MyVerificationJson) {
    const mine = myVerificationOf(json, await pictureLink(db, json.picture));
    const flipped = last?.userId === userId && last.verified !== mine.verified;
    last = { userId, verified: mine.verified };
    // After this read has been handed over: the same screen reads again too.
    if (flipped) setTimeout(changed, 0);
    return mine;
  }

  const SIGNED_OUT: Answer<never> = { ok: false, reason: 'signed_out' };

  return {
    async mine() {
      const who = await me();
      if (!who) return null;
      const { data, error } = await who.db.rpc('my_verification');
      if (error) throw error;
      return understood(who.db, who.userId, data as MyVerificationJson);
    },

    async start() {
      const who = await me();
      if (!who) return SIGNED_OUT;
      const { data, error } = await who.db.rpc('start_verification');
      if (error) return verificationRefusal(error);
      return { ok: true, value: verificationTryOf(data as VerificationTryJson) };
    },

    async sendPicture({ picture }, { bytes, small }) {
      const who = await me();
      if (!who) return SIGNED_OUT;
      if (!bytes) return { ok: false, reason: 'no_picture' };
      const put = (path: string, file: Uint8Array) =>
        who.db.storage
          .from(picture.bucket)
          .upload(path, file.slice().buffer, { contentType: 'image/jpeg' });
      const [{ error }] = await Promise.all([
        put(picture.path, bytes),
        // Without it every list shows the picture itself, so nobody has to try again for it.
        small && picture.small ? put(picture.small, small).catch(() => null) : null,
      ]);
      if (!error) return { ok: true, value: null };
      const { status = 0, statusCode = '' } = error as { status?: number; statusCode?: string };
      return storageAnswer(Number(statusCode) || status, error.message);
    },

    async sendVideo({ video }, recording, onProgress) {
      const who = await me();
      if (!who) return SIGNED_OUT;
      const { data } = await who.db.auth.getSession();
      if (!data.session) return SIGNED_OUT;
      const { url, anonKey } = readSupabaseConfig();
      const { status, body } = await uploadRecording(
        recording,
        `${url}/storage/v1/object/${video.bucket}/${video.path}`,
        {
          apikey: anonKey,
          authorization: `Bearer ${data.session.access_token}`,
          'x-upsert': 'false',
        },
        onProgress,
      );
      return storageAnswer(status, body);
    },

    async send({ id }, woman, seconds) {
      const who = await me();
      if (!who) return SIGNED_OUT;
      const { data, error } = await who.db.rpc('send_verification', {
        p_try_id: id,
        p_woman: woman,
        p_seconds: seconds,
      });
      if (error) return verificationRefusal(error);
      const value = await understood(who.db, who.userId, data as MyVerificationJson);
      verificationChanged();
      return { ok: true, value };
    },

    async count(step) {
      const who = await me();
      if (who) await who.db.rpc('count_verification_step', { p_step: step });
    },
    refresh: verificationChanged,
    camera: async () => 'phone',
  };
}

/** The test database only: puts the signed-in person in a state. Anywhere else the server refuses. */
export async function setLiveVerificationForTest(state: VerificationState): Promise<boolean> {
  const { error } = await getSupabase().rpc('test_set_my_verification', {
    p_state: state,
    p_woman: true,
  });
  return !error;
}
