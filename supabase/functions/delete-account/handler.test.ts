import { assert, assertEquals } from 'jsr:@std/assert@1';

import { type FetchLike, handleDeleteAccount, providersOf } from './handler.ts';

// Invented test values only. The key is made anew for each run.
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
const PEM = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;

const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://project.example.test',
  SUPABASE_ANON_KEY: 'anon-key-test',
  WEB_ORIGINS: 'https://thecommotion.app',
  APPLE_TEAM_ID: 'TEAMTEST01',
  APPLE_KEY_ID: 'KEYTEST001',
  APPLE_PRIVATE_KEY: PEM,
  APPLE_APP_ID: 'app.example',
  APPLE_SERVICES_ID: 'app.example.web',
};
const NOW = 1_800_000_000_000;
const quiet = { info: () => {}, error: () => {} };

const unpadded = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenFor = (...providers: string[]) =>
  `${unpadded('{}')}.${unpadded(JSON.stringify({ app_metadata: { providers } }))}.x`;

type Call = { url: string; body: string; headers: Headers };

/** Answers in turn for each address; without one, an empty success. */
function world(answers: Record<string, Response[]> = {}) {
  const calls: Call[] = [];
  const fetchFn: FetchLike = (url, init) => {
    calls.push({ url, body: String(init.body), headers: new Headers(init.headers) });
    return Promise.resolve(answers[url]?.shift() ?? new Response(null, { status: 200 }));
  };
  return { calls, fetchFn };
}

const RPC = `${ENV.SUPABASE_URL}/rest/v1/rpc/delete_my_account`;
const TOKEN = 'https://appleid.apple.com/auth/token';
const REVOKE = 'https://appleid.apple.com/auth/revoke';
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

async function ask(
  body: unknown,
  { token = tokenFor('apple') as string | null, fetchFn, env = ENV, headers = {} }: {
    token?: string | null;
    fetchFn: FetchLike;
    env?: Record<string, string>;
    headers?: Record<string, string>;
  },
) {
  const response = await handleDeleteAccount(
    new Request('http://localhost/delete-account', {
      method: 'POST',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { env: (name) => env[name], fetchFn, logger: quiet, now: () => NOW },
  );
  return { status: response.status, body: await response.json(), headers: response.headers };
}

Deno.test('Google: the account goes, as the person, and Apple is not asked', async () => {
  const { calls, fetchFn } = world();
  const token = tokenFor('google');
  const answer = await ask({}, { token, fetchFn });
  assertEquals([answer.status, answer.body], [200, { status: 'deleted', apple: 'none' }]);
  assertEquals(calls.map((call) => call.url), [RPC]);
  assertEquals(calls[0].headers.get('Authorization'), `Bearer ${token}`);
});

Deno.test('Apple in the app: the code becomes a token, which is revoked, after the deletion', async () => {
  const { calls, fetchFn } = world({ [TOKEN]: [reply(200, { refresh_token: 'refresh-1' })] });
  const answer = await ask({ apple: { code: 'code-1', client: 'app' } }, { fetchFn });
  assertEquals(answer.body, { status: 'deleted', apple: 'revoked' });
  assertEquals(calls.map((call) => call.url), [RPC, TOKEN, REVOKE]);
  const sent = new URLSearchParams(calls[1].body);
  assertEquals([sent.get('code'), sent.get('client_id')], ['code-1', 'app.example']);
  assertEquals(new URLSearchParams(calls[2].body).get('token'), 'refresh-1');

  const [head, body, signature] = sent.get('client_secret')!.split('.');
  const bytes = (text: string) =>
    Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (sign) => sign.charCodeAt(0));
  assert(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      bytes(signature),
      new TextEncoder().encode(`${head}.${body}`),
    ),
  );
  assertEquals(JSON.parse(atob(head)), { alg: 'ES256', kid: 'KEYTEST001' });
  const claims = JSON.parse(new TextDecoder().decode(bytes(body)));
  assertEquals([claims.iss, claims.sub, claims.aud, claims.exp - claims.iat], [
    'TEAMTEST01',
    'app.example',
    'https://appleid.apple.com',
    300,
  ]);
});

Deno.test('Apple in the browser: the token is revoked for the Services ID, once more after a fault', async () => {
  const { calls, fetchFn } = world({ [REVOKE]: [reply(503, {})] });
  const answer = await ask({ apple: { refresh_token: 'refresh-2', client: 'web' } }, { fetchFn });
  assertEquals(answer.body.apple, 'revoked');
  assertEquals(calls.map((call) => call.url), [RPC, REVOKE, REVOKE]);
  assertEquals(new URLSearchParams(calls[1].body).get('client_id'), 'app.example.web');
});

Deno.test('the account goes even when Apple cannot be told', async () => {
  const none = await ask({}, { fetchFn: world().fetchFn });
  assertEquals([none.status, none.body.apple], [200, 'not_revoked']);

  const { APPLE_PRIVATE_KEY: _, ...withoutKey } = ENV;
  const noKey = world();
  const unset = await ask({ apple: { code: 'c', client: 'app' } }, { fetchFn: noKey.fetchFn, env: withoutKey });
  assertEquals([unset.status, unset.body.apple, noKey.calls.length], [200, 'not_revoked', 1]);

  const old = world({ [TOKEN]: [reply(400, { error: 'invalid_grant' })] });
  const refused = await ask({ apple: { code: 'c', client: 'app' } }, { fetchFn: old.fetchFn });
  assertEquals([refused.status, refused.body.apple, old.calls.length], [200, 'not_revoked', 2]);

  const badKey = await ask({ apple: { code: 'c', client: 'app' } }, {
    fetchFn: world().fetchFn,
    env: { ...ENV, APPLE_PRIVATE_KEY: 'not a key' },
  });
  assertEquals([badKey.status, badKey.body.apple], [200, 'not_revoked']);
});

Deno.test('a refusal of the database is passed on, and Apple is left alone', async () => {
  const why = { code: 'CF050', details: 'sign_in', message: 'a fresh sign-in is needed', hint: null };
  const { calls, fetchFn } = world({ [RPC]: [reply(400, why)] });
  const answer = await ask({ apple: { code: 'c', client: 'app' } }, { fetchFn });
  assertEquals([answer.status, answer.body], [400, {
    error: { code: 'CF050', details: 'sign_in', message: 'a fresh sign-in is needed' },
  }]);
  assertEquals(calls.length, 1);

  const expired = world({ [RPC]: [reply(401, { code: 'PGRST301', details: null, message: 'JWT expired' })] });
  assertEquals((await ask({}, { fetchFn: expired.fetchFn })).status, 401);
  const down = world({ [RPC]: [reply(500, { code: 'XX000', message: 'secret detail' })] });
  const failed = await ask({}, { fetchFn: down.fetchFn });
  assertEquals([failed.status, failed.body.error.code], [502, 'server_error']);
  assertEquals((await ask({}, { fetchFn: () => Promise.reject(new Error('offline')) })).status, 502);
});

Deno.test('a request it cannot read deletes nothing', async () => {
  const { calls, fetchFn } = world();
  assertEquals((await ask({}, { token: null, fetchFn })).status, 401);
  for (const body of ['no json', '[]', { apple: 'x' }, { apple: { code: 'c' } }, { apple: { client: 'app' } }]) {
    assertEquals((await ask(body, { fetchFn })).status, 400);
  }
  assertEquals(calls.length, 0);
});

Deno.test('only our own pages may call it from a browser', async () => {
  const { fetchFn } = world();
  const ours = await ask({}, { fetchFn, headers: { Origin: 'https://thecommotion.app' } });
  assertEquals(ours.headers.get('Access-Control-Allow-Origin'), 'https://thecommotion.app');
  const other = await ask({}, { fetchFn, headers: { Origin: 'https://example.test' } });
  assertEquals(other.headers.get('Access-Control-Allow-Origin'), null);
  assertEquals(providersOf('not a token'), []);
});
