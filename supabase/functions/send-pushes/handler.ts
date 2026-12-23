// send-pushes: sends what waits in the outbox through Expo's push service, then reads the receipts
// that are due. The database calls it (private.wake_push_sender in
// supabase/migrations/20261228100000_push_outbox.sql) with the service role key in `apikey` and an
// empty body. The function has no key of its own: it works with the caller's, and the database lets
// only the service role claim pushes, so any other key gets nothing.
//
// The SQL decides everything about a push: who gets it, what it says, whether it is still wanted,
// how often it is tried. This function only carries it. A run holds the rows it claimed, so two runs
// at once never send the same one. Nothing here writes a token or the words of a push to the log.
//
// Answer: 200 { sent, failed, retry, receipts } with how many of each, 401 without the right key,
//         405 for anything but POST, 500 when the database failed.

export type Env = (name: string) => string | undefined;
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type Logger = {
  info(message: string): void;
  error(message: string): void;
};

export type RpcName = 'claim_pushes' | 'report_pushes' | 'pushes_to_check' | 'check_pushes';
export type RpcError = { code?: string; message: string; status?: number };
export type RpcResult = { data: unknown; error: RpcError | null };

/** What the function needs from Supabase. index.ts wires the real client; tests use a fake. */
export interface Backend {
  rpc(name: RpcName, args: Record<string, unknown>): Promise<RpcResult>;
}

export type HandlerDeps = {
  env: Env;
  /** The database, reached with this key. */
  backendWith: (key: string) => Backend;
  fetchFn?: FetchLike;
  logger?: Logger;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

/** A row as claim_pushes gives it. */
export type Push = {
  id: number;
  to: string;
  title: string;
  body: string;
  data: { id: string | null; kind: string; target: unknown };
  channel: string;
  urgent: boolean;
  badge: number;
  ttl: number;
  collapse: string;
};

type Claim = { run: string; more: boolean; pushes: Push[] };
type Outcome = 'sent' | 'retry' | 'gone' | 'failed';
export type Result = { id: number; result: Outcome; ticket?: string; error?: string };
type ExpoStatus = {
  status?: string;
  id?: string;
  message?: string;
  details?: { error?: string } | null;
};

/** EXPO_PUSH_URL can point at a stand-in on a computer. */
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push';
/** No new claim after this long. The database gives a run up for lost after 5 minutes. */
const BUDGET_MS = 45_000;
const REQUEST_MS = 20_000;
const RECEIPTS_AT_ONCE = 300;

const EXPO_TOKEN = /^Expo(nent)?PushToken\[[^\]\s]+\]$/;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** The database refused the key itself. */
class NotAllowed extends Error {}

/** The push as Expo takes it. A repeat has the same collapse id and tag, so the phone shows one. */
export function expoMessage(push: Push): Record<string, unknown> {
  return {
    to: push.to,
    title: push.title,
    body: push.body,
    data: push.data,
    sound: 'default',
    badge: push.badge,
    ttl: push.ttl,
    priority: push.urgent ? 'high' : 'default',
    channelId: push.channel,
    collapseId: push.collapse,
    tag: push.collapse,
  };
}

/** What Expo says about one push, in a ticket or in a receipt. */
function outcomeOf(status: ExpoStatus): { result: 'retry' | 'gone' | 'failed'; error: string } {
  const error = status.details?.error ?? 'unknown';
  if (error === 'DeviceNotRegistered') return { result: 'gone', error };
  if (error === 'MessageRateExceeded') return { result: 'retry', error };
  return { result: 'failed', error };
}

export async function handleSendPushes(request: Request, deps: HandlerDeps): Promise<Response> {
  const logger = deps.logger ?? console;
  const { env } = deps;
  const fetchFn: FetchLike = deps.fetchFn ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));

  if (request.method !== 'POST') return json(405, { error: 'Use POST' });
  const key = request.headers.get('apikey') ?? '';
  if (key === '') return json(401, { error: 'Not allowed' });
  const backend = deps.backendWith(key);

  const base = env('EXPO_PUSH_URL') || EXPO_PUSH_URL;
  const accessToken = env('EXPO_ACCESS_TOKEN') ?? '';
  const post = (path: string, body: unknown): Promise<Response> =>
    fetchFn(`${base}/${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_MS),
    });

  /** A database call. `tries` above 1 only for what may be repeated without harm. */
  async function rpc(name: RpcName, args: Record<string, unknown>, tries = 1): Promise<unknown> {
    for (let i = 1; ; i += 1) {
      let failure: string;
      try {
        const { data, error } = await backend.rpc(name, args);
        if (!error) return data;
        if (error.status === 401 || error.status === 403) throw new NotAllowed();
        failure = `${error.code ?? '?'} ${error.message}`;
      } catch (error) {
        if (error instanceof NotAllowed) throw error;
        failure = error instanceof Error ? error.message : 'unknown';
      }
      if (i >= tries) throw new Error(`${name}: ${failure}`);
      await wait(i * 500);
    }
  }

  /** Sends some, and says what became of each. It never throws. */
  async function send(pushes: Push[]): Promise<Result[]> {
    const all = (result: Outcome, error: string): Result[] =>
      pushes.map(({ id }) => ({ id, result, error }));
    let response: Response;
    let body: { data?: ExpoStatus[]; errors?: { code?: string }[] } | null = null;
    try {
      response = await post('send', pushes.map(expoMessage));
      body = await response.json().catch(() => null);
    } catch {
      return all('retry', 'no answer from Expo');
    }

    if (!response.ok) {
      const error = body?.errors?.[0]?.code ?? `HTTP ${response.status}`;
      // Our own access, the limit on requests, or Expo itself: nothing is wrong with the pushes.
      if (response.status >= 500 || [401, 403, 408, 429].includes(response.status)) {
        logger.error(`send-pushes: Expo refused the request: ${error}`);
        return all('retry', error);
      }
      // One bad push makes Expo refuse them all: halving finds it, and the others still go.
      if (pushes.length === 1) return all('failed', error);
      const half = Math.ceil(pushes.length / 2);
      return [...(await send(pushes.slice(0, half))), ...(await send(pushes.slice(half)))];
    }

    const tickets = body?.data;
    if (!Array.isArray(tickets)) return all('retry', 'an answer without tickets');
    return pushes.map(({ id }, i): Result => {
      const ticket = tickets[i];
      if (ticket?.status === 'ok' && ticket.id) return { id, result: 'sent', ticket: ticket.id };
      return ticket ? { id, ...outcomeOf(ticket) } : { id, result: 'retry', error: 'no ticket' };
    });
  }

  const started = now();
  const count = { sent: 0, failed: 0, retry: 0, receipts: 0 };
  try {
    while (now() - started < BUDGET_MS) {
      const claim = (await rpc('claim_pushes', { p_limit: 100 })) as Claim;
      if (claim.pushes.length > 0) {
        const good = claim.pushes.filter((push) => EXPO_TOKEN.test(push.to));
        const bad = claim.pushes.filter((push) => !EXPO_TOKEN.test(push.to));
        const results = [
          ...(good.length > 0 ? await send(good) : []),
          ...bad.map(({ id }): Result => ({ id, result: 'gone', error: 'not an Expo token' })),
        ];
        // A report that is lost would send them again, so it is worth several tries. Repeating it
        // is safe: a push is settled once.
        await rpc('report_pushes', { p_run: claim.run, p_results: results }, 4);
        for (const { result } of results) count[result === 'gone' ? 'failed' : result] += 1;
      }
      if (!claim.more) break;
    }

    const tickets = (await rpc('pushes_to_check', { p_limit: RECEIPTS_AT_ONCE })) as string[];
    if (tickets.length > 0) {
      const receipts = await readReceipts(tickets);
      if (receipts.length > 0) await rpc('check_pushes', { p_receipts: receipts }, 4);
      count.receipts = receipts.length;
    }
  } catch (error) {
    if (error instanceof NotAllowed) return json(401, { error: 'Not allowed' });
    logger.error(`send-pushes: ${error instanceof Error ? error.message : 'failed'}`);
    return json(500, { error: 'The database did not answer' });
  }

  if (count.sent + count.failed + count.retry + count.receipts > 0) {
    logger.info(
      `send-pushes: ${count.sent} sent, ${count.failed} failed, ${count.retry} to try again, ${count.receipts} receipts`,
    );
  }
  return json(200, count);

  /** The receipts there are. One Expo has not written yet is asked for again in 15 minutes. */
  async function readReceipts(tickets: string[]) {
    try {
      const response = await post('getReceipts', { ids: tickets });
      const body = response.ok ? await response.json() : null;
      return Object.entries((body?.data ?? {}) as Record<string, ExpoStatus>).map(
        ([ticket, status]) => {
          if (status.status === 'ok') return { ticket, result: 'accepted' };
          const outcome = outcomeOf(status);
          // Keys that are wrong or missing stop every push, and only the log says so.
          if (outcome.result === 'failed') logger.error(`send-pushes: a receipt says ${outcome.error}`);
          return { ticket, ...outcome };
        },
      );
    } catch {
      logger.error('send-pushes: no receipts from Expo');
      return [];
    }
  }
}
