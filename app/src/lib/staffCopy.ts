// What the staff screens (canvas 12 to 15, 21 to 24) work out and say. All pure, so it is tested.
// The server decides everything; these previews only describe what it will do or did.
import type { EventScanView } from '../data/types';
import type {
  Added,
  CardReward,
  CardState,
  CheckedIn,
  EventRefusal,
  PassProblem,
  Recorded,
  RecordResult,
  RedeemResult,
  UndoRefusal,
} from './staffVisits';

/** A visit can be undone for this long (staff_undo_visit). */
export const UNDO_WINDOW_MS = 10 * 60_000;
export const UNDO_WINDOW_MINUTES = UNDO_WINDOW_MS / 60_000;

const XP_PER_DRINK = 10;
const FIRST_VISIT_XP = 40;

/** The last visit this phone recorded: enough to describe it and to undo it. */
export type LastVisit = {
  visitId: string;
  customerName: string;
  brandName: string;
  slots: number;
  /** Slots of the card the visit filled, when the new card has others. */
  slotsBefore?: number;
  /** Punches on the card after the visit. */
  punchesAfter: number;
  punchesAdded: number;
  rewardsCreated: number;
  xpAdded: number;
  /** When this phone heard it was recorded (the phone's clock). */
  recordedAt: number;
  /** The barista who recorded it. */
  by: string;
  /** The event it checked them in to, and the event XP that gave. */
  event?: VisitEvent;
};

export type VisitEvent = Pick<CheckedIn, 'xp' | 'noXp' | 'already'> & { communityName: string };

export function lastVisitFrom(
  record: Recorded,
  by: string,
  previous: LastVisit | null,
  now = Date.now(),
  /** The community the barista checked them in to, where the answer does not name it. */
  communityName?: string,
): LastVisit {
  // A repeat of the visit already held keeps its time and barista.
  if (previous && previous.visitId === record.visitId) return previous;
  const { checkedIn } = record;
  const community = checkedIn?.communityName ?? communityName;
  return {
    visitId: record.visitId,
    customerName: record.customerName,
    brandName: record.card.brandName,
    slots: record.card.slots,
    ...(record.slotsBefore ? { slotsBefore: record.slotsBefore } : null),
    punchesAfter: record.card.punches,
    punchesAdded: record.punchesAdded,
    rewardsCreated: record.rewardsCreated,
    xpAdded: record.xpAdded,
    recordedAt: now,
    by,
    ...(checkedIn && community
      ? {
          event: {
            communityName: community,
            xp: checkedIn.xp,
            noXp: checkedIn.noXp,
            already: checkedIn.already,
          },
        }
      : null),
  };
}

/** Whole minutes left to undo, rounded up; 0 once the 10 minutes are over. */
export function undoMinutesLeft(recordedAt: number, now = Date.now()): number {
  const left = UNDO_WINDOW_MS - (now - recordedAt);
  return left <= 0 ? 0 : Math.min(UNDO_WINDOW_MINUTES, Math.ceil(left / 60_000));
}

/** What a visit of `drinks` will earn, from staff_scan's xp_drinks_left and first_visit. */
export function xpPreview(drinks: number, xpDrinksLeft: number, firstVisit: boolean) {
  const drinksXp = Math.max(0, Math.min(drinks, xpDrinksLeft)) * XP_PER_DRINK;
  const firstVisitXp = firstVisit ? FIRST_VISIT_XP : 0;
  return { total: drinksXp + firstVisitXp, firstVisitXp, capped: drinks > xpDrinksLeft };
}

/**
 * The card after `added` more punches: each full card becomes a reward and a new card starts. The
 * card fills at its own slots; every card after it has `newSlots`.
 */
export function cardPreview(punches: number, slots: number, added: number, newSlots = slots) {
  const total = punches + added;
  if (total < slots) return { rewards: 0, after: total };
  const rest = total - slots;
  return { rewards: 1 + Math.floor(rest / newSlots), after: rest % newSlots };
}

/**
 * Whether the card shows full: its last punch made a reward that still waits, and nothing is on
 * the new card yet (canvas 13 with a reward, as on 8a).
 */
export const showsFull = (card: CardState): boolean =>
  card.punches === 0 && card.rewards.length > 0;

/** The cups on the card, punched and about to be punched by `drinks` more. */
export function cardCups(card: CardState, drinks = 0): { have: number; pending: number } {
  if (showsFull(card)) return { have: card.slots, pending: 0 };
  return { have: card.punches, pending: Math.min(drinks, card.slots - card.punches) };
}

/** The punches on the card before a visit, from the card after it. */
export function punchesBefore(
  visit: Pick<
    LastVisit,
    'punchesAfter' | 'punchesAdded' | 'rewardsCreated' | 'slots' | 'slotsBefore'
  >,
): number {
  const { rewardsCreated: rewards, slots, slotsBefore = slots } = visit;
  const filled = rewards > 0 ? slotsBefore + (rewards - 1) * slots : 0;
  return visit.punchesAfter + filled - visit.punchesAdded;
}

export const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');
export const punchCount = (n: number) => `${n} ${punchWord(n)}`;

/** No name to use: the server gave none, or the customer was added by number and is never named. */
const isUnnamed = (name: string) => name === 'Commotion member' || name.startsWith('+');

/** How the staff screens call a customer in a sentence: their first name. Never "he" or "her". */
export function shortName(customerName: string): string {
  return isUnnamed(customerName) ? 'this customer' : customerName.trim().split(/\s+/)[0];
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3 Sep", with the year when it is not this year. */
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** "8:14 pm". */
export function formatTime(at: number): string {
  const date = new Date(at);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}

/** Under the customer's name: masked number and when their card started. */
export function customerLine(phoneMasked: string | null, memberSince: string | null): string {
  return [phoneMasked, memberSince ? `member since ${formatDay(memberSince)}` : 'new card']
    .filter(Boolean)
    .join(' · ');
}

export function cardLine(card: CardState): string {
  const { brandName, punches, slots } = card;
  if (showsFull(card)) return `${brandName} card full · ${slots} of ${slots}`;
  return `${brandName} card ${punches} of ${slots} · ${slots - punches} more for a reward`;
}

/** What Add will do. After a full card whose reward still waits, the punches start a new one. */
export function previewLine(card: CardState, drinks: number): string {
  const { punches, slots, newSlots = slots } = card;
  const { rewards, after } = cardPreview(punches, slots, drinks, newSlots);
  if (showsFull(card) && rewards === 0) return 'Punches go on a new card after the reward.';
  const adds = `Adds ${punchCount(drinks)}.`;
  if (rewards === 0) return `${adds} Card goes to ${after} of ${slots}.`;
  if (rewards === 1 && after === 0) {
    return `${adds} Card goes to ${slots} of ${slots}, a reward will be ready.`;
  }
  const ready = rewards === 1 ? 'A reward' : `${rewards} rewards`;
  return `${adds} ${ready} will be ready and the card goes to ${after} of ${newSlots}.`;
}

export function xpLine(customerName: string, xp: ReturnType<typeof xpPreview>): string {
  const who = shortName(customerName);
  if (xp.total === 0) return `No more XP for ${who} here today.`;
  const bonus = xp.firstVisitXp ? `, including ${xp.firstVisitXp} for a first visit` : '';
  const cap = xp.capped ? ', 3 drinks a day count' : '';
  return `+${xp.total} XP for ${who}${bonus}${cap}.`;
}

/** The pink bar over the stepper: "Reward ready: 1 standard drink". */
export function rewardLine(rewards: readonly CardReward[]): string {
  const item = rewards[0]?.item ?? '';
  return rewards.length > 1
    ? `${rewards.length} rewards ready: ${item} each`
    : `Reward ready: ${item}`;
}

/** Why a reward was not used, in place of its bar and button (canvas 23). */
export function redeemProblem(
  result: Extract<
    RedeemResult,
    { status: 'already_redeemed' | 'expired' | 'not_found' | 'not_this_customer' | 'other_brand' }
  >,
  now?: Date,
): string {
  switch (result.status) {
    case 'already_redeemed': {
      const where = result.cafeName ? ` at ${result.cafeName}` : '';
      return `Reward used on ${formatDay(result.redeemedAt, now)}${where}`;
    }
    case 'expired':
      return `This reward expired on ${formatDay(result.expiresAt, now)}`;
    default:
      return 'This reward cannot be used here';
  }
}

export const NO_EVENT_XP: Record<NonNullable<EventScanView['noXp']>, string> = {
  organiser: 'no event XP for an organiser',
  staff: 'no event XP for staff here',
  daily_limit: '2 events a day count for XP',
};

/** What being there gave: "+30 XP", or why it gave none. */
export const eventXpLine = ({ xp, noXp }: VisitEvent): string =>
  xp > 0 ? `+${xp} XP` : noXp ? NO_EVENT_XP[noXp] : 'no event XP';

/** The "Event" row on the punches added screen. */
export const eventLine = (event: VisitEvent): string =>
  event.already
    ? `Already checked in to ${event.communityName}`
    : `Checked in to ${event.communityName}, ${eventXpLine(event)}`;

/** The community whose check-in goes when the visit is undone. */
const undoesCheckIn = (visit: Pick<LastVisit, 'event'>): string | null =>
  visit.event && !visit.event.already ? visit.event.communityName : null;

/** A check-in without a drink: there are no punches to speak of. */
export const checkInOnly = (visit: LastVisit): boolean =>
  visit.punchesAdded === 0 && undoesCheckIn(visit) !== null;

/** The "Added" row on the punches added screen. */
export function addedLine(visit: LastVisit): string {
  if (checkInOnly(visit)) return `No punches, card at ${visit.punchesAfter} of ${visit.slots}`;
  const added = punchCount(visit.punchesAdded);
  const { rewardsCreated: rewards, punchesAfter: after, slots } = visit;
  if (rewards === 0) return `${added}, card now ${after} of ${slots}`;
  const ready = `${rewards} ${rewards === 1 ? 'reward' : 'rewards'} ready`;
  return after === 0
    ? `${added}, ${ready}`
    : `${added}, ${ready}, new card at ${after} of ${slots}`;
}

export function undoTitle(visit: LastVisit): string {
  if (checkInOnly(visit)) return `Undo the check-in for ${shortName(visit.customerName)}?`;
  return `Undo ${punchCount(visit.punchesAdded)} for ${shortName(visit.customerName)}?`;
}

/** What an undo takes back, worked out from the record result. */
export function undoBody(visit: LastVisit): string {
  const owner = isUnnamed(visit.customerName)
    ? "This customer's"
    : `${shortName(visit.customerName)}'s`;
  const community = undoesCheckIn(visit);
  const parts = checkInOnly(visit)
    ? [`${owner} check-in to ${community} is removed`]
    : [
        `${owner} ${visit.brandName} card goes back to ${punchesBefore(visit)} of ${visit.slotsBefore ?? visit.slots}`,
      ];
  if (community && !checkInOnly(visit)) parts.push(`the check-in to ${community} is removed`);
  if (visit.rewardsCreated === 1) parts.push('the reward is removed');
  if (visit.rewardsCreated > 1) parts.push(`the ${visit.rewardsCreated} rewards are removed`);
  if (visit.xpAdded > 0) parts.push(`the ${visit.xpAdded} XP from this visit is taken off`);
  const last = parts.pop();
  const list = parts.length ? `${parts.join(', ')} and ${last}` : last;
  return `${list}. You cannot redo this.`;
}

export function undoneNotice(
  customerName: string,
  punches: number,
  slots: number,
  /** The visit undone, when it may have had a check-in. */
  visit?: LastVisit,
): string {
  const owner = isUnnamed(customerName) ? 'The' : `${shortName(customerName)}'s`;
  const community = visit ? undoesCheckIn(visit) : null;
  if (visit && checkInOnly(visit)) return `Undone. ${owner} check-in to ${community} is removed.`;
  const checkIn = community ? ` and the check-in to ${community} is removed` : '';
  return `Undone. ${owner} card is back to ${punches} of ${slots}${checkIn}.`;
}

// Statuses ------------------------------------------------------------------------------

/** Each scan problem has its own icon (canvas 21). */
export type ProblemKind =
  | 'notCommotion'
  | 'stale'
  | 'signedOut'
  | 'used'
  | 'undone'
  | 'staff'
  | 'event'
  | 'offline'
  | 'other';

export type Problem = { kind: ProblemKind; title: string; message: string };

type Refused = PassProblem | EventRefusal | Extract<RecordResult, { status: 'staff_here' }>;

/** After a check-in was refused: the next scan is told how things stand now. */
const ADD_WITHOUT_EVENT = 'Nothing was added. Scan again to add their drinks.';

/** A scan or record that added nothing. */
export function scanProblem(result: Refused, now = Date.now()): Problem {
  switch (result.status) {
    case 'not_on_list':
      return {
        kind: 'event',
        title: 'Not on the list',
        message: `They are not on the list for this event. ${ADD_WITHOUT_EVENT}`,
      };
    case 'event_not_here':
      return {
        kind: 'event',
        title: 'Event is not at this café',
        message: `It may have moved. ${ADD_WITHOUT_EVENT}`,
      };
    case 'event_not_confirmed':
      return {
        kind: 'event',
        title: 'Event is not on',
        message: `It was cancelled or changed. ${ADD_WITHOUT_EVENT}`,
      };
    case 'event_outside_window': {
      const { opensAt, endsAt } = result;
      if (opensAt && now < Date.parse(opensAt)) {
        return {
          kind: 'event',
          title: 'Check-in is not open yet',
          message: `It opens at ${formatTime(Date.parse(opensAt))}. ${ADD_WITHOUT_EVENT}`,
        };
      }
      const ended = endsAt ? `It ended at ${formatTime(Date.parse(endsAt))}. ` : '';
      return { kind: 'event', title: 'Event has ended', message: `${ended}${ADD_WITHOUT_EVENT}` };
    }
    case 'already_attended':
      return {
        kind: 'event',
        title: 'Already checked in',
        message: 'They were checked in to this event before. Nothing was added twice.',
      };
    case 'invalid_pass':
      return {
        format: {
          kind: 'notCommotion' as const,
          title: 'Not a Commotion code',
          message: 'Ask them to open Check in in the Commotion app and show that code.',
        },
        device: {
          kind: 'signedOut' as const,
          title: 'Signed out of Commotion',
          message: 'Ask them to sign in again on their phone, then show the new code.',
        },
        code: {
          kind: 'stale' as const,
          title: 'That code is out of date',
          message: 'Ask them to show the code on their screen now. A screenshot does not work.',
        },
      }[result.reason];
    case 'code_used':
      return {
        kind: 'used',
        title: 'Code already used',
        message: 'It was used at another café. Ask them for the next code.',
      };
    case 'undone':
      return {
        kind: 'undone',
        title: 'That punch was undone',
        message: 'Ask them for the next code.',
      };
    case 'staff_here':
      return {
        kind: 'staff',
        title: 'They work here',
        message: 'Staff cannot earn punches or XP where they work. Nothing was added.',
      };
  }
}

export function connectionProblem(kind: string): Problem {
  return kind === 'network'
    ? {
        kind: 'offline',
        title: 'No connection',
        message: 'Nothing was added. Check the connection, then try again.',
      }
    : { kind: 'other', title: 'Something went wrong', message: 'Nothing was added. Try again.' };
}

const whatFailed = (kind: string) =>
  kind === 'network' ? 'Could not reach Commotion.' : 'Something went wrong.';

/** When recording did not reach the server. The retry is safe. */
export const addFailed = (kind: string) =>
  `${whatFailed(kind)} Tap Add again. The same code is never counted twice.`;

export const redeemFailed = (kind: string) =>
  `${whatFailed(kind)} Tap Redeem again. A reward is never used twice.`;

export const inviteFailed = (kind: string) =>
  `${whatFailed(kind)} Tap Send invite again. Nobody is added twice.`;

export function tooManyDrinks(maxDrinks: number): string {
  return `This café allows up to ${maxDrinks} drinks per scan. Check the number and add again.`;
}

export const undoRefusalCopy: Record<UndoRefusal, string> = {
  too_late: 'More than 10 minutes have passed, so this punch cannot be undone.',
  not_latest: 'They have had a newer visit since, so this one cannot be undone.',
  reward_used: 'A reward from this visit has been used, so it cannot be undone.',
  already_undone: 'This visit was already undone.',
  not_found: 'This visit was not found.',
  other_cafe: 'This visit was recorded at another café.',
};

export const repeatNotice = 'This code was already recorded. Nothing was added twice.';

// Add a customer by number (canvas 14 and 24) ---------------------------------------------

/** The fewest slots a card can have. With fewer drinks than this, a new card cannot fill. */
const FEWEST_SLOTS = 6;

/** Under the stepper, before the server has said anything about the card. */
export const newCardLine = (drinks: number) =>
  drinks < FEWEST_SLOTS
    ? `Their card starts with ${punchCount(drinks)}.`
    : `Adds ${punchCount(drinks)}. Each full card becomes a reward.`;

/** The card under "Customer added": "Grove Coffee card 2 of 6". */
export function addedCardLine(card: CardState): string {
  const { have } = cardCups(card);
  return `${card.brandName} card ${have} of ${card.slots}`;
}

/** What the customer now has. Never whose number it is: the server does not say. */
export function customerAddedLine({ visit, phone, inviteSent }: Added): string {
  const { card } = visit;
  const ready = `${card.rewards.length} ${card.rewards.length === 1 ? 'reward' : 'rewards'} ready`;
  const has = showsFull(card)
    ? `is full, with ${ready}`
    : `has ${punchCount(card.punches)}${card.rewards.length ? ` and ${ready}` : ''}`;
  const line = `Their ${card.brandName} card ${has}.`;
  return inviteSent ? `${line} A link is on its way to ${phone}.` : line;
}

export type NotAdded = 'has_app' | 'staff_here' | 'day_limit';

/** Why a number was not added (canvas 24). day_limit is the server's 50 a day for one café. */
export function notAddedCopy(status: NotAdded, cafeName: string) {
  switch (status) {
    case 'has_app':
      return {
        title: 'Already on Commotion',
        message: 'This number already uses Commotion. Scan their check-in code instead.',
      };
    case 'staff_here':
      return {
        title: `Works at ${cafeName}`,
        message: `This number belongs to staff at ${cafeName}. Staff cannot earn punches here.`,
      };
    case 'day_limit':
      return {
        title: 'No more numbers today',
        message:
          '50 customers were added by number here today, the most for one day. Ask them to download Commotion and show their check-in code.',
      };
  }
}

/** True when the message failed, and when this number was sent today's already. */
export const noInviteLine =
  'No new message went out. Ask them to download Commotion and sign in with this number.';

export const undoneAdd = 'That visit was undone. Tap Send invite to add it again.';
