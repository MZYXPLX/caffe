import { type Backend, handleChatPhoto, MAX_BYTES, type Refusal } from './handler.ts';
import { cleanJpeg } from './jpeg.ts';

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
const has = (bytes: Uint8Array, text: string) =>
  new TextDecoder('latin1').decode(bytes).includes(text);

/** Exif with the turn, in either order of bytes, and a place in it. */
const exif = (turn: number, little: boolean) => {
  const two = (n: number) => (little ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff]);
  const four = (n: number) => (little ? [...two(n), 0, 0] : [0, 0, ...two(n)]);
  return part(0xe1, [
    ...bytesOf('Exif\0\0'),
    ...bytesOf(little ? 'II' : 'MM'),
    ...two(42),
    ...four(8),
    ...two(1),
    ...two(0x0112),
    ...two(3),
    ...four(1),
    ...two(turn),
    ...two(0),
    ...four(0),
    ...bytesOf('GPS 31.5204 74.3587'),
  ]);
};
const FRAME = part(0xc0, [8, 0, 30, 0, 40, 1, 1, 0x11, 0]); // 40 wide, 30 high
// FF 00 and FF D3 are part of the data, and do not end the scan.
const SCAN_DATA = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd3, 0x56];
const SCAN = [...part(0xda, [1, 1, 0, 0, 63, 0]), ...SCAN_DATA];
const ICC = part(0xe2, [...bytesOf('ICC_PROFILE\0'), 1, 1, 9, 9]);
const PICTURE = [...part(0xdb, [0, 1, 2]), ...FRAME, ...part(0xc4, [0, 1]), ...SCAN];

const photo = (...before: number[][]) =>
  Uint8Array.from([0xff, 0xd8, ...before.flat(), ...PICTURE, 0xff, 0xd9]);

Deno.test('takes out everything that is not the picture', () => {
  const clean = cleanJpeg(
    Uint8Array.from([
      ...photo(
        part(0xe0, [...bytesOf('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 1, 1, 7, 7, 7]),
        exif(1, true),
        part(0xe1, bytesOf('http://ns.adobe.com/xap/1.0/ xmp-place')),
        ICC,
        part(0xe2, bytesOf('MPF\0second-picture')),
        part(0xed, bytesOf('Photoshop 3.0 iptc-city')),
        part(0xef, bytesOf('unknown-note')),
        part(0xfe, bytesOf('comment-by-phone')),
      ),
      ...bytesOf('MotionPhoto-clip'),
    ]),
  )!;
  for (const word of ['GPS', 'Exif', 'xmp', 'MPF', 'iptc', 'unknown', 'comment', 'MotionPhoto']) {
    equal(has(clean.bytes, word), false, word);
  }
  equal(
    [...clean.bytes],
    [
      ...[0xff, 0xd8],
      ...part(0xe0, [...bytesOf('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
      ...ICC,
      ...PICTURE,
      ...[0xff, 0xd9],
    ],
    'the picture and its colours, byte for byte',
  );
  equal([clean.width, clean.height], [40, 30], 'its size');
});

Deno.test('keeps which way up it is, and nothing else of Exif', () => {
  for (const little of [true, false]) {
    const clean = cleanJpeg(photo(exif(6, little)))!;
    equal(has(clean.bytes, 'GPS'), false, 'the place is gone');
    equal([clean.width, clean.height], [30, 40], 'the size as it is shown');
    // Read again by the same reader: 6 is still there.
    const again = cleanJpeg(clean.bytes)!;
    equal([...again.bytes], [...clean.bytes], 'cleaning twice changes nothing');
    equal(clean.bytes.length - cleanJpeg(photo())!.bytes.length, 36, 'one small part more');
  }
  equal(cleanJpeg(photo(exif(9, true)))!.width, 40, 'a turn that does not exist is none');
});

Deno.test('a picture in several scans', () => {
  const file = [0xff, 0xd8, ...FRAME, ...SCAN, ...part(0xc4, [0, 2]), 0xff, ...SCAN, 0xff, 0xd9];
  const clean = cleanJpeg(Uint8Array.from(file))!;
  equal(
    [...clean.bytes],
    [0xff, 0xd8, ...FRAME, ...SCAN, ...part(0xc4, [0, 2]), ...SCAN, 0xff, 0xd9],
    'every scan is there',
  );
});

Deno.test('one picture in a file, so its size is the one that was looked at', () => {
  const large = part(0xc0, [8, 0xff, 0xff, 0xff, 0xff, 1, 1, 0x11, 0]);
  const file = (...frames: number[][]) => Uint8Array.from([0xff, 0xd8, ...frames.flat(), ...SCAN, 0xff, 0xd9]);
  equal(cleanJpeg(file(large))!.width, 65535, 'the size of one is read');
  equal(cleanJpeg(file(large, FRAME)), null, 'a second one before the scan');
  equal(cleanJpeg(file(large, SCAN, FRAME)), null, 'or after it');
});

Deno.test('refuses what is not a whole JPEG', () => {
  const whole = photo();
  equal(cleanJpeg(new Uint8Array()), null, 'nothing');
  equal(cleanJpeg(Uint8Array.from(bytesOf('\x89PNG\r\n'))), null, 'a PNG');
  equal(cleanJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)), null, 'no picture in it');
  equal(cleanJpeg(Uint8Array.from([0xff, 0xd8, ...FRAME, 0xff, 0xd9])), null, 'no scan');
  for (let length = 0; length < whole.length; length++) {
    equal(cleanJpeg(whole.slice(0, length)), null, `cut at ${length}`);
  }
});

type Calls = { started: string[]; stored: [string, Uint8Array][]; finished: unknown[][]; logged: string[] };

function setUp(over: { start?: Refusal; put?: boolean; finish?: unknown } = {}) {
  const calls: Calls = { started: [], stored: [], finished: [], logged: [] };
  const backend: Backend = {
    start(authorization) {
      calls.started.push(authorization);
      return Promise.resolve(
        over.start ? { data: null, error: over.start } : { data: { id: 'p1', path: 'u1/p1.jpg' }, error: null },
      );
    },
    put(path, bytes) {
      calls.stored.push([path, bytes]);
      return Promise.resolve({ error: over.put === false ? { message: 'no' } : null });
    },
    finish(...args) {
      calls.finished.push(args);
      return Promise.resolve({ data: over.finish ?? true, error: null });
    },
  };
  const send = (body: Uint8Array | null, headers: Record<string, string> = {}, method = 'POST') =>
    handleChatPhoto(
      new Request('http://localhost/chat-photo', {
        method,
        headers: { Authorization: 'Bearer token-1', 'Content-Type': 'image/jpeg', ...headers },
        body: body as BodyInit | null,
      }),
      { backend, logger: { error: (line) => calls.logged.push(line) } },
    );
  return { calls, send };
}

Deno.test('stores the clean photo and gives its id', async () => {
  const { calls, send } = setUp();
  const response = await send(photo(exif(6, true)));
  equal(response.status, 200, 'status');
  equal(await response.json(), { id: 'p1', width: 30, height: 40 }, 'answer');
  equal(calls.started, ['Bearer token-1'], 'asked as the person');
  equal(calls.stored.map(([path]) => path), ['u1/p1.jpg'], 'where the database said');
  equal(has(calls.stored[0][1], 'GPS'), false, 'without the place');
  equal(calls.finished, [['p1', 30, 40]], 'and the database knows');
});

Deno.test('stores nothing when it refuses', async () => {
  const cases: [string, number, () => Promise<Response>, ReturnType<typeof setUp>][] = [];
  const add = (
    name: string,
    status: number,
    at: ReturnType<typeof setUp>,
    go: (send: ReturnType<typeof setUp>['send']) => Promise<Response>,
  ) => cases.push([name, status, () => go(at.send), at]);
  add('GET', 405, setUp(), (send) => send(null, {}, 'GET'));
  add('no token', 401, setUp(), (send) => send(photo(), { Authorization: '' }));
  add('a PNG', 415, setUp(), (send) => send(photo(), { 'Content-Type': 'image/png' }));
  add('called a JPEG', 415, setUp(), (send) => send(Uint8Array.from(bytesOf('GIF89a'))));
  add('too big', 413, setUp(), (send) => send(new Uint8Array(MAX_BYTES + 1)));
  add('signed out', 401, setUp({ start: { code: '42501', message: 'sign in first' } }), (send) => send(photo()));
  add('an old token', 401, setUp({ start: { code: 'PGRST301', message: 'expired' } }), (send) => send(photo()));
  add('database away', 500, setUp({ start: { message: 'fetch failed' } }), (send) => send(photo()));
  for (const [name, status, go, { calls }] of cases) {
    equal((await go()).status, status, name);
    equal(calls.stored.length, 0, `${name}: nothing stored`);
  }
});

Deno.test('passes a refusal of the database on', async () => {
  const hint = '2027-01-02T10:00:00Z';
  const { calls, send } = setUp({
    start: { code: 'CF122', message: 'too much at once', details: 'photos', hint },
  });
  const response = await send(photo());
  equal(response.status, 400, 'status');
  equal(
    await response.json(),
    { error: 'too much at once', code: 'CF122', details: 'photos', hint },
    'the same words as from any function',
  );
  equal(calls.stored.length, 0, 'nothing stored');
});

Deno.test('a picture with too many pixels', async () => {
  const { calls, send } = setUp();
  const wide = Uint8Array.from([
    ...[0xff, 0xd8],
    ...part(0xc0, [8, 0, 30, 0x20, 0, 1, 1, 0x11, 0]),
    ...SCAN,
    ...[0xff, 0xd9],
  ]);
  equal((await send(wide)).status, 413, 'status');
  equal(calls.stored.length, 0, 'nothing stored');
});

Deno.test('says try again, and logs no path and no token', async () => {
  for (const over of [{ put: false }, { finish: false }]) {
    const { calls, send } = setUp(over);
    equal((await send(photo())).status, 500, 'status');
    equal(calls.logged.length, 1, 'one line');
    equal(/token-1|u1/.test(calls.logged.join()), false, 'nothing private in it');
  }
});
