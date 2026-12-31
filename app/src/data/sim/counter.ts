// The simulated barista (D63): while a customer is played, a barista at the café scans the pass,
// redeems a reward that shows, undoes the last visit and adds a customer by number, through the
// simulated loyalty server. What the customer would be sent follows: pushes, and a WhatsApp invite
// with its link. A refusal leaves a note from the counter on the banner. While the counter phone
// is played, the owner is the barista (counterPhone.ts) and this one stays out of the way.
import { PUNCHES_OR_XP } from '../../lib/xpWords';
import { counterStaffAt } from '../invented';
import { createAccount } from './rules/auth';
import {
  cardInviteText,
  counterNote,
  markNewPushes,
  redeemedPush,
  sendMessage,
  undonePush,
  undoneWords,
  visitPushes,
} from './rules/inbox';
import { attendWithVisit, eventScanOf, undoAttendance, type Attended } from './rules/communities';
import { mayAttend } from './rules/eventAccess';
import { sharesUndonePushes } from './rules/shares';
import {
  brandById,
  cardOf,
  cardState,
  LoyaltyError,
  passPayload,
  staffAddCustomer,
  staffAddCustomerCheck,
  staffAddCustomerInvited,
  staffRecordVisit,
  staffRedeemReward,
  staffUndoVisit,
  verifyPass,
  type People,
  type Shift,
} from './rules/loyalty';
import { cafeById } from './read';
import { inviteLink } from './seed';
import { actOnWorld } from './store';
import { WINDOW_MS, windowOf } from './time';
import type { InboxPart, JsonObject, World } from './types';

/** How long the simulated barista takes to scan once a code shows, so the code shows first. */
export const COUNTER_DELAY_MS = 2500;

/** The simulated barista's shift at a café. */
export function shiftAt(cafeId: string): Shift | null {
  const barista = counterStaffAt(cafeId);
  return barista ? { cafeId, staffId: barista.id } : null;
}

export const peopleOf = (world: World): People => ({
  accounts: world.auth.accounts,
  devices: world.auth.devices,
});

export const worldNow = (world: World) => Date.now() + world.clock.offsetMs;

/** The code on the customer's phone right now, as the counter's camera reads it. */
function passOnScreen(world: World, now: number): string | null {
  const session = world.auth.session;
  const device = session && world.auth.devices.find((d) => d.id === session.deviceId);
  return device ? passPayload(device, windowOf(now)) : null;
}

const cafeName = (cafeId: string) => cafeById(cafeId)?.name ?? 'the café';

/** What the simulated barista says when the server refuses. */
export function refusalText(result: JsonObject): string {
  switch (result.status) {
    case 'invalid_pass':
      return result.reason === 'device'
        ? 'This pass belongs to a phone that signed out. Sign in again for a new pass.'
        : 'The code did not scan. Wait for the next code and try again.';
    case 'code_used':
      return 'This code was used at another café. Waiting for the next code.';
    case 'undone':
      return 'That visit was undone. Waiting for the next code.';
    case 'staff_here':
      return `Staff cannot earn ${PUNCHES_OR_XP} at their own café.`;
    case 'too_many_drinks':
      return `At most ${String(result.max_drinks)} drinks in one scan.`;
    case 'not_found':
      return 'That reward is no longer on the card.';
    case 'not_this_customer':
      return 'That reward belongs to someone else.';
    case 'other_brand':
      return 'That reward is used at another café.';
    case 'already_redeemed':
      return `That reward was used at ${String(result.cafe_name ?? 'another café')}.`;
    case 'expired':
      return 'That reward has expired.';
    case 'other_cafe':
      return 'That visit was at another café.';
    case 'already_undone':
      return 'That visit was undone already.';
    case 'too_late':
      return 'A visit can be undone only within 10 minutes.';
    case 'not_latest':
      return 'Only the latest visit on a card can be undone.';
    case 'reward_used':
      return 'The reward that visit made has been used, so it cannot be undone.';
    case 'invalid_phone':
      return 'That is not a Pakistani mobile number.';
    case 'has_app':
      return 'That number has the app. Scan their pass instead.';
    default:
      return 'The counter could not do that. Try again.';
  }
}

/**
 * Whether a scan added nothing only because the code on screen was used before: each code window is
 * accepted once, so the next code will do.
 */
export const codeWasUsed = (result: JsonObject): boolean =>
  result.status === 'code_used' ||
  result.status === 'undone' ||
  (result.status === 'recorded' && result.repeat === true);

/** How long until the barista scans the code after the one showing at `now`. */
export const untilNextCode = (now: number): number =>
  (windowOf(now) + 1) * WINDOW_MS - now + COUNTER_DELAY_MS;

const noteAt = (inbox: InboxPart, cafeId: string, text: string, now: number) =>
  counterNote(inbox, `${cafeName(cafeId)} counter: ${text}`, now);

/** What a counter function did: the parts it changed, and its answer. */
export type CounterAct = {
  patch: Pick<World, 'loyalty' | 'inbox'> & Partial<Pick<World, 'communities'>>;
  result: JsonObject;
};

/**
 * staff_record_visit, and the pushes its customer is sent. Throws as the server raises. As there, being
 * at an event counts only when the scan is made for it (`atEvent`), and the counter phone's never is.
 */
export function recordAt(
  world: World,
  shift: Shift,
  payload: string,
  drinks: number,
  now: number,
  atEvent = false,
): CounterAct {
  const people = peopleOf(world);
  // No drinks only for a check-in at an event that is on (9.4): being there is the visit.
  const pass = atEvent && drinks === 0 ? verifyPass(payload, people.devices, now) : null;
  const checksIn =
    pass?.problem === null &&
    eventScanOf(world.communities, shift.cafeId, pass.userId, now, (e) =>
      mayAttend(world, e, pass.userId),
    )?.checksIn === true;
  const recorded = staffRecordVisit(
    world.loyalty,
    people,
    shift,
    payload,
    drinks,
    now,
    checksIn ? 0 : 1,
  );
  let { loyalty } = recorded;
  let result = recorded.result;
  const visit =
    result.status === 'recorded' && !result.repeat
      ? loyalty.visits.find((v) => v.id === result.visit_id)
      : undefined;
  // Being there, with the visit and in the same change: attendance, event XP and the perk.
  let communities = world.communities;
  if (visit && atEvent) {
    const done = attendWithVisit(world.communities, loyalty, visit.id, now, (e, userId) =>
      mayAttend(world, e, userId),
    );
    if (done.attended) {
      ({ part: communities, loyalty } = done);
      result = withAttendance(result, done.attended, loyalty, visit.userId, visit.brandId, now);
      loyalty = { ...loyalty, results: { ...loyalty.results, [visit.id]: result } };
    }
  }
  const after = visit && loyalty.visits.find((v) => v.id === visit.id);
  const punches = after ? (cardOf(loyalty, after.userId, after.brandId)?.punches ?? 0) : 0;
  const inbox = after ? visitPushes(world.inbox, after, punches, now) : world.inbox;
  return { patch: { loyalty, inbox, communities }, result };
}

/** The counter's answer with what being there added: event XP and the perk's punches. */
function withAttendance(
  result: JsonObject,
  attended: Attended,
  loyalty: World['loyalty'],
  userId: string,
  brandId: string,
  now: number,
): JsonObject {
  const xp = (result.xp ?? {}) as JsonObject;
  const brand = brandById(brandId)!;
  return {
    ...result,
    punches_added: Number(result.punches_added) + attended.bonusPunches,
    rewards_created: loyalty.rewards
      .filter((r) => r.visitId === result.visit_id)
      .map((r) => ({ id: r.id, expires_at: r.expiresAt })),
    card: cardState(loyalty, userId, brand, now),
    xp_added: Number(result.xp_added) + attended.xp,
    xp: { ...xp, event: attended.xp },
    event: {
      event_id: attended.eventId,
      walk_in: attended.walkIn,
      xp: attended.xp,
      no_xp: attended.noXp,
      bonus_punches: attended.bonusPunches,
    },
  };
}

/** staff_redeem_reward, and the push its customer is sent. */
export function redeemAt(
  world: World,
  shift: Shift,
  payload: string,
  rewardId: string,
  now: number,
): CounterAct {
  const people = peopleOf(world);
  const { loyalty, result } = staffRedeemReward(
    world.loyalty,
    people,
    shift,
    payload,
    rewardId,
    now,
  );
  const reward =
    result.status === 'redeemed' ? loyalty.rewards.find((r) => r.id === rewardId) : undefined;
  const punches = reward ? (cardOf(loyalty, reward.userId, reward.brandId)?.punches ?? 0) : 0;
  const inbox = reward
    ? redeemedPush(world.inbox, { ...reward, cafeId: shift.cafeId }, punches, now)
    : world.inbox;
  return { patch: { loyalty, inbox }, result };
}

/** staff_undo_visit, and the push its customer is sent. */
export function undoAt(world: World, shift: Shift, visitId: string, now: number): CounterAct {
  const people = peopleOf(world);
  const { loyalty, result } = staffUndoVisit(world.loyalty, people, shift, visitId, now);
  const visit =
    result.status === 'undone' ? loyalty.visits.find((v) => v.id === visitId) : undefined;
  const stood = new Set(world.loyalty.rewards.filter((r) => !r.voidedAt).map((r) => r.id));
  const went = loyalty.rewards.filter((r) => r.voidedAt && stood.has(r.id));
  let { inbox } = world;
  if (visit) {
    inbox = undonePush(inbox, { ...visit, took: undoneWords(visit.drinks) }, went, now);
    inbox = sharesUndonePushes(inbox, loyalty, visit.id, went, now);
  }
  // Being there goes with the visit; its event XP was reversed with the visit's.
  const communities = visit ? undoAttendance(world.communities, visit.id) : world.communities;
  return { patch: { loyalty, inbox, communities }, result };
}

/** A server error as a refusal: a shift that has ended, or input the server turns away. */
function asRefusal(error: unknown): JsonObject {
  if (error instanceof LoyaltyError) return { status: 'error', code: error.code };
  throw error;
}

/** The simulated barista does one thing, and says on the banner why when it was refused. */
function tryAct(
  world: World,
  cafeId: string,
  done: 'recorded' | 'redeemed' | 'undone',
  now: number,
  act: () => CounterAct,
): CounterAct {
  let acted: CounterAct;
  try {
    acted = act();
  } catch (error) {
    acted = { patch: { loyalty: world.loyalty, inbox: world.inbox }, result: asRefusal(error) };
  }
  const { patch, result } = acted;
  if (result.status === done && result.repeat !== true) return acted;
  const why =
    result.status === done ? 'This code was used. Waiting for the next code.' : refusalText(result);
  return { patch: { ...patch, inbox: noteAt(patch.inbox, cafeId, why, now) }, result };
}

/**
 * The barista scans the pass showing on the customer's phone and records `drinks`. The customer is
 * on the pass screen, which shows the result itself, so its pushes are stored without a banner. During
 * an event it checks them in too, so that the customer's own screen (9.4) can still be seen.
 */
export function counterScanPass(cafeId: string, drinks: number): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(cafeId);
    const pass = passOnScreen(world, now);
    if (!shift || !pass) return { patch: null, result: null };
    const { patch, result } = tryAct(world, cafeId, 'recorded', now, () =>
      recordAt(world, shift, pass, drinks, now, true),
    );
    const inbox = markNewPushes(world.inbox, patch.inbox, { bannered: true });
    return { patch: { ...patch, inbox }, result };
  });
}

/** The barista redeems a reward from the code on the customer's phone. */
export function counterRedeem(cafeId: string, rewardId: string): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(cafeId);
    const pass = passOnScreen(world, now);
    if (!shift || !pass) return { patch: null, result: null };
    return tryAct(world, cafeId, 'redeemed', now, () =>
      redeemAt(world, shift, pass, rewardId, now),
    );
  });
}

/** The barista undoes the latest visit recorded anywhere, as Undo on the counter would. */
export function counterUndoLast(): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const visit = [...world.loyalty.visits].reverse().find((v) => v.undoneAt === null);
    const shift = visit ? shiftAt(visit.cafeId) : null;
    if (!visit || !shift) return { patch: null, result: null };
    return tryAct(world, visit.cafeId, 'undone', now, () => undoAt(world, shift, visit.id, now));
  });
}

/** What an add by number did: it can make an account too. */
export type AddAct = { patch: Pick<World, 'auth' | 'loyalty' | 'inbox'>; result: JsonObject };

/**
 * staff-add-customer: checks, makes the account for a new number, records the visit, and sends the
 * day's WhatsApp invite with the link to the card, unless `inviteGoes` is false. Throws as the
 * server raises.
 */
export function addCustomerAt(
  world: World,
  shift: Shift,
  rawPhone: string,
  drinks: number,
  requestId: string,
  now: number,
  inviteGoes = true,
): AddAct {
  let { auth, loyalty, inbox } = world;
  const check = staffAddCustomerCheck(loyalty, peopleOf(world), shift, rawPhone, drinks, requestId);
  if (check.status !== 'ok') return { patch: { auth, loyalty, inbox }, result: check };
  if (!check.user_id) auth = createAccount(auth, check.phone as string, now).auth;
  const people = { accounts: auth.accounts, devices: auth.devices };
  const added = staffAddCustomer(loyalty, people, shift, rawPhone, drinks, requestId, now);
  loyalty = added.loyalty;
  let result = added.result.result;
  const visitId = result.visit_id as string | undefined;
  const invite = visitId && loyalty.invites.find((i) => i.visitId === visitId);
  if (added.result.invite_due && invite && added.result.phone) {
    if (inviteGoes) {
      const link = inviteLink(invite.id);
      inbox = sendMessage(
        inbox,
        {
          channel: 'whatsapp',
          to: added.result.phone,
          text: cardInviteText(added.result.brand_name ?? cafeName(shift.cafeId), link),
          link,
        },
        now,
      );
    }
    const channel = inviteGoes ? 'whatsapp' : null;
    const sent = staffAddCustomerInvited(loyalty, invite.visitId, inviteGoes, channel);
    loyalty = sent.loyalty;
    result = sent.result ?? result;
  }
  return { patch: { auth, loyalty, inbox }, result };
}

let addSeq = 0;

/** The simulated barista adds a customer by number. */
export function counterAddCustomer(
  cafeId: string,
  rawPhone: string,
  drinks: number,
): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(cafeId);
    if (!shift) return { patch: null, result: null };
    const requestId = `add-${now}-${++addSeq}`;
    let result: JsonObject;
    try {
      const act = addCustomerAt(world, shift, rawPhone, drinks, requestId, now);
      if (act.result.status === 'added') return act;
      result = act.result;
    } catch (error) {
      result = asRefusal(error);
    }
    return { patch: { inbox: noteAt(world.inbox, cafeId, refusalText(result), now) }, result };
  });
}
