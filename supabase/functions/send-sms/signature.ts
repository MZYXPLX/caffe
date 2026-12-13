// Standard Webhooks signature check (https://www.standardwebhooks.com), as used by Supabase Auth
// hooks. The secret arrives as "v1,whsec_<base64>". The signed content is
// "<webhook-id>.<webhook-timestamp>.<body>", signed with HMAC-SHA256, sent base64 in the
// webhook-signature header as one or more space-separated "v1,<base64>" entries.

/** How far the webhook timestamp may be from now, in seconds. */
export const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

export class SignatureError extends Error {}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Turns "v1,whsec_<base64>" (or "whsec_<base64>") into the raw key bytes. */
export function secretKeyBytes(secret: string): Uint8Array<ArrayBuffer> {
  const trimmed = secret.trim().replace(/^v1,/, '').replace(/^whsec_/, '');
  if (!trimmed) throw new SignatureError('Hook secret is empty');
  try {
    return decodeBase64(trimmed);
  } catch {
    throw new SignatureError('Hook secret is not valid base64');
  }
}

async function hmac(key: Uint8Array<ArrayBuffer>, content: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(content));
  return encodeBase64(new Uint8Array(signature));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Signs a payload the way Supabase Auth does. Used by the tests. */
export async function sign(
  secret: string,
  id: string,
  timestampSeconds: number,
  body: string,
): Promise<string> {
  return `v1,${await hmac(secretKeyBytes(secret), `${id}.${timestampSeconds}.${body}`)}`;
}

/** Throws SignatureError unless the headers carry a valid, fresh signature for this body. */
export async function verifySignature(
  secret: string,
  headers: Headers,
  body: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<void> {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !timestamp || !signatures) throw new SignatureError('Missing webhook headers');

  const sentAt = Number(timestamp);
  if (!Number.isInteger(sentAt)) throw new SignatureError('Bad webhook timestamp');
  if (Math.abs(nowSeconds - sentAt) > TIMESTAMP_TOLERANCE_SECONDS) {
    throw new SignatureError('Webhook timestamp out of range');
  }

  const expected = await hmac(secretKeyBytes(secret), `${id}.${timestamp}.${body}`);
  const match = signatures
    .split(' ')
    .map((entry) => entry.split(','))
    .some(([version, value]) => version === 'v1' && value && timingSafeEqual(value, expected));
  if (!match) throw new SignatureError('Signature does not match');
}
