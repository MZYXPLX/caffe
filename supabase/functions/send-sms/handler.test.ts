import { assert, assertEquals, assertRejects, assertStringIncludes } from 'jsr:@std/assert@1';

import { handleSendSms, maskPhone, type Env } from './handler.ts';
import {
  NotConfiguredSmsSender,
  type CodeSender,
  WHATSAPP_TIMEOUT_MS,
  WhatsAppSender,
} from './providers.ts';
import { sign, SignatureError, verifySignature } from './signature.ts';

// Invented test values only.
const SECRET = `v1,whsec_${btoa('caffe-test-hook-secret-32-bytes!')}`;
const PHONE = '923000000009';
const CODE = '482913';
const NOW = 1_800_000_000_000;

type Logged = { level: 'info' | 'error'; message: string };

function recorder() {
  const lines: Logged[] = [];
  return {
    lines,
    logger: {
      info: (message: string) => lines.push({ level: 'info', message }),
      error: (message: string) => lines.push({ level: 'error', message }),
    },
  };
}

function envOf(values: Record<string, string>): Env {
  return (name) => values[name];
}

const baseEnv = {
  SEND_SMS_HOOK_SECRET: SECRET,
  WHATSAPP_ACCESS_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: '100000000000001',
  WHATSAPP_TEMPLATE_NAME: 'caffe_sign_in_code',
  WHATSAPP_TEMPLATE_LANGUAGE: 'en',
};

async function signedRequest(
  body = JSON.stringify({ user: { id: 'u1', phone: PHONE }, sms: { otp: CODE } }),
  secret = SECRET,
  timestampSeconds = Math.floor(NOW / 1000),
): Promise<Request> {
  const id = 'msg_test_1';
  return new Request('http://localhost/send-sms', {
    method: 'POST',
    headers: {
      'webhook-id': id,
      'webhook-timestamp': String(timestampSeconds),
      'webhook-signature': await sign(secret, id, timestampSeconds, body),
      'content-type': 'application/json',
    },
    body,
  });
}

function noCodeOrFullPhone(lines: Logged[]) {
  for (const { message } of lines) {
    assert(!message.includes(CODE), `code leaked into log: ${message}`);
    assert(!message.includes(PHONE), `full phone leaked into log: ${message}`);
  }
}

Deno.test('maskPhone keeps the country prefix and last two digits', () => {
  assertEquals(maskPhone('+923001234567'), '+92300*****67');
  assertEquals(maskPhone('923001234567'), '+92300*****67');
  assertEquals(maskPhone('12'), '***');
});

Deno.test('signature: a correct signature passes', async () => {
  const body = '{"a":1}';
  const ts = Math.floor(NOW / 1000);
  const headers = new Headers({
    'webhook-id': 'id1',
    'webhook-timestamp': String(ts),
    'webhook-signature': await sign(SECRET, 'id1', ts, body),
  });
  await verifySignature(SECRET, headers, body, ts);
});

Deno.test('signature: tampered body, wrong secret, old timestamp and missing headers fail', async () => {
  const ts = Math.floor(NOW / 1000);
  const good = await sign(SECRET, 'id1', ts, '{"a":1}');
  const headers = (signature: string, timestamp = ts) =>
    new Headers({
      'webhook-id': 'id1',
      'webhook-timestamp': String(timestamp),
      'webhook-signature': signature,
    });

  await assertRejects(() => verifySignature(SECRET, headers(good), '{"a":2}', ts), SignatureError);
  const otherSecret = `v1,whsec_${btoa('another-secret-another-secret!!!')}`;
  await assertRejects(
    () => verifySignature(otherSecret, headers(good), '{"a":1}', ts),
    SignatureError,
  );
  await assertRejects(
    () => verifySignature(SECRET, headers(good), '{"a":1}', ts + 3600),
    SignatureError,
  );
  await assertRejects(() => verifySignature(SECRET, new Headers(), '{"a":1}', ts), SignatureError);
});

Deno.test('hook: unsigned request is rejected with 401 and nothing is sent', async () => {
  const { lines, logger } = recorder();
  let sent = 0;
  const sender: CodeSender = {
    name: 'spy',
    send: () => {
      sent++;
      return Promise.resolve({ ok: true });
    },
  };
  const request = new Request('http://localhost/send-sms', {
    method: 'POST',
    body: JSON.stringify({ user: { phone: PHONE }, sms: { otp: CODE } }),
  });
  const response = await handleSendSms(request, {
    env: envOf(baseEnv),
    logger,
    now: () => NOW,
    senders: [sender],
  });
  assertEquals(response.status, 401);
  assertEquals(sent, 0);
  noCodeOrFullPhone(lines);
});

Deno.test('hook: missing secret refuses every request', async () => {
  const { logger } = recorder();
  const response = await handleSendSms(await signedRequest(), {
    env: envOf({}),
    logger,
    now: () => NOW,
  });
  assertEquals(response.status, 500);
});

Deno.test('hook: WhatsApp success sends the template with the code twice', async () => {
  const { lines, logger } = recorder();
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchFn = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(
      new Response(JSON.stringify({ messages: [{ id: 'wamid.test' }] }), { status: 200 }),
    );
  };
  const response = await handleSendSms(await signedRequest(), {
    env: envOf(baseEnv),
    fetchFn,
    logger,
    now: () => NOW,
  });
  assertEquals(response.status, 200);
  assertEquals(await response.text(), '{}');
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, 'https://graph.facebook.com/v23.0/100000000000001/messages');
  const sentBody = JSON.parse(String(calls[0].init?.body));
  assertEquals(sentBody.to, PHONE);
  assertEquals(sentBody.template.name, 'caffe_sign_in_code');
  assertEquals(sentBody.template.language.code, 'en');
  assertEquals(sentBody.template.components[0].parameters[0].text, CODE);
  assertEquals(sentBody.template.components[1].sub_type, 'url');
  assertEquals(sentBody.template.components[1].parameters[0].text, CODE);
  assertEquals(
    (calls[0].init?.headers as Record<string, string>).Authorization,
    'Bearer test-token',
  );
  assertStringIncludes(lines.at(-1)!.message, 'by whatsapp');
  noCodeOrFullPhone(lines);
});

Deno.test('hook: WhatsApp failure falls back to SMS', async () => {
  const { lines, logger } = recorder();
  const smsSent: string[] = [];
  const fakeSms: CodeSender = {
    name: 'sms-fake',
    send: (to, code) => {
      smsSent.push(`${to}:${code}`);
      return Promise.resolve({ ok: true });
    },
  };
  const failingFetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ error: { code: 131030, message: 'Recipient not allowed' } }), {
        status: 400,
      }),
    );
  const whatsapp = new WhatsAppSender(
    {
      accessToken: 't',
      phoneNumberId: '1',
      templateName: 'caffe_sign_in_code',
      templateLanguage: 'en',
      apiVersion: 'v23.0',
    },
    failingFetch,
  );
  const response = await handleSendSms(await signedRequest(), {
    env: envOf(baseEnv),
    logger,
    now: () => NOW,
    senders: [whatsapp, fakeSms],
  });
  assertEquals(response.status, 200);
  assertEquals(smsSent, [`+${PHONE}:${CODE}`]);
  assert(lines.some((l) => l.level === 'error' && l.message.includes('whatsapp failed')));
  assert(lines.some((l) => l.message.includes('by sms-fake')));
  noCodeOrFullPhone(lines);
});

Deno.test('hook: both channels failing returns an error the app can show', async () => {
  const { lines, logger } = recorder();
  const throwingFetch = () => Promise.reject(new Error('network down'));
  const response = await handleSendSms(await signedRequest(), {
    env: envOf({ ...baseEnv, SMS_PROVIDER: 'none' }),
    fetchFn: throwingFetch,
    logger,
    now: () => NOW,
  });
  assertEquals(response.status, 503);
  const json = await response.json();
  assertEquals(json.error.http_code, 503);
  assert(lines.some((l) => l.message.includes('sms-not-configured failed')));
  assert(lines.some((l) => l.message.includes('every channel failed')));
  noCodeOrFullPhone(lines);
});

Deno.test('hook: log mode prints the code and sends nothing', async () => {
  const { lines, logger } = recorder();
  let fetched = 0;
  const response = await handleSendSms(await signedRequest(), {
    env: envOf({ ...baseEnv, SMS_DELIVERY_MODE: 'log' }),
    fetchFn: () => {
      fetched++;
      return Promise.resolve(new Response('{}'));
    },
    logger,
    now: () => NOW,
  });
  assertEquals(response.status, 200);
  assertEquals(fetched, 0);
  assertEquals(lines.length, 1);
  assertStringIncludes(lines[0].message, CODE);
  assertStringIncludes(lines[0].message, '+92300*****09');
  assert(!lines[0].message.includes(PHONE));
});

Deno.test('the placeholder SMS provider fails clearly', async () => {
  const result = await new NotConfiguredSmsSender().send();
  assertEquals(result.ok, false);
  if (!result.ok) assertStringIncludes(result.reason, 'No SMS gateway is configured');
});

Deno.test('hook: a hanging WhatsApp request times out and falls back to SMS', async () => {
  const { lines, logger } = recorder();
  const smsSent: string[] = [];
  const fakeSms: CodeSender = {
    name: 'sms-fake',
    send: (to) => {
      smsSent.push(to);
      return Promise.resolve({ ok: true });
    },
  };
  // Never answers; only the abort signal ends it, as with a real fetch.
  const hangingFetch = (_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(new DOMException('The signal has been aborted', 'AbortError')),
      );
    });
  const whatsapp = new WhatsAppSender(
    {
      accessToken: 't',
      phoneNumberId: '1',
      templateName: 'caffe_sign_in_code',
      templateLanguage: 'en',
      apiVersion: 'v23.0',
    },
    hangingFetch,
    50,
  );
  const started = Date.now();
  const response = await handleSendSms(await signedRequest(), {
    env: envOf(baseEnv),
    logger,
    now: () => NOW,
    senders: [whatsapp, fakeSms],
  });
  assertEquals(response.status, 200);
  assert(Date.now() - started < 2000, 'gave up on WhatsApp quickly');
  assertEquals(smsSent, [`+${PHONE}`]);
  assert(lines.some((l) => l.message.includes('whatsapp failed') && l.message.includes('did not answer')));
  assert(lines.some((l) => l.message.includes('by sms-fake')));
  noCodeOrFullPhone(lines);
});

Deno.test('WhatsApp waits 3 seconds by default', () => {
  assertEquals(WHATSAPP_TIMEOUT_MS, 3000);
});

Deno.test('phone codes switched off: nothing is sent, also when the switch cannot be read', async () => {
  for (const phoneCodesOn of [() => Promise.resolve(false), () => Promise.reject(new Error('offline'))]) {
    const { lines, logger } = recorder();
    const sent: string[] = [];
    const senders: CodeSender[] = [{ name: 'fake', send: (to) => (sent.push(to), Promise.resolve({ ok: true })) }];
    const response = await handleSendSms(await signedRequest(), {
      env: envOf(baseEnv),
      logger,
      now: () => NOW,
      senders,
      phoneCodesOn,
    });
    assertEquals(response.status, 403);
    assertEquals((await response.json()).error.message, 'phone_off');
    assertEquals(sent, []);
    assert(!lines.some((line) => line.message.includes(CODE)));
  }
  const senders: CodeSender[] = [{ name: 'fake', send: () => Promise.resolve({ ok: true }) }];
  const on = await handleSendSms(await signedRequest(), {
    env: envOf(baseEnv),
    logger: recorder().logger,
    now: () => NOW,
    senders,
    phoneCodesOn: () => Promise.resolve(true),
  });
  assertEquals(on.status, 200);
});
