// Delivery channels shared by the edge functions: WhatsApp Cloud API templates first, then an
// SMS gateway as the fallback (D20). send-sms uses them for sign-in codes and
// staff-add-customer for card invites.

export type SendResult = { ok: true } | { ok: false; reason: string };

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** How long to wait for Meta before giving up and trying SMS. Auth waits about 5 s for the hook. */
export const WHATSAPP_TIMEOUT_MS = 3000;

export type WhatsAppApi = {
  accessToken: string;
  phoneNumberId: string;
  apiVersion: string;
};

export type WhatsAppTemplate = {
  name: string;
  language: string;
  /** Meta's template components: body parameters, buttons and so on. */
  components: unknown[];
};

/**
 * Sends one approved template message. `to` is E.164 with the plus, for example +923001234567.
 * Never throws: a missing setting, an error answer, a network failure or a timeout is a reason.
 */
export async function sendWhatsAppTemplate(
  api: WhatsAppApi,
  to: string,
  template: WhatsAppTemplate,
  fetchFn: FetchLike = fetch,
  timeoutMs: number = WHATSAPP_TIMEOUT_MS,
): Promise<SendResult> {
  const { accessToken, phoneNumberId, apiVersion } = api;
  if (!accessToken || !phoneNumberId || !template.name) {
    return { ok: false, reason: 'WhatsApp is not configured' };
  }
  const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const body = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: to.replace(/^\+/, ''),
    type: 'template',
    template: {
      name: template.name,
      language: { code: template.language },
      components: template.components,
    },
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(url, {
      signal: controller.signal,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true };
    // Meta error bodies hold an error code and message, never the parameters we sent.
    let detail = '';
    try {
      const json = await response.json();
      const error = json?.error;
      if (error) detail = ` (code ${error.code ?? '?'}: ${error.message ?? ''})`;
    } catch {
      // Body was not JSON; the status is enough.
    }
    return { ok: false, reason: `WhatsApp answered ${response.status}${detail}` };
  } catch (error) {
    if (controller.signal.aborted) {
      return { ok: false, reason: `WhatsApp did not answer within ${timeoutMs} ms` };
    }
    return {
      ok: false,
      reason: `WhatsApp request failed: ${error instanceof Error ? error.message : 'unknown'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** A plain-text SMS gateway. */
export interface SmsGateway {
  readonly name: string;
  sendText(to: string, text: string): Promise<SendResult>;
}

/**
 * Placeholder until a Pakistani SMS gateway is chosen (D20). Always fails, with a reason that
 * says so plainly, so nothing pretends a message went out.
 */
export class NotConfiguredSmsGateway implements SmsGateway {
  readonly name = 'sms-not-configured';

  sendText(): Promise<SendResult> {
    return Promise.resolve({ ok: false, reason: 'No SMS gateway is configured (SMS_PROVIDER)' });
  }
}

/** Picks the SMS gateway from SMS_PROVIDER. Only "none" exists until a gateway is chosen. */
export function smsGatewayFor(provider: string | undefined): SmsGateway {
  switch ((provider ?? 'none').toLowerCase()) {
    // Add a case here when a gateway is contracted, with its own class above.
    default:
      return new NotConfiguredSmsGateway();
  }
}

/** +923001234567 becomes +92300*****67. Never log a number any other way. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '***';
  return `+${digits.slice(0, 5)}${'*'.repeat(digits.length - 7)}${digits.slice(-2)}`;
}
