// payment-proof: the only way a picture gets into the bucket payment-proofs (docs/contracts/paid-events.md).
// The phone sends the file, this takes the hidden details out of it and stores what is left. No client can
// write to the bucket, so no picture is ever in it with where it was taken, whatever the app does.
//
// The database says whether the person has a place to pay for (start_payment_proof, asked as that person)
// and gives the path. Only then is the file read. Nothing here writes a path, a token or a file to the log,
// and nothing here looks at what the picture says: the host does.
//
// Answer: 200 { id, state }, 400 with the database's refusal, 401 not signed in, 405 for anything but POST,
//         413 too big, 415 not a JPEG, 500 try again.

import { cleanJpeg } from '../chat-photo/jpeg.ts';

export type Refusal = { code?: string; message: string; details?: string | null };
type Result = { data: unknown; error: Refusal | null };

/** What the function needs from Supabase. index.ts wires the real client; tests use a fake. */
export interface Backend {
  /** start_payment_proof with the person's own token. */
  start(eventId: string, authorization: string, apikey: string | null): Promise<Result>;
  put(path: string, bytes: Uint8Array): Promise<{ error: { message: string } | null }>;
  finish(id: string, path: string): Promise<Result>;
}

export type Logger = { error(message: string): void };
export type HandlerDeps = { backend: Backend; logger?: Logger };

export const MAX_BYTES = 5 * 1024 * 1024;
/** A picture of more pixels takes a phone's memory to show. */
export const MAX_SIDE = 4096;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refuse = (status: number, error: string, rest: Partial<Refusal> = {}) =>
  answer(status, { error, code: rest.code ?? null, details: rest.details ?? null });

export async function handlePaymentProof(
  request: Request,
  { backend, logger = console }: HandlerDeps,
): Promise<Response> {
  if (request.method !== 'POST') return refuse(405, 'send the picture with POST');
  const authorization = request.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) return refuse(401, 'sign in first');
  const eventId = new URL(request.url).searchParams.get('event') ?? '';
  if (!UUID.test(eventId)) return refuse(400, 'say which event');
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'image/jpeg') return refuse(415, 'only a JPEG');
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return refuse(413, 'at most 5 MB');

  const refused = (step: string, { code, message, details }: Refusal) => {
    // PGRST3xx: the token is not good, or ran out.
    if (code === '42501' || code?.startsWith('PGRST3')) return refuse(401, 'sign in first');
    if (code && /^(CF|22|P0|55)/.test(code)) return refuse(400, message, { code, details });
    logger.error(`payment-proof: ${step} failed: ${code ?? '?'}`);
    return refuse(500, 'try again');
  };

  try {
    const started = await backend.start(eventId, authorization, request.headers.get('apikey'));
    if (started.error) return refused('start', started.error);
    const { id, path } = started.data as { id: string; path: string };

    const file = new Uint8Array(await request.arrayBuffer());
    if (file.length > MAX_BYTES) return refuse(413, 'at most 5 MB');
    const picture = cleanJpeg(file);
    if (!picture) return refuse(415, 'only a JPEG');
    if (Math.max(picture.width, picture.height) > MAX_SIDE) return refuse(413, `at most ${MAX_SIDE} pixels on a side`);

    const put = await backend.put(path, picture.bytes);
    if (put.error) {
      logger.error('payment-proof: the file was not stored');
      return refuse(500, 'try again');
    }
    const done = await backend.finish(id, path);
    if (done.error?.code === '42501') {
      // The server's own key, not the person's.
      logger.error('payment-proof: finish failed: 42501');
      return refuse(500, 'try again');
    }
    if (done.error) return refused('finish', done.error);
    return answer(200, { id, state: 'sent' });
  } catch (error) {
    logger.error(`payment-proof: ${error instanceof Error ? error.name : 'failed'}`);
    return refuse(500, 'try again');
  }
}
