// chat-photo: the only way a photo gets into the bucket chat-photos (docs/contracts/chat.md). The
// phone sends the file, this takes the hidden details out of it and stores what is left. No client can
// write to the bucket, so no photo is ever in it with where it was taken, whatever the app does.
//
// The database says whether the person may send one (start_chat_photo, asked as that person: signed
// in, not banned, not suspended, terms accepted, under the day's limit) and gives the path. Only then
// is the file read. Nothing here writes a path, a token or a file to the log.
//
// Answer: 200 { id, width, height }, 400 with the database's refusal, 401 not signed in, 405 for
//         anything but POST, 413 too big, 415 not a JPEG, 500 try again.

import { cleanJpeg } from './jpeg.ts';

export type Refusal = { code?: string; message: string; details?: string | null; hint?: string | null };

/** What the function needs from Supabase. index.ts wires the real client; tests use a fake. */
export interface Backend {
  /** start_chat_photo with the person's own token. */
  start(authorization: string, apikey: string | null): Promise<{ data: unknown; error: Refusal | null }>;
  put(path: string, bytes: Uint8Array): Promise<{ error: { message: string } | null }>;
  finish(id: string, width: number, height: number): Promise<{ data: unknown; error: Refusal | null }>;
}

export type Logger = { error(message: string): void };
export type HandlerDeps = { backend: Backend; logger?: Logger };

export const MAX_BYTES = 5 * 1024 * 1024;
/** The app makes it 2,048 at most. A picture of more pixels takes a phone's memory to show. */
export const MAX_SIDE = 4096;

const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refuse = (status: number, error: string, rest: Partial<Refusal> = {}) =>
  answer(status, { error, code: rest.code ?? null, details: rest.details ?? null, hint: rest.hint ?? null });

export async function handleChatPhoto(
  request: Request,
  { backend, logger = console }: HandlerDeps,
): Promise<Response> {
  if (request.method !== 'POST') return refuse(405, 'send the photo with POST');
  const authorization = request.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) return refuse(401, 'sign in first');
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'image/jpeg') return refuse(415, 'only a JPEG');
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return refuse(413, 'at most 5 MB');

  try {
    const started = await backend.start(authorization, request.headers.get('apikey'));
    if (started.error) {
      const { code, message, details, hint } = started.error;
      // PGRST3xx: the token is not good, or ran out.
      if (code === '42501' || code?.startsWith('PGRST3')) return refuse(401, 'sign in first');
      if (code && /^(CF|22|P0|55)/.test(code)) return refuse(400, message, { code, details, hint });
      logger.error(`chat-photo: start failed: ${code ?? '?'}`);
      return refuse(500, 'try again');
    }
    const { id, path } = started.data as { id: string; path: string };

    const file = new Uint8Array(await request.arrayBuffer());
    if (file.length > MAX_BYTES) return refuse(413, 'at most 5 MB');
    const photo = cleanJpeg(file);
    if (!photo) return refuse(415, 'only a JPEG');
    if (Math.max(photo.width, photo.height) > MAX_SIDE) return refuse(413, `at most ${MAX_SIDE} pixels on a side`);

    const put = await backend.put(path, photo.bytes);
    if (put.error) {
      logger.error('chat-photo: the file was not stored');
      return refuse(500, 'try again');
    }
    const done = await backend.finish(id, photo.width, photo.height);
    if (done.error || done.data !== true) {
      logger.error(`chat-photo: finish failed: ${done.error?.code ?? 'no such photo'}`);
      return refuse(500, 'try again');
    }
    return answer(200, { id, width: photo.width, height: photo.height });
  } catch (error) {
    logger.error(`chat-photo: ${error instanceof Error ? error.name : 'failed'}`);
    return refuse(500, 'try again');
  }
}
