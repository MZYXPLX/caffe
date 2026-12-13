// Delivery channels for sign-in codes. WhatsApp first, then an SMS provider (D20).

export type SendResult = { ok: true } | { ok: false; reason: string };

/** One way to deliver a code. `to` is E.164 with the plus, for example +923001234567. */
export interface CodeSender {
  readonly name: string;
  send(to: string, code: string): Promise<SendResult>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type WhatsAppConfig = {
  accessToken: string;
  phoneNumberId: string;
  templateName: string;
  templateLanguage: string;
  apiVersion: string;
};

/**
 * WhatsApp Cloud API with an authentication template that has a copy-code button.
 * Meta requires the code twice: once for the body {{1}} and once for the button.
 */
export class WhatsAppSender implements CodeSender {
  readonly name = 'whatsapp';

  constructor(
    private readonly config: WhatsAppConfig,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async send(to: string, code: string): Promise<SendResult> {
    const { accessToken, phoneNumberId, templateName, templateLanguage, apiVersion } = this.config;
    if (!accessToken || !phoneNumberId || !templateName) {
      return { ok: false, reason: 'WhatsApp is not configured' };
    }
    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
    const body = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLanguage },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: code }],
          },
        ],
      },
    };
    try {
      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (response.ok) return { ok: true };
      // Meta error bodies hold an error code and message, never the code we sent.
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
      return {
        ok: false,
        reason: `WhatsApp request failed: ${error instanceof Error ? error.message : 'unknown'}`,
      };
    }
  }
}

/**
 * Placeholder until a Pakistani SMS gateway is chosen (D20). Always fails, with a reason that
 * says so plainly, so the hook returns an error rather than pretending the code went out.
 */
export class NotConfiguredSmsSender implements CodeSender {
  readonly name = 'sms-not-configured';

  send(): Promise<SendResult> {
    return Promise.resolve({ ok: false, reason: 'No SMS gateway is configured (SMS_PROVIDER)' });
  }
}

/** Picks the SMS fallback from SMS_PROVIDER. Only "none" exists until a gateway is chosen. */
export function smsSenderFor(provider: string | undefined): CodeSender {
  switch ((provider ?? 'none').toLowerCase()) {
    // Add a case here when a gateway is contracted, with its own class above.
    default:
      return new NotConfiguredSmsSender();
  }
}
