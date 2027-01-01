// Paid events on the server's functions (D127): what is asked, how each answer is read, and that the
// account to pay to is asked for by the pay screen only.
import { buttonOf, refusal } from '../src/data/live/eventLife';
import { eventPaymentOf, holdTimeOf, priceOf } from '../src/data/live/eventPrice';
import { livePayments } from '../src/data/live/payments';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const EVENT = '77777777-1111-4111-8111-111111111111';
const PAYMENT = '88888888-1111-4111-8111-111111111111';

type Answer = { data: unknown; error: unknown };
let answers: Record<string, Answer>;
const rpc = jest.fn(async (name: string, _args?: object) => answers[name] ?? ok(null));
const invoke = jest.fn(
  async (_name: string, _options: { body: ArrayBuffer; headers: object }): Promise<Answer> =>
    ok({ id: PAYMENT, state: 'sent' }),
);
const createSignedUrls = jest.fn(async (paths: string[], _seconds: number) =>
  ok(paths.map((path) => ({ path, signedUrl: `https://files.example/${path}`, error: null }))),
);
const from = jest.fn((_bucket: string) => ({ createSignedUrls }));
const ok = (data: unknown): Answer => ({ data, error: null });
const no = (code: string, details: string | null = null): Answer => ({
  data: null,
  error: { code, details, message: 'refused' },
});
const db = { rpc, functions: { invoke }, storage: { from } } as unknown as TypedSupabaseClient;
const changed = jest.fn();
let me: string | null;
const payments = () => livePayments({ client: () => db, signedInUser: async () => me, changed });
/** What supabase-js gives when the function answered with an error. */
const failed = (status: number, body: object | null) => ({
  data: null,
  error: { name: 'FunctionsHttpError', context: { status, json: async () => body } },
});

const inHours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const myPayment = {
  id: PAYMENT,
  event_id: EVENT,
  state: 'holding',
  place: 'held',
  until: '2026-10-29T16:20:00Z',
  now: '2026-10-29T16:10:00Z',
  rs: 1500,
  refund_rule: 'until_24h',
  refund_text: '',
  details: { method: 'jazzcash', bank: null, name: 'Sana Example', number: '03000000000' },
  taking: true,
  changed: false,
  proof: null,
  proof_at: null,
  answers: [],
  ended: null,
  refund: null,
};
const page = {
  id: EVENT,
  title: 'First chapters',
  day: '2026-10-31',
  starts_at: inHours(48),
  ends_at: inHours(50),
};
const terms = {
  rs: 1500,
  refundRule: 'none' as const,
  refundText: '',
  details: { method: 'bank' as const, bank: 'Example Bank', name: 'Sana Example', number: 'PK00' },
};

beforeEach(() => {
  jest.clearAllMocks();
  me = '11111111-1111-4111-8111-111111111111';
  answers = { my_payment: ok(myPayment), event_page: ok(page) };
});

describe('an event with a price', () => {
  it('has its price, the person’s payment, and what is left of their time', () => {
    const left = holdTimeOf({ until: myPayment.until, now: myPayment.now }).deadline! - Date.now();
    // Ten minutes by the server's clock, whatever this phone's says.
    expect(Math.abs(left - 600_000)).toBeLessThan(1500);
    expect(
      priceOf({ rs: 500, refund_rule: 'none', refund_text: 'Ask us.', taking: false }),
    ).toEqual({ rs: 500, refundRule: 'none', refundText: 'Ask us.', taking: false });
    expect(priceOf(undefined)).toBeNull();
    expect(eventPaymentOf(null)).toBeNull();
    expect(
      eventPaymentOf({ id: PAYMENT, state: 'sent', place: 'held', until: null, rs: 500 }),
    ).toMatchObject({ state: 'sent', until: null, deadline: null });
    expect(buttonOf({ kind: 'pay', until: myPayment.until, now: myPayment.now })).toMatchObject({
      kind: 'pay',
      until: myPayment.until,
    });
    expect(buttonOf({ kind: 'paymentSent' })).toEqual({ kind: 'paymentSent' });
  });

  it('says why no place can be taken', () => {
    const reasons = { CF192: 'hold_limit', CF193: 'stopped', CF194: 'paused' };
    for (const [code, reason] of Object.entries({ ...reasons, CF198: 'too_many_held' })) {
      expect(refusal({ code, details: null })).toMatchObject({ ok: false, reason });
    }
  });
});

describe('the person’s payment', () => {
  it('is read with the event it is for', async () => {
    expect(await payments().mine(EVENT)).toMatchObject({
      id: PAYMENT,
      state: 'holding',
      details: { number: '03000000000' },
      proof: null,
      event: { title: 'First chapters', startsAt: page.starts_at },
    });
    expect(rpc).toHaveBeenCalledWith('my_payment', { p_event_id: EVENT });
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it('keeps its title when the event is not theirs to see any more', async () => {
    answers.event_page = ok(null);
    answers.my_payments = ok([
      { ...myPayment, event: { id: EVENT, title: 'First chapters', day: '2026-10-31' } },
    ]);
    expect((await payments().mine(EVENT))?.event).toEqual({
      title: 'First chapters',
      startsAt: null,
      endsAt: null,
      day: '2026-10-31',
    });
  });

  it('is nothing without one, signed out, or for a link that is no event', async () => {
    answers.my_payment = ok(null);
    expect(await payments().mine(EVENT)).toBeNull();
    expect(await payments().mine('book-swap')).toBeNull();
    me = null;
    expect(await payments().mine(EVENT)).toBeNull();
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('is an error when it could not be read, never "no payment"', async () => {
    answers.my_payment = no('08006');
    await expect(payments().mine(EVENT)).rejects.toMatchObject({ code: '08006' });
  });

  it('shows the picture through a link that runs out, made once', async () => {
    answers.my_payment = ok({ ...myPayment, state: 'sent', proof: 'e/p.jpg' });
    const source = payments();
    expect((await source.mine(EVENT))?.proof).toEqual({ uri: 'https://files.example/e/p.jpg' });
    await source.mine(EVENT);
    expect(from).toHaveBeenCalledWith('payment-proofs');
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrls.mock.calls[0]![1]).toBeLessThanOrEqual(300);
  });
});

describe('sending the screenshot', () => {
  const picture = { uri: null, bytes: new Uint8Array([255, 216, 1, 2]) };

  it('sends the picture itself, as a JPEG, for this event', async () => {
    expect(await payments().sendProof(EVENT, picture)).toEqual({ ok: true });
    const [name, options] = invoke.mock.calls[0]!;
    expect(name).toBe(`payment-proof?event=${EVENT}`);
    expect(new Uint8Array(options.body)).toEqual(picture.bytes);
    expect(options.headers).toEqual({ 'Content-Type': 'image/jpeg' });
    expect(changed).toHaveBeenCalled();
  });

  it.each([
    [400, { error: 'late', code: 'CF195', details: 'no_hold' }, 'no_hold'],
    [413, null, 'too_big'],
    [415, null, 'not_a_picture'],
    [401, null, 'signed_out'],
    [500, null, 'not_saved'],
  ])('%s is said in words', async (status, body, reason) => {
    invoke.mockResolvedValueOnce(failed(status, body));
    expect(await payments().sendProof(EVENT, picture)).toEqual({ ok: false, reason });
    // The place may be gone, or the picture may be there: the screen reads again.
    expect(changed).toHaveBeenCalled();
  });

  it('never sends without a picture', async () => {
    expect(await payments().sendProof(EVENT, { uri: null, bytes: null })).toMatchObject({
      reason: 'not_a_picture',
    });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('the organisers', () => {
  const row = {
    ...myPayment,
    details: undefined,
    state: 'sent',
    person: { id: 'u', name: 'Sana', picture: null },
    hold: 'tap',
    held_at: inHours(-2),
    proof: 'e/p.jpg',
    proof_at: inHours(-1),
    old_proof: null,
    checked_in: false,
  };
  const list = {
    event: { id: EVENT, title: 'First chapters', starts_at: inHours(48), status: 'confirmed' },
    terms: null,
    counts: { holding: 0, waiting: 1, received: 1, refunds_owed: 0 },
    payments: [
      row,
      // Deleted: no name, no picture, and the payment stays.
      { ...row, id: 'gone', state: 'received', person: null, proof: null, answers: null },
    ],
    walk_ins: [{ name: null, picture: null, at: inHours(-1), checked_in: true }],
  };

  it('read who sent what, also without a name or a picture', async () => {
    answers.event_payments = ok(list);
    const read = await payments().list(EVENT);
    expect(read?.payments).toMatchObject([
      { person: { name: 'Sana' }, proof: { uri: 'https://files.example/e/p.jpg' } },
      { person: null, proof: null, state: 'received', answers: [] },
    ]);
    expect(read?.walkIns).toMatchObject([{ name: null }]);
    expect(read?.terms).toBeNull();
  });

  it('read "Guest with a ticket" of somebody they do not see, and ask for no picture of theirs', async () => {
    const person = { id: null, name: 'Guest with a ticket', picture: null };
    answers.event_payments = ok({ ...list, payments: [{ ...row, person }] });
    expect((await payments().list(EVENT))?.payments).toMatchObject([
      { person, checkedIn: false, state: 'sent', proof: { uri: 'https://files.example/e/p.jpg' } },
    ]);
  });

  it('are told nothing of an event that is not theirs', async () => {
    answers.event_payments = no('42501', 'not_organiser');
    expect(await payments().list(EVENT)).toBeNull();
  });

  it('answer, refund and set a price with the arguments the server has', async () => {
    const source = payments();
    await source.answer(PAYMENT, { received: true });
    await source.answer(PAYMENT, { received: false, reason: 'other', note: 'Half of it.' });
    await source.markRefunded(PAYMENT);
    answers.set_event_price = ok({ events: 1, held: 3 });
    expect(await source.setPrice(EVENT, terms, true)).toEqual({ ok: true, held: 3 });
    await source.clearPrice(EVENT, false);
    expect(rpc.mock.calls).toEqual([
      ['answer_payment', { p_payment_id: PAYMENT, p_received: true }],
      [
        'answer_payment',
        { p_payment_id: PAYMENT, p_received: false, p_reason: 'other', p_note: 'Half of it.' },
      ],
      ['mark_refunded', { p_payment_id: PAYMENT }],
      [
        'set_event_price',
        {
          p_event_id: EVENT,
          p_price: 1500,
          p_refund_rule: 'none',
          p_refund_text: '',
          p_method: 'bank',
          p_account_name: 'Sana Example',
          p_account_number: 'PK00',
          p_bank: 'Example Bank',
          p_whole_run: true,
        },
      ],
      ['clear_event_price', { p_event_id: EVENT, p_whole_run: false }],
    ]);
  });

  it('read a refusal by its word, and a lost connection as not saved', async () => {
    answers.set_event_price = no('CF190', 'not_approved');
    expect(await payments().setPrice(EVENT, terms, false)).toMatchObject({
      ok: false,
      reason: 'not_approved',
    });
    answers.set_event_price = no('22023', 'account_number');
    expect(await payments().setPrice(EVENT, terms, false)).toMatchObject({
      reason: 'account_number',
    });
    // The word filter, on the refund words and on the note with "Not received".
    answers.set_event_price = no('CF073', 'words');
    expect(await payments().setPrice(EVENT, terms, false)).toMatchObject({ reason: 'words' });
    answers.answer_payment = no('CF073', 'words');
    expect(
      await payments().answer(PAYMENT, { received: false, reason: 'other', note: 'A note.' }),
    ).toMatchObject({ reason: 'words' });
    rpc.mockRejectedValueOnce(new Error('offline'));
    expect(await payments().markRefunded(PAYMENT)).toEqual({ ok: false, reason: 'not_saved' });
  });
});
