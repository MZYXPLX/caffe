import { assert, assertEquals } from 'jsr:@std/assert@1';

import {
  type Backend,
  type Env,
  handleAddCustomer,
  INVITE_TEMPLATE,
  type Invite,
  inviteText,
  type InviteSender,
  type RpcName,
  type RpcResult,
} from './handler.ts';

// Invented test values only.
const TOKEN = 'shift-token-test-0001';
const LINK = 'https://example.test/caffe';
const BRAND = 'Grove Coffee';
const NUMBER = '923001234567';
const E164 = `+${NUMBER}`;
const REQ1 = '0f0e0d0c-0b0a-4908-8706-050403020101';
const REQ2 = '0f0e0d0c-0b0a-4908-8706-050403020102';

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

const liveEnv = {
  INVITE_LINK_URL: LINK,
  SMS_DELIVERY_MODE: 'live',
  WHATSAPP_ACCESS_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: '100000000000001',
  WHATSAPP_TEMPLATE_LANGUAGE: 'en',
};

/** Same rule as private.pk_mobile, for the stand-in database. */
function pkMobile(raw: string): string | null {
  const match = raw.replace(/[\s().-]/g, '').match(/^(?:\+92|0092|92)?0?(3\d{9})$/);
  return match ? `+92${match[1]}` : null;
}

type Person = { id: string; app: boolean; staff: boolean };
type Result = Record<string, unknown>;

/**
 * Stands in for the database: the add-customer SQL functions' statuses, the request id repeat
 * and the daily invite claim, as the migration defines them. pgTAP tests the real ones.
 */
class FakeDatabase implements Backend {
  calls: string[] = [];
  people = new Map<string, Person>();
  results = new Map<string, Result>(); // request id -> stored result
  invites = new Map<string, { status: string; channel: string | null; visitId: string }>(); // number
  shiftLive = true;
  maxDrinks = 20;
  /** Someone else creates the account just before us, so ours fails. */
  accountRace = false;
  failInvited = false;

  rpc(name: RpcName, args: Record<string, unknown>): Promise<RpcResult> {
    this.calls.push(name);
    return Promise.resolve(this.run(name, args));
  }

  createPhoneUser(authPhone: string) {
    this.calls.push(`createPhoneUser:${authPhone}`);
    if (this.accountRace) {
      this.people.set(`+${authPhone}`, { id: crypto.randomUUID(), app: false, staff: false });
      return Promise.resolve({ ok: false as const, reason: 'phone_exists: Phone number already registered' });
    }
    this.people.set(`+${authPhone}`, { id: crypto.randomUUID(), app: false, staff: false });
    return Promise.resolve({ ok: true as const });
  }

  private refusal(phone: string | null, drinks: number): Result | null {
    if (!phone) return { status: 'invalid_phone' };
    const person = this.people.get(phone);
    if (person?.staff) return { status: 'staff_here' };
    if (person?.app) return { status: 'has_app' };
    if (drinks > this.maxDrinks) return { status: 'too_many_drinks', max_drinks: this.maxDrinks };
    return null;
  }

  private run(name: RpcName, args: Record<string, unknown>): RpcResult {
    if (name === 'staff_add_customer_invited') {
      if (this.failInvited) return { data: null, error: { code: '57014', message: 'timeout' } };
      for (const [requestId, result] of this.results) {
        if (result.visit_id !== args.p_visit_id) continue;
        const invite = [...this.invites.values()].find((i) => i.visitId === args.p_visit_id);
        if (!invite || invite.status !== 'sending') return { data: null, error: null };
        invite.status = args.p_sent ? 'sent' : 'failed';
        invite.channel = args.p_sent ? args.p_channel as string : null;
        const updated = { ...result, invite_sent: args.p_sent };
        this.results.set(requestId, updated);
        return { data: updated, error: null };
      }
      return { data: null, error: null };
    }

    if (!this.shiftLive) {
      return { data: null, error: { code: 'CF003', message: 'this shift has ended; unlock the counter again' } };
    }
    const requestId = args.p_request_id as string;
    const drinks = args.p_drinks as number;
    const stored = this.results.get(requestId);
    const phone = pkMobile(args.p_phone as string);

    if (name === 'staff_add_customer_check') {
      if (stored) return { data: { ...stored, repeat: true }, error: null };
      const refused = this.refusal(phone, drinks);
      if (refused) return { data: refused, error: null };
      return { data: { status: 'ok', user_id: this.people.get(phone!)?.id ?? null, phone }, error: null };
    }

    // staff_add_customer
    if (stored) return { data: { result: { ...stored, repeat: true }, invite_due: false }, error: null };
    if (phone && !this.people.has(phone)) {
      return { data: null, error: { code: 'P0002', message: 'no account for this number yet' } };
    }
    const refused = this.refusal(phone, drinks);
    if (refused) return { data: { result: refused, invite_due: false }, error: null };

    const visitId = crypto.randomUUID();
    const result: Result = {
      status: 'added',
      repeat: false,
      visit_id: visitId,
      customer: { phone },
      drinks,
      punches_added: drinks,
      card: { brand_name: BRAND, punches: drinks },
      xp_added: 10 * Math.min(drinks, 3) + 40,
      invite_sent: false,
    };
    this.results.set(requestId, result);
    const invite = this.invites.get(phone!);
    const due = !invite || invite.status === 'failed';
    if (due) this.invites.set(phone!, { status: 'sending', channel: null, visitId });
    return { data: { result, invite_due: due, brand_name: BRAND, phone }, error: null };
  }
}

class FakeSender implements InviteSender {
  sent: { to: string; invite: Invite }[] = [];
  constructor(readonly name: string, private readonly works = true) {}
  send(to: string, invite: Invite) {
    this.sent.push({ to, invite });
    return Promise.resolve(this.works ? { ok: true as const } : { ok: false as const, reason: `${this.name} is down` });
  }
}

function addRequest(body: unknown = {}): Request {
  const payload = typeof body === 'string'
    ? body
    : JSON.stringify({ shift_token: TOKEN, phone: '0300 1234567', drinks: 2, request_id: REQ1, ...body as object });
  return new Request('http://localhost/staff-add-customer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
  });
}

async function call(
  db: FakeDatabase,
  body: unknown = {},
  options: { env?: Record<string, string>; senders?: InviteSender[]; fetchFn?: typeof fetch } = {},
) {
  const log = recorder();
  const response = await handleAddCustomer(addRequest(body), {
    env: envOf(options.env ?? liveEnv),
    backend: db,
    senders: options.senders,
    fetchFn: options.fetchFn,
    logger: log.logger,
  });
  return { status: response.status, body: await response.json(), log: log.lines };
}

function noSecretsLogged(lines: Logged[]) {
  for (const { message } of lines) {
    assert(!message.includes(NUMBER), `full number leaked into log: ${message}`);
    assert(!message.includes(TOKEN), `shift token leaked into log: ${message}`);
  }
}

Deno.test('a new number: the account is made, the visit recorded and the invite sent', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp');
  const { status, body, log } = await call(db, {}, { senders: [whatsapp] });

  assertEquals(status, 200);
  assertEquals(body.status, 'added');
  assertEquals(body.customer, { phone: E164 });
  assertEquals(body.invite_sent, true);
  assertEquals(db.calls, [
    'staff_add_customer_check',
    `createPhoneUser:${NUMBER}`,
    'staff_add_customer',
    'staff_add_customer_invited',
  ]);
  assertEquals(whatsapp.sent, [{ to: E164, invite: { brandName: BRAND, link: LINK } }]);
  assertEquals(db.invites.get(E164)?.status, 'sent');
  noSecretsLogged(log);
});

Deno.test('an account without the app: no new account is made', async () => {
  const db = new FakeDatabase();
  db.people.set(E164, { id: 'u-1', app: false, staff: false });
  const { body } = await call(db, {}, { senders: [new FakeSender('whatsapp')] });
  assertEquals(body.status, 'added');
  assert(!db.calls.some((c) => c.startsWith('createPhoneUser')), 'no account should be created');
});

Deno.test('request id repeat: the first result again, and nothing made or sent twice', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp');
  const first = await call(db, {}, { senders: [whatsapp] });
  const callsAfterFirst = db.calls.length;
  const again = await call(db, {}, { senders: [whatsapp] });

  assertEquals(again.status, 200);
  assertEquals(again.body, { ...first.body, repeat: true });
  assertEquals(db.calls.slice(callsAfterFirst), ['staff_add_customer_check']);
  assertEquals(whatsapp.sent.length, 1);
});

Deno.test('has_app: refused before anything is made or sent', async () => {
  const db = new FakeDatabase();
  db.people.set(E164, { id: 'u-1', app: true, staff: false });
  const whatsapp = new FakeSender('whatsapp');
  const { status, body } = await call(db, {}, { senders: [whatsapp] });
  assertEquals(status, 200);
  assertEquals(body, { status: 'has_app' });
  assertEquals(db.calls, ['staff_add_customer_check']);
  assertEquals(whatsapp.sent.length, 0);
});

Deno.test('staff_here: refused before anything is made or sent', async () => {
  const db = new FakeDatabase();
  db.people.set(E164, { id: 'u-1', app: true, staff: true });
  const whatsapp = new FakeSender('whatsapp');
  const { body } = await call(db, {}, { senders: [whatsapp] });
  assertEquals(body, { status: 'staff_here' });
  assertEquals(db.calls, ['staff_add_customer_check']);
  assertEquals(whatsapp.sent.length, 0);
});

Deno.test('invalid_phone and too_many_drinks come back as they are', async () => {
  const db = new FakeDatabase();
  db.maxDrinks = 4;
  assertEquals((await call(db, { phone: '0300 12345' })).body, { status: 'invalid_phone' });
  assertEquals((await call(db, { drinks: 5 })).body, { status: 'too_many_drinks', max_drinks: 4 });
  assertEquals(db.calls, ['staff_add_customer_check', 'staff_add_customer_check']);
});

Deno.test('daily invite limit: a second add of the number that day sends nothing', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp');
  await call(db, {}, { senders: [whatsapp] });
  const second = await call(db, { request_id: REQ2, drinks: 1 }, { senders: [whatsapp] });

  assertEquals(second.body.status, 'added');
  assertEquals(second.body.repeat, false);
  assertEquals(second.body.invite_sent, false);
  assertEquals(whatsapp.sent.length, 1);
  assertEquals(db.calls.filter((c) => c === 'staff_add_customer_invited').length, 1);
});

Deno.test('send failure: the customer is still added, with invite_sent false', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp', false);
  const sms = new FakeSender('sms-test', false);
  const { status, body, log } = await call(db, {}, { senders: [whatsapp, sms] });

  assertEquals(status, 200);
  assertEquals(body.status, 'added');
  assertEquals(body.invite_sent, false);
  assertEquals([whatsapp.sent.length, sms.sent.length], [1, 1]);
  assertEquals(db.invites.get(E164)?.status, 'failed');
  assert(log.some((l) => l.level === 'error' && l.message.includes('every channel failed')));
  noSecretsLogged(log);
});

Deno.test('a failed invite frees the day: the next add tries again', async () => {
  const db = new FakeDatabase();
  await call(db, {}, { senders: [new FakeSender('whatsapp', false)] });
  const whatsapp = new FakeSender('whatsapp');
  const second = await call(db, { request_id: REQ2 }, { senders: [whatsapp] });
  assertEquals(second.body.invite_sent, true);
  assertEquals(whatsapp.sent.length, 1);
});

Deno.test('WhatsApp falls back to SMS', async () => {
  const db = new FakeDatabase();
  const sms = new FakeSender('sms-test');
  const { body } = await call(db, {}, { senders: [new FakeSender('whatsapp', false), sms] });
  assertEquals(body.invite_sent, true);
  assertEquals(sms.sent.length, 1);
  assertEquals(db.invites.get(E164)?.channel, 'sms-test');
});

Deno.test('the real senders: the caffe_card_invite template with the brand and the link', async () => {
  const db = new FakeDatabase();
  let url = '';
  let sent: Record<string, unknown> = {};
  const fetchFn = (input: string | URL | Request, init?: RequestInit) => {
    url = String(input);
    sent = JSON.parse(String(init?.body));
    return Promise.resolve(new Response('{"messages":[{"id":"wamid.test"}]}', { status: 200 }));
  };
  const { body } = await call(db, {}, { fetchFn: fetchFn as typeof fetch });

  assertEquals(body.invite_sent, true);
  assertEquals(url, 'https://graph.facebook.com/v23.0/100000000000001/messages');
  assertEquals(sent.to, NUMBER);
  assertEquals(sent.template, {
    name: INVITE_TEMPLATE,
    language: { code: 'en' },
    components: [{
      type: 'body',
      parameters: [{ type: 'text', text: BRAND }, { type: 'text', text: LINK }],
    }],
  });
});

Deno.test('the real senders: Meta down and no SMS gateway still adds the customer', async () => {
  const db = new FakeDatabase();
  const fetchFn = () =>
    Promise.resolve(new Response('{"error":{"code":131026,"message":"Undeliverable"}}', { status: 400 }));
  const { status, body, log } = await call(db, {}, { fetchFn: fetchFn as typeof fetch });
  assertEquals(status, 200);
  assertEquals(body.status, 'added');
  assertEquals(body.invite_sent, false);
  assert(log.some((l) => l.message.includes('No SMS gateway is configured')));
  noSecretsLogged(log);
});

Deno.test('no INVITE_LINK_URL: added, nothing sent, invite_sent false', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp');
  const { body } = await call(db, {}, { env: { ...liveEnv, INVITE_LINK_URL: '' }, senders: [whatsapp] });
  assertEquals(body.status, 'added');
  assertEquals(body.invite_sent, false);
  assertEquals(whatsapp.sent.length, 0);
  assertEquals(db.invites.get(E164)?.status, 'failed');
});

Deno.test('log mode: the invite is printed, not sent', async () => {
  const db = new FakeDatabase();
  const whatsapp = new FakeSender('whatsapp');
  const { body, log } = await call(db, {}, { env: { ...liveEnv, SMS_DELIVERY_MODE: 'log' }, senders: [whatsapp] });
  assertEquals(body.invite_sent, true);
  assertEquals(whatsapp.sent.length, 0);
  assert(log.some((l) => l.message.includes(inviteText({ brandName: BRAND, link: LINK }))));
  noSecretsLogged(log);
});

Deno.test('an ended shift: 401 CF003, and no account is made', async () => {
  const db = new FakeDatabase();
  db.shiftLive = false;
  const { status, body } = await call(db);
  assertEquals(status, 401);
  assertEquals(body.error.code, 'CF003');
  assertEquals(db.calls, ['staff_add_customer_check']);
});

Deno.test('someone made the account a moment earlier: the add still goes through', async () => {
  const db = new FakeDatabase();
  db.accountRace = true;
  const { status, body } = await call(db, {}, { senders: [new FakeSender('whatsapp')] });
  assertEquals(status, 200);
  assertEquals(body.status, 'added');
});

Deno.test('recording the invite fails: still added, with what the send did', async () => {
  const db = new FakeDatabase();
  db.failInvited = true;
  const { status, body } = await call(db, {}, { senders: [new FakeSender('whatsapp')] });
  assertEquals(status, 200);
  assertEquals(body.status, 'added');
  assertEquals(body.invite_sent, true);
});

Deno.test('malformed requests are refused before the database', async () => {
  const db = new FakeDatabase();
  for (const bad of [{ shift_token: '' }, { phone: 3001234567 }, { drinks: 0 }, { drinks: 1.5 }, {
    request_id: 'not-a-uuid',
  }]) {
    const { status, body } = await call(db, bad);
    assertEquals(status, 400, JSON.stringify(bad));
    assertEquals(body.error.code, 'bad_request');
  }
  assertEquals((await call(db, 'not json')).status, 400);
  const get = await handleAddCustomer(new Request('http://localhost/staff-add-customer'), {
    env: envOf(liveEnv),
    backend: db,
  });
  assertEquals(get.status, 405);
  assertEquals(db.calls, []);
});

Deno.test('the invite text has no exclamation marks or em dashes', () => {
  const text = inviteText({ brandName: BRAND, link: LINK });
  assertEquals(
    text,
    `Commotion: ${BRAND} gave you a punch card. Sign in to the Commotion app with this number to see it: ${LINK}`,
  );
  assert(!/[!—]/.test(text));
});
