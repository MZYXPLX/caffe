// What takes the hidden details out has its own tests in ../payment-proof/handler.test.ts.
import { type Backend, handleCommunityPhoto, MAX_BYTES, type Refusal } from './handler.ts';

function equal(actual: unknown, expected: unknown, what: string) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: got ${a}, expected ${e}`);
}

const bytesOf = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
const part = (marker: number, content: number[]) => [
  0xff,
  marker,
  (content.length + 2) >> 8,
  (content.length + 2) & 0xff,
  ...content,
];
const has = (bytes: Uint8Array, text: string) => new TextDecoder('latin1').decode(bytes).includes(text);

/** A small JPEG that says it has these sides, with a place in its hidden details. */
const photo = (width = 640, height = 480) =>
  Uint8Array.from([
    ...[0xff, 0xd8],
    ...part(0xe1, bytesOf('Exif\0\0GPS 31.5204 74.3587')),
    ...part(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    ...part(0xda, [1, 1, 0, 0, 63, 0]),
    ...[0x12, 0xff, 0x00, 0x34],
    ...[0xff, 0xd9],
  ]);

type Calls = { started: string[][]; stored: [string, Uint8Array][]; finished: string[]; logged: string[] };
const COMMUNITY = '0b1f7a52-3c1e-4d0f-9a55-1f2e3d4c5b6a';
const query = (kind: string) => `?community=${COMMUNITY}&kind=${kind}`;

function setUp(over: { start?: Refusal; put?: boolean; finish?: Refusal } = {}) {
  const calls: Calls = { started: [], stored: [], finished: [], logged: [] };
  const backend: Backend = {
    start(community, kind, authorization) {
      calls.started.push([community, kind, authorization]);
      return Promise.resolve(
        over.start ? { data: null, error: over.start } : { data: { path: 'c1/p1.jpg' }, error: null },
      );
    },
    put(path, bytes) {
      calls.stored.push([path, bytes]);
      return Promise.resolve({ error: over.put === false ? { message: 'no' } : null });
    },
    finish(path) {
      calls.finished.push(path);
      return Promise.resolve({ data: true, error: over.finish ?? null });
    },
  };
  const send = (
    body: Uint8Array | null,
    { headers = {}, method = 'POST', search = query('photo') }: {
      headers?: Record<string, string>;
      method?: string;
      search?: string;
    } = {},
  ) =>
    handleCommunityPhoto(
      new Request(`http://localhost/community-photo${search}`, {
        method,
        headers: { Authorization: 'Bearer token-1', 'Content-Type': 'image/jpeg', ...headers },
        body: body as BodyInit | null,
      }),
      { backend, logger: { error: (line) => calls.logged.push(line) } },
    );
  return { calls, send };
}

Deno.test('stores the clean photo where the database says', async () => {
  const { calls, send } = setUp();
  const response = await send(photo());
  equal(response.status, 200, 'status');
  equal(await response.json(), { path: 'c1/p1.jpg' }, 'answer');
  equal(calls.started, [[COMMUNITY, 'photo', 'Bearer token-1']], 'asked as the person');
  equal(calls.stored.map(([path]) => path), ['c1/p1.jpg'], 'where the database said');
  equal(has(calls.stored[0][1], 'GPS'), false, 'without the place');
  equal(calls.finished, ['c1/p1.jpg'], 'and the database knows');
});

Deno.test('a mark is square and not tiny', async () => {
  const cases: [string, Uint8Array, number, string | null][] = [
    ['a square one', photo(512, 512), 200, null],
    ['a wide one', photo(640, 512), 422, 'square'],
    ['a tiny one', photo(64, 64), 422, 'small'],
  ];
  for (const [name, file, status, word] of cases) {
    const { calls, send } = setUp();
    const response = await send(file, { search: query('mark') });
    equal(response.status, status, name);
    equal((await response.json()).details ?? null, word, `${name}: the word`);
    equal(calls.stored.length, status === 200 ? 1 : 0, `${name}: stored`);
  }
});

Deno.test('stores nothing when it refuses', async () => {
  type Send = ReturnType<typeof setUp>['send'];
  const notTheirs = { code: '42501', message: 'only this community organisers', details: 'not_organiser' };
  const cases: [string, number, Parameters<typeof setUp>[0], (send: Send) => Promise<Response>][] = [
    ['GET', 405, {}, (send) => send(null, { method: 'GET' })],
    ['no token', 401, {}, (send) => send(photo(), { headers: { Authorization: '' } })],
    ['no community', 400, {}, (send) => send(photo(), { search: '?kind=photo' })],
    ['not a community', 400, {}, (send) => send(photo(), { search: '?community=1&kind=photo' })],
    ['another kind', 400, {}, (send) => send(photo(), { search: query('banner') })],
    ['a PNG', 415, {}, (send) => send(photo(), { headers: { 'Content-Type': 'image/png' } })],
    ['called a JPEG', 415, {}, (send) => send(Uint8Array.from(bytesOf('GIF89a')))],
    ['too big', 413, {}, (send) => send(new Uint8Array(MAX_BYTES + 1))],
    ['too many pixels', 413, {}, (send) => send(photo(8192, 30))],
    ['signed out', 401, { start: { code: '42501', message: 'sign in first' } }, (send) => send(photo())],
    ['an old token', 401, { start: { code: 'PGRST301', message: 'expired' } }, (send) => send(photo())],
    ['not an organiser', 403, { start: notTheirs }, (send) => send(photo())],
    ['database away', 500, { start: { message: 'fetch failed' } }, (send) => send(photo())],
  ];
  for (const [name, status, over, go] of cases) {
    const { calls, send } = setUp(over);
    equal((await go(send)).status, status, name);
    equal(calls.stored.length, 0, `${name}: nothing stored`);
    equal(calls.finished.length, 0, `${name}: nothing said`);
  }
});

Deno.test('passes a refusal of the database on, before and after the file', async () => {
  const refusal = { code: 'CF122', message: 'too much at once', details: 'day' };
  for (const over of [{ start: refusal }, { finish: refusal }]) {
    const { send } = setUp(over);
    const response = await send(photo());
    equal(response.status, 400, 'status');
    equal(
      await response.json(),
      { error: 'too much at once', code: 'CF122', details: 'day' },
      'the same words as from any function',
    );
  }
});

Deno.test('says try again, and logs no path and no token', async () => {
  for (const over of [{ put: false }, { finish: { code: '42501', message: 'not the server' } }]) {
    const { calls, send } = setUp(over);
    equal((await send(photo())).status, 500, 'status');
    equal(calls.logged.length, 1, 'one line');
    equal(/token-1|c1\//.test(calls.logged.join()), false, 'nothing private in it');
  }
});
