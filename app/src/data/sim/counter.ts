// The simulated counter (D63): until S2 draws the barista's screens, a barista at the café scans
// the customer's pass, redeems a reward that shows, undoes the last visit and adds a customer by
// number, through the simulated loyalty server. What the customer would be sent follows: pushes,
// and a WhatsApp invite with its link. A refusal leaves a note from the counter on the banner.
import { counterStaffAt, STAFF } from '../invented';
import { createAccount } from './rules/auth';
import {
  cardInviteText,
  counterNote,
  redeemedPush,
  sendMessage,
  undonePush,
  visitPushes,
} from './rules/inbox';
import {
  cardOf,
  LoyaltyError,
  passPayload,
  staffAddCustomer,
  staffAddCustomerCheck,
  staffAddCustomerInvited,
  staffRecordVisit,
  staffRedeemReward,
  staffUndoVisit,
  type People,
  type Shift,
} from './rules/loyalty';
import { cafeById } from './read';
import { inviteLink } from './seed';
import { actOnWorld } from './store';
import { WINDOW_MS, windowOf } from './time';
import type { InboxPart, JsonObject, LoyaltyPart, World } from './types';

/** How long the simulated barista takes to scan once a code shows, so the code shows first. */
export const COUNTER_DELAY_MS = 2500;

/** Who is at a café's counter: the staff member played, if they work there; else its barista. */
export function shiftAt(world: World, cafeId: string): Shift | null {
  const play = world.settings.playAs;
  if (play.side === 'staff') {
    const played = STAFF.find((s) => s.id === play.staffId);
    if (played?.cafeId === cafeId) return { cafeId, staffId: played.id };
  }
  const barista = counterStaffAt(cafeId);
  return barista ? { cafeId, staffId: barista.id } : null;
}

const peopleOf = (world: World): People => ({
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

/** What the counter says when the server refuses: the barista's words, until S2 shows them. */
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
      return 'Staff cannot earn punches or XP at their own café.';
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

/** A server error as a refusal: a shift that has ended, or input the server turns away. */
function asRefusal(error: unknown): JsonObject {
  if (error instanceof LoyaltyError) return { status: 'error', code: error.code };
  throw error;
}

/**
 * The barista scans the pass showing on the customer's phone and records `drinks`. The customer is
 * on the pass screen, which shows the result itself, so its pushes are stored without a banner.
 */
export function counterScanPass(cafeId: string, drinks: number): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(world, cafeId);
    const pass = passOnScreen(world, now);
    if (!shift || !pass) return { patch: null, result: null };
    let loyalty: LoyaltyPart = world.loyalty;
    let result: JsonObject;
    try {
      ({ loyalty, result } = staffRecordVisit(
        world.loyalty,
        peopleOf(world),
        shift,
        pass,
        drinks,
        now,
      ));
    } catch (error) {
      result = asRefusal(error);
    }
    let inbox = world.inbox;
    if (result.status === 'recorded' && result.repeat) {
      inbox = noteAt(inbox, cafeId, 'This code was used. Waiting for the next code.', now);
    } else if (result.status === 'recorded') {
      const visit = loyalty.visits.find((v) => v.id === result.visit_id);
      if (visit) {
        const punches = cardOf(loyalty, visit.userId, visit.brandId)?.punches ?? 0;
        inbox = visitPushes(inbox, visit, punches, now);
        inbox = {
          ...inbox,
          pushes: inbox.pushes.map((p) => (p.bannered ? p : { ...p, bannered: true })),
        };
      }
    } else {
      inbox = noteAt(inbox, cafeId, refusalText(result), now);
    }
    return { patch: { loyalty, inbox }, result };
  });
}

/** The barista redeems a reward from the code on the customer's phone. */
export function counterRedeem(cafeId: string, rewardId: string): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(world, cafeId);
    const pass = passOnScreen(world, now);
    if (!shift || !pass) return { patch: null, result: null };
    let loyalty: LoyaltyPart = world.loyalty;
    let result: JsonObject;
    try {
      ({ loyalty, result } = staffRedeemReward(
        world.loyalty,
        peopleOf(world),
        shift,
        pass,
        rewardId,
        now,
      ));
    } catch (error) {
      result = asRefusal(error);
    }
    let inbox = world.inbox;
    const reward = loyalty.rewards.find((r) => r.id === rewardId);
    if (result.status === 'redeemed' && reward) {
      const punches = cardOf(loyalty, reward.userId, reward.brandId)?.punches ?? 0;
      inbox = redeemedPush(inbox, { ...reward, cafeId }, punches, now);
    } else {
      inbox = noteAt(inbox, cafeId, refusalText(result), now);
    }
    return { patch: { loyalty, inbox }, result };
  });
}

/** The barista undoes the latest visit recorded anywhere, as Undo on the counter would. */
export function counterUndoLast(): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const visit = [...world.loyalty.visits].reverse().find((v) => v.undoneAt === null);
    const shift = visit ? shiftAt(world, visit.cafeId) : null;
    if (!visit || !shift) return { patch: null, result: null };
    let loyalty: LoyaltyPart = world.loyalty;
    let result: JsonObject;
    try {
      ({ loyalty, result } = staffUndoVisit(world.loyalty, peopleOf(world), shift, visit.id, now));
    } catch (error) {
      result = asRefusal(error);
    }
    const inbox =
      result.status === 'undone'
        ? undonePush(world.inbox, visit, now)
        : noteAt(world.inbox, visit.cafeId, refusalText(result), now);
    return { patch: { loyalty, inbox }, result };
  });
}

let addSeq = 0;

/**
 * The barista adds a customer by number (staff-add-customer): checks, makes the account for a new
 * number, records the visit, and sends the day's WhatsApp invite with the link to the card.
 */
export function counterAddCustomer(
  cafeId: string,
  rawPhone: string,
  drinks: number,
): Promise<JsonObject | null> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const shift = shiftAt(world, cafeId);
    if (!shift) return { patch: null, result: null };
    const requestId = `add-${now}-${++addSeq}`;
    let auth = world.auth;
    let loyalty: LoyaltyPart = world.loyalty;
    let inbox = world.inbox;
    try {
      const check = staffAddCustomerCheck(
        loyalty,
        peopleOf(world),
        shift,
        rawPhone,
        drinks,
        requestId,
      );
      if (check.status !== 'ok') {
        return { patch: { inbox: noteAt(inbox, cafeId, refusalText(check), now) }, result: check };
      }
      if (!check.user_id) auth = createAccount(auth, check.phone as string, now).auth;
      const people = { accounts: auth.accounts, devices: auth.devices };
      const added = staffAddCustomer(loyalty, people, shift, rawPhone, drinks, requestId, now);
      loyalty = added.loyalty;
      let result = added.result.result;
      const visitId = result.visit_id as string | undefined;
      const invite = visitId && loyalty.invites.find((i) => i.visitId === visitId);
      if (added.result.invite_due && invite && added.result.phone) {
        const link = inviteLink(invite.id);
        inbox = sendMessage(
          inbox,
          {
            channel: 'whatsapp',
            to: added.result.phone,
            text: cardInviteText(added.result.brand_name ?? cafeName(cafeId), link),
            link,
          },
          now,
        );
        const sent = staffAddCustomerInvited(loyalty, invite.visitId, true, 'whatsapp');
        loyalty = sent.loyalty;
        result = sent.result ?? result;
      }
      return { patch: { auth, loyalty, inbox }, result };
    } catch (error) {
      const result = asRefusal(error);
      return { patch: { inbox: noteAt(inbox, cafeId, refusalText(result), now) }, result };
    }
  });
}
