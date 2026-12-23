// staff-add-customer: in staff mode the barista types a customer's +92 number and today's
// drinks (spec: Flows, "Joining at the counter"). The counter phone calls this with its shift
// token; there is no user session. The SQL functions in
// supabase/migrations/20261213160000_add_customer_by_phone.sql hold every rule; this function
// only does what SQL cannot: create the auth account and send the invite.
//
// Request:  POST { shift_token, phone, drinks, request_id }
// Answer:   200 with the result, whose status is one of
//             added            customer {phone}, card, xp_added, xp, invite_sent, ... (see SQL)
//             invalid_phone    not a Pakistani mobile number
//             staff_here       the number is current staff of a café of this brand
//             has_app          the customer has the app: scan their pass instead
//             too_many_drinks  more than the brand allows in one go (max_drinks)
//             undone           a repeat of a request whose visit was undone since
//             phone_off        phone numbers are switched off on this server
//           401 { error: { code: 'CF003' } } when the shift has ended: unlock the counter again
//           400 for a malformed request, 405 for anything but POST, 500 or 502 when it failed

import {
  type FetchLike,
  maskPhone,
  type SendResult,
  sendWhatsAppTemplate,
  smsGatewayFor,
} from '../_shared/messaging.ts';

export type Env = (name: string) => string | undefined;

export type Logger = {
  info(message: string): void;
  error(message: string): void;
};

export type RpcName = 'staff_add_customer_check' | 'staff_add_customer' | 'staff_add_customer_invited';
export type RpcError = { code?: string; message: string };
export type RpcResult = { data: unknown; error: RpcError | null };

/** What the function needs from Supabase. index.ts wires the real client; tests use a fake. */
export interface Backend {
  rpc(name: RpcName, args: Record<string, unknown>): Promise<RpcResult>;
  /** Creates the auth user for the number (auth format, 923001234567), phone not confirmed. */
  createPhoneUser(authPhone: string): Promise<SendResult>;
}

export type Invite = { brandName: string; link: string };

/** One way to deliver an invite. `to` is E.164 with the plus. */
export interface InviteSender {
  readonly name: string;
  send(to: string, invite: Invite): Promise<SendResult>;
}

export type HandlerDeps = {
  env: Env;
  backend: Backend;
  fetchFn?: FetchLike;
  logger?: Logger;
  /** Overrides the senders built from env. Tests use this. */
  senders?: InviteSender[];
};

/**
 * The approved WhatsApp template: {{1}} the brand name, {{2}} the link. Its text is in
 * supabase/README.md; Meta refuses a body that starts or ends with a variable.
 */
export const INVITE_TEMPLATE = 'caffe_card_invite';

/** The SMS fallback's text: the template's words, without its closing line. */
export function inviteText({ brandName, link }: Invite): string {
  return `Commotion: ${brandName} gave you a punch card. Sign in to the Commotion app with this number to see it: ${link}`;
}

export function sendersFromEnv(env: Env, fetchFn?: FetchLike): InviteSender[] {
  const api = {
    accessToken: env('WHATSAPP_ACCESS_TOKEN') ?? '',
    phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID') ?? '',
    apiVersion: env('WHATSAPP_API_VERSION') || 'v23.0',
  };
  // The same language as the sign-in template; both are made in the same WhatsApp account.
  const language = env('WHATSAPP_TEMPLATE_LANGUAGE') || 'en';
  const sms = smsGatewayFor(env('SMS_PROVIDER'));
  return [
    {
      name: 'whatsapp',
      send: (to, invite) =>
        sendWhatsAppTemplate(
          api,
          to,
          {
            name: INVITE_TEMPLATE,
            language,
            components: [{
              type: 'body',
              parameters: [
                { type: 'text', text: invite.brandName },
                { type: 'text', text: invite.link },
              ],
            }],
          },
          fetchFn,
        ),
    },
    { name: sms.name, send: (to, invite) => sms.sendText(to, inviteText(invite)) },
  ];
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fail(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AddRequest = { shift_token: string; phone: string; drinks: number; request_id: string };

function parseRequest(body: unknown): AddRequest | string {
  if (typeof body !== 'object' || body === null) return 'Body must be a JSON object';
  const { shift_token, phone, drinks, request_id } = body as Record<string, unknown>;
  if (typeof shift_token !== 'string' || shift_token === '') return 'shift_token is required';
  if (typeof phone !== 'string') return 'phone is required';
  if (typeof drinks !== 'number' || !Number.isInteger(drinks) || drinks < 1 || drinks > 1000) {
    return 'drinks must be a whole number from 1';
  }
  if (typeof request_id !== 'string' || !UUID.test(request_id)) return 'request_id must be a uuid';
  return { shift_token, phone, drinks, request_id };
}

/** A database error as the counter phone should see it. */
function rpcFailure(name: RpcName, error: RpcError, logger: Logger): Response {
  if (error.code === 'CF003') {
    return fail(401, 'CF003', 'This shift has ended. Unlock the counter again.');
  }
  if (error.code === '22023') return fail(400, 'bad_request', error.message);
  if (error.code === 'P0002') {
    logger.error(`staff-add-customer: ${name}: the account was not there after creating it`);
    return fail(502, 'account_failed', 'Could not set up the account. Try again in a minute.');
  }
  logger.error(`staff-add-customer: ${name} failed: ${error.code ?? '?'} ${error.message}`);
  return fail(500, 'server_error', 'Something went wrong. Try again in a minute.');
}

async function sendInvite(
  to: string,
  invite: Invite,
  senders: InviteSender[],
  logger: Logger,
): Promise<{ sent: boolean; channel: string | null }> {
  const masked = maskPhone(to);
  for (const sender of senders) {
    const result = await sender.send(to, invite);
    if (result.ok) {
      logger.info(`staff-add-customer: invite sent to ${masked} by ${sender.name}`);
      return { sent: true, channel: sender.name };
    }
    logger.error(`staff-add-customer: ${sender.name} failed for ${masked}: ${result.reason}`);
  }
  logger.error(`staff-add-customer: every channel failed for ${masked}; the customer is still added`);
  return { sent: false, channel: null };
}

export async function handleAddCustomer(request: Request, deps: HandlerDeps): Promise<Response> {
  const logger = deps.logger ?? console;
  const { backend, env } = deps;
  if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST');

  let parsed: AddRequest | string;
  try {
    parsed = parseRequest(await request.json());
  } catch {
    parsed = 'Body is not JSON';
  }
  if (typeof parsed === 'string') return fail(400, 'bad_request', parsed);

  const args = {
    p_shift_token: parsed.shift_token,
    p_phone: parsed.phone,
    p_drinks: parsed.drinks,
    p_request_id: parsed.request_id,
  };

  // 1. The shift, the number and every refusal, before anything is created. A repeat of the
  //    request id comes back here with its first result.
  const check = await backend.rpc('staff_add_customer_check', args);
  if (check.error) return rpcFailure('staff_add_customer_check', check.error, logger);
  const checked = check.data as { status: string; user_id?: string | null; phone?: string };
  if (checked.status !== 'ok') return json(200, checked);

  // 2. The account, if the number has none. If someone else made it a moment ago, creating it
  //    fails and step 3 finds theirs; if it really is missing, step 3 says so (P0002).
  if (!checked.user_id && checked.phone) {
    const created = await backend.createPhoneUser(checked.phone.replace(/^\+/, ''));
    if (!created.ok) {
      logger.error(`staff-add-customer: creating the account for ${maskPhone(checked.phone)} failed: ${created.reason}`);
    }
  }

  // 3. The visit, with the same checks again under the customer's lock.
  const add = await backend.rpc('staff_add_customer', args);
  if (add.error) return rpcFailure('staff_add_customer', add.error, logger);
  const added = add.data as {
    result: Record<string, unknown>;
    invite_due: boolean;
    brand_name?: string;
    phone?: string;
  };
  if (!added.invite_due || !added.phone || !added.brand_name) return json(200, added.result);

  // 4. The invite: at most one per number per brand per day, which the add has just claimed.
  const link = env('INVITE_LINK_URL') ?? '';
  let outcome: { sent: boolean; channel: string | null };
  if ((env('SMS_DELIVERY_MODE') ?? 'live') === 'log') {
    // Local development only: the invite is printed instead of sent.
    logger.info(`staff-add-customer [log mode]: invite for ${maskPhone(added.phone)}: ${
      inviteText({ brandName: added.brand_name, link: link || '(INVITE_LINK_URL not set)' })
    }`);
    outcome = { sent: true, channel: 'log' };
  } else if (!link) {
    logger.error('staff-add-customer: INVITE_LINK_URL is not set; no invite sent');
    outcome = { sent: false, channel: null };
  } else {
    const senders = deps.senders ?? sendersFromEnv(env, deps.fetchFn);
    outcome = await sendInvite(added.phone, { brandName: added.brand_name, link }, senders, logger);
  }

  const visitId = added.result.visit_id;
  const invited = await backend.rpc('staff_add_customer_invited', {
    p_visit_id: visitId,
    p_sent: outcome.sent,
    p_channel: outcome.channel,
  });
  if (invited.error || !invited.data) {
    // The customer is added either way; only the stored invite status is behind.
    logger.error(`staff-add-customer: recording the invite failed: ${invited.error?.message ?? 'no row'}`);
    return json(200, { ...added.result, invite_sent: outcome.sent });
  }
  return json(200, invited.data);
}
