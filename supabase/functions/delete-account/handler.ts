// delete-account: deletes the caller's account and ends its link with Apple, as Apple asks of apps
// that offer Sign in with Apple. For the app and for web/delete-account (docs/contracts/sign-in.md).
//
// Request:  POST with the person's own token, and in the body what Apple gave at the sign-in just now:
//             { apple: { code, client: 'app' } }            the native sheet
//             { apple: { refresh_token, client: 'web' } }   the browser, through Supabase
//             {}                                            Google
// Answer:   200 { status: 'deleted', apple: 'none' | 'revoked' | 'not_revoked' }
//           400 or 401 { error: { code, details, message } } as delete_my_account refused it
//           400 for a malformed request, 405 for anything but POST, 502 when the database is away
//
// Nothing of Apple is stored. A deletion needs a fresh sign-in anyway, and that gives what is needed to
// end the link. delete_my_account makes every check; this function has no rights of its own.

export type Env = (name: string) => string | undefined;
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
export type Logger = { info(message: string): void; error(message: string): void };
export type HandlerDeps = { env: Env; fetchFn?: FetchLike; logger?: Logger; now?: () => number };

type Client = 'app' | 'web';
type Apple = { code: string; client: Client } | { refresh_token: string; client: Client };

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 8000;

function base64url(bytes: Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let text = '';
  for (const byte of raw) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The short-lived proof Apple takes in place of a password, signed with the team's .p8 key. */
export async function appleClientSecret(
  key: { teamId: string; keyId: string; privateKey: string },
  clientId: string,
  nowSeconds: number,
): Promise<string> {
  const der = atob(key.privateKey.replace(/\\n/g, '').replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, ''));
  const signer = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(der, (sign) => sign.charCodeAt(0)),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const head = base64url(JSON.stringify({ alg: 'ES256', kid: key.keyId }));
  const body = base64url(JSON.stringify({
    iss: key.teamId,
    iat: nowSeconds,
    exp: nowSeconds + 300,
    aud: APPLE,
    sub: clientId,
  }));
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signer,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${base64url(new Uint8Array(signature))}`;
}

/** The ways of signing in the token names. Read only after the database has accepted the token. */
export function providersOf(token: string): string[] {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const providers = JSON.parse(atob(part))?.app_metadata?.providers;
    return Array.isArray(providers) ? providers : [];
  } catch {
    return [];
  }
}

function parseApple(body: unknown): Apple | null | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Body must be a JSON object';
  const apple = (body as Record<string, unknown>).apple;
  if (apple === undefined || apple === null) return null;
  if (typeof apple !== 'object') return 'apple must be an object';
  const { code, refresh_token, client } = apple as Record<string, unknown>;
  if (client !== 'app' && client !== 'web') return 'apple.client must be app or web';
  if (typeof code === 'string' && code !== '') return { code, client };
  if (typeof refresh_token === 'string' && refresh_token !== '') return { refresh_token, client };
  return 'apple needs a code or a refresh_token';
}

/** True when Apple no longer lists the app for this person. Never throws: the account is gone. */
async function revokeApple(apple: Apple, deps: HandlerDeps, logger: Logger): Promise<boolean> {
  const { env } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  const teamId = env('APPLE_TEAM_ID');
  const keyId = env('APPLE_KEY_ID');
  const privateKey = env('APPLE_PRIVATE_KEY');
  // A token belongs to the id it was given to: the app's own, or the Services ID in a browser.
  const clientId = apple.client === 'app' ? env('APPLE_APP_ID') : env('APPLE_SERVICES_ID');
  if (!teamId || !keyId || !privateKey || !clientId) {
    logger.error('delete-account: the Apple keys are not set; nothing revoked');
    return false;
  }
  try {
    const clientSecret = await appleClientSecret(
      { teamId, keyId, privateKey },
      clientId,
      Math.floor((deps.now?.() ?? Date.now()) / 1000),
    );
    const post = (path: string, values: Record<string, string>) =>
      fetchFn(`${APPLE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...values }).toString(),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

    let token: string;
    if ('refresh_token' in apple) {
      token = apple.refresh_token;
    } else {
      const answer = await post('/auth/token', { grant_type: 'authorization_code', code: apple.code });
      const given = await answer.json().catch(() => null);
      if (!answer.ok || typeof given?.refresh_token !== 'string') {
        logger.error(`delete-account: Apple did not take the code: ${answer.status} ${given?.error ?? ''}`);
        return false;
      }
      token = given.refresh_token;
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      const answer = await post('/auth/revoke', { token, token_type_hint: 'refresh_token' });
      await answer.body?.cancel();
      if (answer.ok) return true;
      logger.error(`delete-account: Apple did not revoke, attempt ${attempt}: ${answer.status}`);
      if (answer.status < 500) return false;
    }
  } catch (error) {
    logger.error(`delete-account: revoking failed: ${error instanceof Error ? error.name : 'unknown'}`);
  }
  return false;
}

export async function handleDeleteAccount(request: Request, deps: HandlerDeps): Promise<Response> {
  const logger = deps.logger ?? console;
  const { env } = deps;
  const origin = request.headers.get('Origin');
  const allowed = (env('WEB_ORIGINS') ?? '').split(',').map((one) => one.trim()).filter(Boolean);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST';
    headers['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
  }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  const fail = (status: number, code: string, message: string, details: string | null = null) =>
    json(status, { error: { code, details, message } });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST');
  const authorization = request.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) return fail(401, '42501', 'Sign in first');

  let apple: Apple | null | string;
  try {
    apple = parseApple(JSON.parse((await request.text()) || '{}'));
  } catch {
    apple = 'Body is not JSON';
  }
  if (typeof apple === 'string') return fail(400, 'bad_request', apple);

  // As the person: the database reads their token, and refuses what it has to.
  let answer: Response;
  try {
    answer = await (deps.fetchFn ?? fetch)(`${env('SUPABASE_URL') ?? ''}/rest/v1/rpc/delete_my_account`, {
      method: 'POST',
      headers: { apikey: env('SUPABASE_ANON_KEY') ?? '', Authorization: authorization, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(TIMEOUT_MS * 2),
    });
  } catch {
    return fail(502, 'server_error', 'Something went wrong. Try again in a minute.');
  }
  if (!answer.ok) {
    const why = await answer.json().catch(() => null) as { code?: string; details?: string; message?: string } | null;
    if (answer.status >= 500 || !why?.code) {
      logger.error(`delete-account: the database answered ${answer.status} ${why?.code ?? ''}`);
      return fail(502, 'server_error', 'Something went wrong. Try again in a minute.');
    }
    return fail(answer.status === 401 ? 401 : 400, why.code, why.message ?? '', why.details ?? null);
  }
  await answer.body?.cancel();

  if (!providersOf(authorization.slice(7)).includes('apple')) return json(200, { status: 'deleted', apple: 'none' });
  const revoked = apple !== null && await revokeApple(apple, deps, logger);
  return json(200, { status: 'deleted', apple: revoked ? 'revoked' : 'not_revoked' });
}
