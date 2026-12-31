// Paid events, from the server (docs/contracts/paid-events.md). The rules, the times and every state
// are the server's. The account to pay to is read for the pay screen only and goes nowhere else.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  EventPayments,
  HostPayment,
  MyPayment,
  PaymentAnswer,
  PaymentResult,
  PaymentsSource,
  PayDetails,
  PriceTerms,
  ProofPicture,
  Refund,
} from '../types/payments';
import { refusal, type EventJson } from './eventLife';
import { eventPaymentOf, type EventPaymentJson, type PriceJson } from './eventPrice';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AnswerJson = Omit<PaymentAnswer, 'by'> & { by?: string | null };
type RefundJson = { state: Refund['state']; why?: Refund['why']; marked_at?: string | null };
type SharedJson = EventPaymentJson & {
  refund_rule: PriceJson['refund_rule'];
  refund_text: string;
  changed: boolean;
  proof: string | null;
  proof_at: string | null;
  answers: AnswerJson[] | null;
  ended: MyPayment['ended'];
  refund: RefundJson | null;
};
type MyPaymentJson = SharedJson & {
  event_id: string;
  details: PayDetails | null;
  taking: boolean;
  event?: { id: string; title: string; day: string };
};
type HostPaymentJson = SharedJson & {
  person: { id: string | null; name: string | null; picture: string | null } | null;
  hold: HostPayment['hold'];
  old_proof: string | null;
  checked_in: boolean;
};
type ListJson = {
  event: { id: string; title: string; starts_at: string; status: string };
  terms: (PriceJson & PayDetails & { set_by: string | null; set_at: string }) | null;
  counts: { holding: number; waiting: number; received: number; refunds_owed: number };
  payments: HostPaymentJson[];
  walk_ins: { name: string | null; at: string; checked_in: boolean }[];
};

const refundOf = (refund: RefundJson | null): Refund | null =>
  refund && {
    state: refund.state,
    why: refund.why ?? null,
    markedAt: refund.marked_at ?? null,
  };
const answersOf = (answers: AnswerJson[] | null): PaymentAnswer[] =>
  (answers ?? []).map(({ received, reason, note, by, at }) => ({
    received,
    reason: reason ?? null,
    note: note ?? '',
    ...(by ? { by } : {}),
    at,
  }));

const PROOFS = 'payment-proofs';
/** A link is made again before it runs out, and is good for no longer than a look at the screen. */
const LINK_SECONDS = 300;

type Me = { db: TypedSupabaseClient; userId: string };

/** What one of our edge functions said, or null where nothing of ours answered. */
export async function functionRefusal(
  error: unknown,
): Promise<{ status: number; reason: string } | null> {
  const { context } = error as {
    context?: { status?: number; json?: () => Promise<unknown> };
  };
  if (!context?.status) return null;
  const body = (await context.json?.().catch(() => null)) as {
    code?: string;
    details?: string | null;
  } | null;
  if (context.status === 401) return { status: 401, reason: 'signed_out' };
  if (context.status === 413) return { status: 413, reason: 'too_big' };
  if (context.status === 415) return { status: 415, reason: 'not_a_picture' };
  // The picture itself: 'square' or 'small'.
  if (context.status === 422) return { status: 422, reason: body?.details ?? 'not_a_picture' };
  return {
    status: context.status,
    reason: body?.code ? refusal(body).reason : 'not_saved',
  };
}

export function livePayments({
  client,
  signedInUser,
  changed,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Every screen that shows an event reads again. */
  changed: () => void;
}): PaymentsSource {
  const links = new Map<string, { uri: string; until: number }>();

  async function me(): Promise<Me | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  /** Links to these pictures, in one request; one that cannot be read has none. */
  async function pictures(db: TypedSupabaseClient, paths: (string | null)[]) {
    const asked = [...new Set(paths)].filter(
      (path): path is string => path !== null && (links.get(path)?.until ?? 0) < Date.now(),
    );
    if (asked.length > 0) {
      const { data } = await db.storage.from(PROOFS).createSignedUrls(asked, LINK_SECONDS);
      const until = Date.now() + (LINK_SECONDS - 30) * 1000;
      for (const one of data ?? []) {
        if (one.path && one.signedUrl) links.set(one.path, { uri: one.signedUrl, until });
      }
    }
    return (path: string | null): ProofPicture | null =>
      path === null ? null : { uri: links.get(path)?.uri ?? null };
  }

  /** A write as the signed-in person. After an answer of the server the screens read again. */
  async function write<R extends PaymentResult>(
    run: (me: Me) => Promise<R>,
  ): Promise<R | { ok: false; reason: string }> {
    try {
      const who = await me();
      if (!who) return { ok: false, reason: 'signed_out' };
      const result = await run(who);
      const said: PaymentResult = result;
      if (said.ok || said.reason !== 'not_saved') changed();
      return result;
    } catch {
      return { ok: false, reason: 'not_saved' };
    }
  }

  const termsArgs = (terms: PriceTerms) => ({
    p_price: terms.rs,
    p_refund_rule: terms.refundRule,
    p_refund_text: terms.refundText,
    p_method: terms.details.method,
    p_account_name: terms.details.name,
    p_account_number: terms.details.number,
    ...(terms.details.bank ? { p_bank: terms.details.bank } : {}),
  });

  return {
    invented: false,

    async mine(eventId) {
      const who = await me();
      if (!who || !UUID.test(eventId)) return null;
      const { db } = who;
      const [mine, page] = await Promise.all([
        db.rpc('my_payment', { p_event_id: eventId }),
        db.rpc('event_page', { p_event_id: eventId }),
      ]);
      for (const read of [mine, page]) if (read.error) throw read.error;
      const json = mine.data as MyPaymentJson | null;
      if (!json) return null;
      const event = page.data as EventJson | null;
      let about: MyPayment['event'] | null = event && {
        title: event.title,
        startsAt: event.starts_at ?? null,
        endsAt: event.ends_at ?? null,
        day: event.day,
      };
      if (!about) {
        // The person may not see the event any more, and a refund may still be open.
        const all = await db.rpc('my_payments');
        const named = (all.data as MyPaymentJson[] | null)?.find((p) => p.id === json.id)?.event;
        about = {
          title: named?.title ?? 'An event',
          startsAt: null,
          endsAt: null,
          day: named?.day ?? null,
        };
      }
      const picture = await pictures(db, [json.proof]);
      return {
        ...eventPaymentOf(json)!,
        eventId,
        refundRule: json.refund_rule,
        refundText: json.refund_text,
        details: json.details,
        taking: json.taking,
        changed: json.changed,
        proof: picture(json.proof),
        proofAt: json.proof_at,
        answers: answersOf(json.answers),
        ended: json.ended,
        refund: refundOf(json.refund),
        event: about,
      };
    },

    sendProof: (eventId, { bytes }) =>
      write(async ({ db }) => {
        if (!bytes) return { ok: false, reason: 'not_a_picture' };
        const { error } = await db.functions.invoke(
          `payment-proof?event=${encodeURIComponent(eventId)}`,
          { body: bytes.slice().buffer, headers: { 'Content-Type': 'image/jpeg' } },
        );
        if (!error) return { ok: true };
        const said = await functionRefusal(error);
        // No answer, or the server's own trouble: it may have arrived. Reading again says which.
        if (!said || said.reason === 'not_saved') changed();
        return { ok: false, reason: said?.reason ?? 'not_saved' };
      }),

    confirmRefund: (paymentId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('confirm_refund', { p_payment_id: paymentId });
        return error ? refusal(error) : { ok: true };
      }),

    report: (paymentId, problem, note) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('report_payment', {
          p_payment_id: paymentId,
          p_problem: problem,
          p_note: note,
        });
        return error ? refusal(error) : { ok: true };
      }),

    async mayCharge() {
      const who = await me();
      if (!who) return false;
      const { data, error } = await who.db.rpc('may_set_prices');
      if (error) throw error;
      return data === true;
    },

    setPrice: (eventId, terms, wholeRun) =>
      write(async ({ db }) => {
        const { data, error } = await db.rpc('set_event_price', {
          p_event_id: eventId,
          ...termsArgs(terms),
          p_whole_run: wholeRun,
        });
        if (error) return refusal(error);
        return { ok: true, held: (data as { held: number }).held };
      }),

    clearPrice: (eventId, wholeRun) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('clear_event_price', {
          p_event_id: eventId,
          p_whole_run: wholeRun,
        });
        return error ? refusal(error) : { ok: true };
      }),

    async list(eventId): Promise<EventPayments | null> {
      const who = await me();
      if (!who || !UUID.test(eventId)) return null;
      const { data, error } = await who.db.rpc('event_payments', { p_event_id: eventId });
      // Not theirs: as for no such event.
      if (error?.code === '42501' || error?.code === 'P0002') return null;
      if (error) throw error;
      const json = data as ListJson | null;
      if (!json) return null;
      const picture = await pictures(
        who.db,
        json.payments.flatMap((p) => [p.proof, p.old_proof]),
      );
      const { terms } = json;
      return {
        event: {
          id: json.event.id,
          title: json.event.title,
          startsAt: json.event.starts_at,
          status: json.event.status,
        },
        terms: terms && {
          rs: terms.rs,
          refundRule: terms.refund_rule,
          refundText: terms.refund_text,
          details: {
            method: terms.method,
            bank: terms.bank,
            name: terms.name,
            number: terms.number,
          },
          taking: terms.taking,
          setBy: terms.set_by ?? 'An organiser',
          setAt: terms.set_at,
        },
        counts: {
          holding: json.counts.holding,
          waiting: json.counts.waiting,
          received: json.counts.received,
          refundsOwed: json.counts.refunds_owed,
        },
        payments: json.payments.map((p) => ({
          ...eventPaymentOf(p)!,
          person: p.person,
          hold: p.hold,
          proof: picture(p.proof),
          proofAt: p.proof_at,
          oldProof: picture(p.old_proof),
          answers: answersOf(p.answers),
          ended: p.ended,
          refund: refundOf(p.refund),
          refundRule: p.refund_rule,
          changed: p.changed,
          checkedIn: p.checked_in,
        })),
        walkIns: json.walk_ins.map((w) => ({
          name: w.name,
          at: w.at,
          checkedIn: w.checked_in,
        })),
      };
    },

    async waiting() {
      const who = await me();
      if (!who) return null;
      const { data, error } = await who.db.rpc('payments_to_answer');
      if (error) throw error;
      return (
        data as {
          event_id: string;
          community_id: string;
          waiting: number;
          refunds_owed: number;
        }[]
      ).map((row) => ({
        eventId: row.event_id,
        communityId: row.community_id,
        waiting: row.waiting,
        refundsOwed: row.refunds_owed,
      }));
    },

    answer: (paymentId, answer) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('answer_payment', {
          p_payment_id: paymentId,
          p_received: answer.received,
          ...(answer.received ? {} : { p_reason: answer.reason, p_note: answer.note }),
        });
        return error ? refusal(error) : { ok: true };
      }),

    markRefunded: (paymentId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('mark_refunded', { p_payment_id: paymentId });
        return error ? refusal(error) : { ok: true };
      }),
  };
}
