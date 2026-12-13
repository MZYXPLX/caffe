// The Send SMS auth hook. Supabase Auth calls it with { user, sms: { otp } } whenever a phone
// sign-in code must go out. Test phone numbers in config never reach it.

import {
  type CodeSender,
  type FetchLike,
  smsSenderFor,
  WhatsAppSender,
} from './providers.ts';
import { SignatureError, verifySignature } from './signature.ts';

export type Env = (name: string) => string | undefined;

export type Logger = {
  info(message: string): void;
  error(message: string): void;
};

export type HandlerDeps = {
  env: Env;
  fetchFn?: FetchLike;
  logger?: Logger;
  now?: () => number;
  /** Overrides the senders built from env. Tests use this. */
  senders?: CodeSender[];
};

/** +923001234567 becomes +92300*****67. Never log a number any other way. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '***';
  return `+${digits.slice(0, 5)}${'*'.repeat(digits.length - 7)}${digits.slice(-2)}`;
}

function toE164(phone: string): string {
  return `+${phone.replace(/\D/g, '')}`;
}

function hookError(httpCode: number, message: string): Response {
  return new Response(JSON.stringify({ error: { http_code: httpCode, message } }), {
    status: httpCode,
    headers: { 'Content-Type': 'application/json' },
  });
}

function ok(): Response {
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
}

export function sendersFromEnv(env: Env, fetchFn?: FetchLike): CodeSender[] {
  return [
    new WhatsAppSender(
      {
        accessToken: env('WHATSAPP_ACCESS_TOKEN') ?? '',
        phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID') ?? '',
        templateName: env('WHATSAPP_TEMPLATE_NAME') ?? '',
        templateLanguage: env('WHATSAPP_TEMPLATE_LANGUAGE') || 'en',
        apiVersion: env('WHATSAPP_API_VERSION') || 'v23.0',
      },
      fetchFn,
    ),
    smsSenderFor(env('SMS_PROVIDER')),
  ];
}

export async function handleSendSms(request: Request, deps: HandlerDeps): Promise<Response> {
  const logger = deps.logger ?? console;
  if (request.method !== 'POST') return hookError(405, 'Method not allowed');

  const secret = deps.env('SEND_SMS_HOOK_SECRET');
  if (!secret) {
    logger.error('send-sms: SEND_SMS_HOOK_SECRET is not set; refusing every request');
    return hookError(500, 'Hook is not configured');
  }

  const body = await request.text();
  try {
    const nowSeconds = Math.floor((deps.now?.() ?? Date.now()) / 1000);
    await verifySignature(secret, request.headers, body, nowSeconds);
  } catch (error) {
    const reason = error instanceof SignatureError ? error.message : 'Signature check failed';
    logger.error(`send-sms: rejected unsigned or badly signed request: ${reason}`);
    return hookError(401, 'Invalid signature');
  }

  let phone: string;
  let code: string;
  try {
    const payload = JSON.parse(body);
    phone = String(payload?.user?.phone ?? '');
    code = String(payload?.sms?.otp ?? '');
  } catch {
    return hookError(400, 'Body is not JSON');
  }
  if (!/^\d{4,10}$/.test(code) || phone.replace(/\D/g, '').length < 8) {
    return hookError(400, 'Missing phone or code');
  }

  const to = toE164(phone);
  const masked = maskPhone(to);

  if ((deps.env('SMS_DELIVERY_MODE') ?? 'live') === 'log') {
    // Local development only: the code is printed instead of sent.
    logger.info(`send-sms [log mode]: code for ${masked} is ${code}`);
    return ok();
  }

  const senders = deps.senders ?? sendersFromEnv(deps.env, deps.fetchFn);
  const failures: string[] = [];
  for (const sender of senders) {
    const result = await sender.send(to, code);
    if (result.ok) {
      logger.info(`send-sms: sent to ${masked} by ${sender.name}`);
      return ok();
    }
    failures.push(`${sender.name}: ${result.reason}`);
    logger.error(`send-sms: ${sender.name} failed for ${masked}: ${result.reason}`);
  }

  logger.error(`send-sms: every channel failed for ${masked}`);
  return hookError(503, 'Could not send the code. Try again in a minute.');
}
