// Delivery channels for sign-in codes. WhatsApp first, then an SMS provider (D20). The HTTP
// call to Meta and the SMS gateway choice live in ../_shared/messaging.ts.

import {
  type FetchLike,
  NotConfiguredSmsGateway,
  type SendResult,
  sendWhatsAppTemplate,
  smsGatewayFor,
  WHATSAPP_TIMEOUT_MS,
} from '../_shared/messaging.ts';

export { type FetchLike, type SendResult, WHATSAPP_TIMEOUT_MS };

/** One way to deliver a code. `to` is E.164 with the plus, for example +923001234567. */
export interface CodeSender {
  readonly name: string;
  send(to: string, code: string): Promise<SendResult>;
}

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
    private readonly timeoutMs: number = WHATSAPP_TIMEOUT_MS,
  ) {}

  send(to: string, code: string): Promise<SendResult> {
    const { accessToken, phoneNumberId, apiVersion, templateName, templateLanguage } = this.config;
    return sendWhatsAppTemplate(
      { accessToken, phoneNumberId, apiVersion },
      to,
      {
        name: templateName,
        language: templateLanguage,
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
      this.fetchFn,
      this.timeoutMs,
    );
  }
}

/**
 * Placeholder until a Pakistani SMS gateway is chosen (D20). Always fails, with a reason that
 * says so plainly, so the hook returns an error rather than pretending the code went out.
 */
export class NotConfiguredSmsSender implements CodeSender {
  readonly name = 'sms-not-configured';

  send(): Promise<SendResult> {
    return new NotConfiguredSmsGateway().sendText();
  }
}

/** The SMS fallback for codes, from SMS_PROVIDER (see smsGatewayFor). */
export function smsSenderFor(provider: string | undefined): CodeSender {
  const gateway = smsGatewayFor(provider);
  if (gateway instanceof NotConfiguredSmsGateway) return new NotConfiguredSmsSender();
  return {
    name: gateway.name,
    send: (to, code) => gateway.sendText(to, `${code} is your Commotion code. Do not share it.`),
  };
}
