// Paid events in the simulated world (D127), for the data source, and what the preview page's
// organisers say. Pictures stay beside the world, for as long as the app runs: none is saved.
import type { NotReceivedReason, PaymentsSource } from '../types/payments';
import { worldNow } from './counter';
import {
  answerPayment,
  clearPrice,
  confirmRefund,
  eventPaymentsOf,
  markRefunded,
  myPaymentOf,
  paymentsWaitingOf,
  reportPayment,
  sendProof,
  setPrice,
  settled,
} from './rules/payments';
import { doorNotices } from './rules/door';
import { actOnWorld, loadWorld, updateWorld } from './store';
import type { World } from './types';

const pictures = new Map<string, string>();
const uriOf = (name: string) => pictures.get(name) ?? null;

/** What fell due happens before anything reads or changes a place. */
export async function settledWorld(): Promise<World> {
  await loadWorld();
  updateWorld((world) => {
    const now = worldNow(world);
    const due = settled(world, now);
    const inbox = doorNotices({ ...world, ...due }, now);
    return due || inbox !== world.inbox ? { ...due, inbox } : null;
  });
  return loadWorld();
}

async function forMe<T>(read: (world: World, me: string, now: number) => T): Promise<T | null> {
  const world = await settledWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me, worldNow(world)) : null;
}

type Rule<R> = (
  world: World,
  me: string,
  now: number,
) => { patch: Partial<World> | null; result: R };

/** Runs a rule as the signed-in person. */
async function act<R>(rule: Rule<R>) {
  await settledWorld();
  return actOnWorld<R | { ok: false; reason: string }>((world) => {
    const me = world.auth.session?.userId;
    if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
    return rule(world, me, worldNow(world));
  });
}

export const simPayments: PaymentsSource = {
  invented: true,
  mine: (eventId) => forMe((world, me, now) => myPaymentOf(world, eventId, me, now, uriOf)),
  sendProof: (eventId, { uri }) =>
    act((world, me, now) => {
      const name = `proof${world.payments.seq}-${now}`;
      if (uri) pictures.set(name, uri);
      return sendProof(world, eventId, me, name, now);
    }),
  confirmRefund: (paymentId) => act((world, me) => confirmRefund(world, paymentId, me)),
  report: (paymentId, problem, note) =>
    act((world, me, now) => reportPayment(world, paymentId, me, problem, note, now)),

  mayCharge: async () => (await forMe((world, me) => world.payments.allowed.includes(me))) ?? false,
  setPrice: (eventId, terms, wholeRun) =>
    act((world, me, now) => setPrice(world, eventId, me, terms, wholeRun, now)),
  clearPrice: (eventId, wholeRun) =>
    act((world, me, now) => clearPrice(world, eventId, me, wholeRun, now)),
  list: (eventId) => forMe((world, me, now) => eventPaymentsOf(world, eventId, me, now, uriOf)),
  waiting: () => forMe(paymentsWaitingOf),
  answer: (paymentId, answer) =>
    act((world, me, now) =>
      answerPayment(
        world,
        paymentId,
        me,
        answer.received ? { received: true, reason: null, note: '' } : answer,
        now,
      ),
    ),
  markRefunded: (paymentId) => act((world, me, now) => markRefunded(world, paymentId, me, now)),
};

/** The organisers answer the picture that waits longest. False when none waits. */
export async function answerAsOrganisers(
  received: boolean,
  reason: NotReceivedReason = 'nothing_arrived',
): Promise<boolean> {
  await settledWorld();
  return actOnWorld((world) => {
    const p = world.payments.payments.find((one) => one.state === 'sent');
    const event = p && world.communities.events.find((e) => e.id === p.eventId);
    const host =
      event && world.communities.roles.find((r) => r.communityId === event.communityId)?.userId;
    if (!p || !host) return { patch: null, result: false };
    const answer = { received, reason: received ? null : reason, note: '' };
    const { patch } = answerPayment(world, p.id, host, answer, worldNow(world));
    return { patch, result: patch !== null };
  });
}

/** The organisers refund the first person they owe. False when they owe nobody. */
export async function refundAsOrganisers(): Promise<boolean> {
  await settledWorld();
  return actOnWorld((world) => {
    const p = world.payments.payments.find((one) => one.refund?.state === 'owed');
    const event = p && world.communities.events.find((e) => e.id === p.eventId);
    const host =
      event && world.communities.roles.find((r) => r.communityId === event.communityId)?.userId;
    if (!p || !host) return { patch: null, result: false };
    const { patch } = markRefunded(world, p.id, host, worldNow(world));
    return { patch, result: patch !== null };
  });
}
