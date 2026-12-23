import { assert, assertEquals } from 'jsr:@std/assert@1';

import { type Backend, type FetchLike, handleSendPushes, type Push, type Result } from './handler.ts';

// Invented test values only.
const KEY = 'service-role-key-test';

const push = (id: number, more: Partial<Push> = {}): Push => ({
  id,
  to: `ExponentPushToken[phone-${id}]`,
  title: `Title ${id}`,
  body: 'Open the app.',
  data: { id: String(id), kind: 'event', target: { screen: 'event', eventId: 'e1' } },
  channel: 'events',
  urgent: true,
  badge: 1,
  ttl: 600,
  collapse: `n${id}`,
  ...more,
});

/** Stands in for the outbox: a push is claimed by one run and settled once. pgTAP tests the real one. */
function outbox(waiting: Push[], tickets: string[] = []) {
  const held = new Map<number, string>();
  const settled: Result[] = [];
  const checked: unknown[] = [];
  let runs = 0;
  let failReports = 0;
  const backend: Backend = {
    // deno-lint-ignore require-await
    async rpc(name, args) {
      if (name === 'claim_pushes') {
        const run = `run-${(runs += 1)}`;
        const limit = args.p_limit as number;
        const pushes = waiting.splice(0, limit);
        pushes.forEach(({ id }) => held.set(id, run));
        return { data: { run, more: pushes.length === limit, pushes }, error: null };
      }
      if (name === 'report_pushes') {
        if (failReports > 0) {
          failReports -= 1;
          return { data: null, error: { message: 'connection lost' } };
        }
        const mine = (args.p_results as Result[]).filter(({ id }) => held.get(id) === args.p_run);
        mine.forEach((result) => (settled.push(result), held.delete(result.id)));
        return { data: mine.length, error: null };
      }
      if (name === 'pushes_to_check') return { data: tickets.splice(0), error: null };
      checked.push(...(args.p_receipts as unknown[]));
      return { data: 1, error: null };
    },
  };
  return { backend, settled, checked, loseReports: (n: number) => (failReports = n) };
}

type Sent = Record<string, unknown> & { to: string };

/** Stands in for Expo's push service, with its answers and its refusals. */
function expo(phones: Record<string, string> = {}, receipts: Record<string, unknown> = {}) {
  const requests: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const shown: Sent[] = [];
  const statuses: number[] = [];
  const fetchFn: FetchLike = (url, init) => {
    const body = JSON.parse(String(init.body));
    requests.push({ url, headers: init.headers as Record<string, string>, body });
    const status = statuses.shift();
    if (status === 0) return Promise.reject(new Error('timed out'));
    if (status) return Promise.resolve(new Response('no', { status }));
    if (url.endsWith('/getReceipts')) return Promise.resolve(Response.json({ data: receipts }));
    const messages = body as Sent[];
    if (messages.length > 100 || messages.some(({ to }) => phones[to] === 'refused')) {
      return Promise.resolve(Response.json({ errors: [{ code: 'VALIDATION_ERROR' }] }, { status: 400 }));
    }
    const data = messages.map((message) => {
      const error = phones[message.to];
      if (error) return { status: 'error', message: 'no', details: { error } };
      shown.push(message);
      return { status: 'ok', id: `ticket-${message.to}` };
    });
    return Promise.resolve(Response.json({ data }));
  };
  return { fetchFn, requests, shown, statuses };
}

async function run(
  box: ReturnType<typeof outbox>,
  service: ReturnType<typeof expo>,
  options: { key?: string | null; env?: Record<string, string>; method?: string; now?: () => number } = {},
) {
  const lines: string[] = [];
  const key = options.key === undefined ? KEY : options.key;
  // As PostgREST answers a key whose role may not call the function.
  const refused: Backend = {
    rpc: () => Promise.resolve({ data: null, error: { code: '42501', message: 'permission denied', status: 401 } }),
  };
  const response = await handleSendPushes(
    new Request('https://example.test/send-pushes', {
      method: options.method ?? 'POST',
      headers: key === null ? {} : { apikey: key },
    }),
    {
      env: (name) => options.env?.[name],
      backendWith: (given) => (given === KEY ? box.backend : refused),
      fetchFn: service.fetchFn,
      logger: { info: (line) => lines.push(line), error: (line) => lines.push(line) },
      wait: () => Promise.resolve(),
      now: options.now,
    },
  );
  return { status: response.status, body: await response.json(), log: lines.join('\n') };
}

const resultOf = (box: ReturnType<typeof outbox>, id: number) =>
  box.settled.filter((one) => one.id === id).map(({ result, error }) => (error ? `${result} ${error}` : result));

Deno.test('only the database can start it', async () => {
  const box = outbox([push(1)]);
  const service = expo();
  assertEquals((await run(box, service, { key: null })).status, 401);
  assertEquals((await run(box, service, { key: 'the-key-in-the-app' })).status, 401);
  assertEquals((await run(box, service, { method: 'GET' })).status, 405);
  assertEquals(service.requests.length, 0);
  assertEquals((await run(box, service)).body.sent, 1);
});

Deno.test('a push goes to Expo once, with everything the phone needs', async () => {
  const box = outbox([push(1), push(2, { urgent: false, to: 'ExpoPushToken[other]' })]);
  const service = expo();
  const answer = await run(box, service);
  assertEquals(answer.body, { sent: 2, failed: 0, retry: 0, receipts: 0 });
  assertEquals(service.requests.length, 1);
  assertEquals(service.requests[0].url, 'https://exp.host/--/api/v2/push/send');
  assertEquals(service.shown[0], {
    to: 'ExponentPushToken[phone-1]',
    title: 'Title 1',
    body: 'Open the app.',
    data: { id: '1', kind: 'event', target: { screen: 'event', eventId: 'e1' } },
    sound: 'default',
    badge: 1,
    ttl: 600,
    priority: 'high',
    channelId: 'events',
    collapseId: 'n1',
    tag: 'n1',
  });
  assertEquals(service.shown[1].priority, 'default');
  assertEquals(box.settled[0], { id: 1, result: 'sent', ticket: 'ticket-ExponentPushToken[phone-1]' });
  assert(!answer.log.includes('PushToken') && !answer.log.includes('Title'));
});

Deno.test('more than a hundred go in several requests', async () => {
  const box = outbox(Array.from({ length: 230 }, (_, i) => push(i + 1)));
  const service = expo();
  assertEquals((await run(box, service)).body.sent, 230);
  assertEquals(service.requests.map(({ body }) => (body as unknown[]).length), [100, 100, 30]);
});

Deno.test('two runs at once send nothing twice', async () => {
  const box = outbox(Array.from({ length: 150 }, (_, i) => push(i + 1)));
  const service = expo();
  await Promise.all([run(box, service), run(box, service), run(box, service)]);
  assertEquals(service.shown.length, 150);
  assertEquals(new Set(service.shown.map(({ to }) => to)).size, 150);
  assertEquals(box.settled.length, 150);
});

Deno.test('what each phone answered is reported', async () => {
  const box = outbox([push(1), push(2), push(3), push(4), push(5, { to: 'not a token' })]);
  const service = expo({
    'ExponentPushToken[phone-1]': 'DeviceNotRegistered',
    'ExponentPushToken[phone-2]': 'MessageRateExceeded',
    'ExponentPushToken[phone-3]': 'MessageTooBig',
  });
  const answer = await run(box, service);
  assertEquals(answer.body, { sent: 1, failed: 3, retry: 1, receipts: 0 });
  assertEquals(resultOf(box, 1), ['gone DeviceNotRegistered']);
  assertEquals(resultOf(box, 2), ['retry MessageRateExceeded']);
  assertEquals(resultOf(box, 3), ['failed MessageTooBig']);
  assertEquals(resultOf(box, 4), ['sent']);
  assertEquals(resultOf(box, 5), ['gone not an Expo token']);
});

Deno.test('one push Expo cannot take does not stop the others', async () => {
  const box = outbox([push(1), push(2), push(3), push(4), push(5)]);
  const service = expo({ 'ExponentPushToken[phone-3]': 'refused' });
  assertEquals((await run(box, service)).body, { sent: 4, failed: 1, retry: 0, receipts: 0 });
  assertEquals(resultOf(box, 3), ['failed VALIDATION_ERROR']);
  assertEquals(service.shown.length, 4);
});

Deno.test('when Expo is down, too busy or does not know us, they wait', async () => {
  for (const [status, why] of [[503, 'HTTP 503'], [429, 'HTTP 429'], [401, 'HTTP 401'], [0, 'no answer from Expo']]) {
    const box = outbox([push(1), push(2)]);
    const service = expo();
    service.statuses.push(status as number);
    assertEquals((await run(box, service)).body, { sent: 0, failed: 0, retry: 2, receipts: 0 });
    assertEquals(resultOf(box, 2), [`retry ${why}`]);
    assertEquals(service.requests.length, 1);
  }
});

Deno.test('a report that is lost is made again, and the push is not', async () => {
  const box = outbox([push(1)]);
  box.loseReports(3);
  const service = expo();
  assertEquals((await run(box, service)).status, 200);
  assertEquals(service.shown.length, 1);
  assertEquals(resultOf(box, 1), ['sent']);
});

Deno.test('receipts say which phones are gone', async () => {
  const box = outbox([], ['a', 'b', 'c', 'd']);
  const service = expo({}, {
    a: { status: 'ok' },
    b: { status: 'error', details: { error: 'DeviceNotRegistered' } },
    c: { status: 'error', details: { error: 'InvalidCredentials' } },
  });
  const answer = await run(box, service);
  assertEquals(answer.body.receipts, 3);
  assertEquals(service.requests[0].url, 'https://exp.host/--/api/v2/push/getReceipts');
  assertEquals(box.checked, [
    { ticket: 'a', result: 'accepted' },
    { ticket: 'b', result: 'gone', error: 'DeviceNotRegistered' },
    { ticket: 'c', result: 'failed', error: 'InvalidCredentials' },
  ]);
  assert(answer.log.includes('InvalidCredentials'));
});

Deno.test('it stops claiming before the database gives it up for lost', async () => {
  const box = outbox(Array.from({ length: 300 }, (_, i) => push(i + 1)));
  let clock = 0;
  const service = expo();
  assertEquals((await run(box, service, { now: () => (clock += 20_000) })).body.sent, 200);
});

Deno.test('Expo gets the access token when there is one, at the address that is set', async () => {
  const service = expo();
  await run(outbox([push(1)]), service, {
    env: { EXPO_ACCESS_TOKEN: 'access-test', EXPO_PUSH_URL: 'http://localhost:9' },
  });
  assertEquals(service.requests[0].headers.Authorization, 'Bearer access-test');
  assertEquals(service.requests[0].url, 'http://localhost:9/send');
});
