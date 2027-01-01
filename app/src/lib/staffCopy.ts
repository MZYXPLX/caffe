// What the staff screens (canvas 12 to 15, 21 to 24) work out and say. All pure, so it is tested.
// The server decides everything; these previews only describe what it will do or did.
import { dayMonth } from './dates';
import { lahore, lahoreMidnight } from './lahore';
import { dateNow, timeNow } from './serverClock';
import type { StaffEvent } from '../data/types/door';
import type {
  Added,
  CardReward,
  CardState,
  PassProblem,
  Recorded,
  RecordResult,
  RedeemResult,
  ScanOk,
  SharedBack,
  UndoRefusal,
} from './staffVisits';

/** A visit can be undone for this long (staff_undo_visit). */
export const UNDO_WINDOW_MS = 10 * 60_000;
export const UNDO_WINDOW_MINUTES = UNDO_WINDOW_MS / 60_000;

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
  /** When this phone heard it was recorded (the phone's clock). */
  recordedAt: number;
  /** The barista who recorded it, or null when another counter phone did. */
  by: string | null;
};

/** `by` is null for a first result that this phone did not ask for. */
export function lastVisitFrom(
  record: Recorded,
  by: string | null,
  previous: LastVisit | null,
  now = timeNow(),
): LastVisit {
  // A repeat of the visit already held keeps its time and barista.
  if (previous && previous.visitId === record.visitId) return previous;
  return {
    visitId: record.visitId,
    customerName: record.customerName,
    brandName: record.card.brandName,
    slots: record.card.slots,
    ...(record.slotsBefore ? { slotsBefore: record.slotsBefore } : null),
    punchesAfter: record.card.punches,
    punchesAdded: record.punchesAdded,
    rewardsCreated: record.rewardsCreated,
    recordedAt: now,
    by,
  };
}

/** Whole minutes left to undo, rounded up; 0 once the 10 minutes are over. */
export function undoMinutesLeft(recordedAt: number, now = timeNow()): number {
  const left = UNDO_WINDOW_MS - (now - recordedAt);
  return left <= 0 ? 0 : Math.min(UNDO_WINDOW_MINUTES, Math.ceil(left / 60_000));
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

/** Whether its last punch made a reward that still waits, and nothing is on the new card yet. */
export const showsFull = (card: CardState): boolean =>
  card.punches === 0 && card.rewards.length > 0;

/**
 * The cups on the card, punched and about to be punched by `added` more. A card that filled is a
 * reward and a new card at 0 (16.4).
 */
export function cardCups(card: CardState, added = 0): { have: number; pending: number } {
  return { have: card.punches, pending: Math.min(added, card.slots - card.punches) };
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

/** The name of what a reward gives, "free drink" from "1 free drink", where it is one of something. */
export const oneOf = (item: string | null): string | null =>
  item?.match(/^1 +(\S.*)$/)?.[1] ?? null;

/** "2 free drinks", in the café's words where they have a plural, and "2 rewards" where not. */
function rewardsNamed(count: number, item: string | null): string {
  const name = oneOf(item);
  if (count === 1) return name ? `1 ${name}` : '1 reward';
  return name && /^free (drink|coffee|tea)$/i.test(name) ? `${count} ${name}s` : `${count} rewards`;
}

/** "a free drink", or "a reward". `short` leaves "free" out: "a drink" (16.3). */
function aReward(item: string | null, short = false): string {
  const words = oneOf(item) ?? 'reward';
  const name = short ? words.replace(/^free /i, '') : words;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** The main button while a reward waits: "Redeem free drink". */
export const redeemLabel = (item: string): string => `Redeem ${oneOf(item) ?? 'reward'}`;

/** What an order adds: a punch for each drink, and a second one for those an event doubles (17.2). */
export const punchesFor = (drinks: number, event?: Pick<StaffEvent, 'doubledLeft'>): number =>
  drinks + Math.min(drinks, event?.doubledLeft ?? 0);

/** "the October read", of "October read, open discussion". Without "the" where a title does not take it. */
function namedEvent(title: string): string {
  const name = title.split(/[,:(]| [-–|] /)[0]!.trim() || title;
  return /^(the|an?|our|my|your)\s|^\w+ing\s(a|an|the|at|in|with|for|to)\s/i.test(name)
    ? name
    : `the ${name}`;
}

/** Whose ticket was scanned here today, and under it what this order gets, for the drinks on the stepper (17.2). */
export function eventLine({ title, doubledLeft: left }: StaffEvent, drinks: number): string {
  const gets =
    drinks <= left
      ? '2 punches for each drink.'
      : left === 1
        ? '2 punches for 1 drink.'
        : `2 punches each for ${left} drinks.`;
  return `Here for ${namedEvent(title)}.\n${gets}`;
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

/** "3 Sep", with the year when it is not this year. */
export function formatDay(iso: string, now = dateNow()): string {
  const date = new Date(iso);
  const day = dayMonth(date);
  const { year } = lahore(date);
  return year === lahore(now).year ? day : `${day} ${year}`;
}

/** "8:14 pm". */
export function formatTime(at: number): string {
  const { hour, minute } = lahore(at);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Under the customer's name: masked number and when their card started. */
export function customerLine(phoneMasked: string | null, memberSince: string | null): string {
  return [phoneMasked, memberSince ? `member since ${formatDay(memberSince)}` : 'new card']
    .filter(Boolean)
    .join(' · ');
}

export function cardLine(card: CardState): string {
  const { brandName, punches, slots, gives } = card;
  const line = `${brandName} card ${punches} of ${slots}`;
  // With a reward waiting, that is what matters, and the card is a new one.
  if (card.rewards.length > 0) return line;
  return `${line} · ${slots - punches} more for ${aReward(gives, true)}`;
}

/** What Add will do, also when the order goes past the end of the card. `added` is in punches. */
export function previewLine(card: CardState, added: number): string {
  const { punches, slots, newSlots = slots, gives } = card;
  const { rewards, after } = cardPreview(punches, slots, added, newSlots);
  const adds = `Adds ${punchCount(added)}.`;
  if (rewards === 0) return `${adds} Card goes to ${after} of ${slots}.`;
  if (rewards === 1 && after === 0) {
    return `${adds} Card goes to ${slots} of ${slots}, ${aReward(gives)} will be ready.`;
  }
  const rest =
    after > 0 ? `, and ${punchCount(after)} ${after === 1 ? 'goes' : 'go'} on a new card` : '';
  return `${adds} ${rewardsNamed(rewards, gives)} will be ready${rest}.`;
}

/** The pink bar over the stepper: "Reward ready: 1 free drink". */
export function rewardLine(rewards: readonly CardReward[]): string {
  const item = rewards[0]?.item ?? '';
  return rewards.length > 1
    ? `${rewards.length} rewards ready: ${item} each`
    : `Reward ready: ${item}`;
}

/** Why a reward was not used, in place of its button (16.6), and what to tell the customer. */
export type RewardProblem = { title: string; message: string };

export function redeemProblem(
  result: Extract<
    RedeemResult,
    { status: 'already_redeemed' | 'expired' | 'not_found' | 'not_this_customer' | 'other_brand' }
  >,
  now?: Date,
): RewardProblem {
  switch (result.status) {
    case 'already_redeemed': {
      const where = result.cafeName ? ` at ${result.cafeName}` : '';
      return {
        title: `Reward used ${usedOn(result.redeemedAt, now)}${where}`,
        message: 'Nothing was added. A reward works once.',
      };
    }
    case 'expired':
      return {
        title: `This reward expired on ${formatDay(result.expiresAt, now)}`,
        message: 'Nothing was added. A reward lasts 90 days.',
      };
    case 'not_found':
      return {
        title: 'This reward is gone',
        message:
          'Nothing was added. Its punches were undone at the counter, or shared with a friend.',
      };
    case 'not_this_customer':
      return {
        title: 'This reward is somebody else\u2019s',
        message: 'Nothing was added. Scan the code of the person it belongs to.',
      };
    case 'other_brand':
      return {
        title: 'This reward is from another café',
        message: 'Nothing was added. They can use it where they got it.',
      };
  }
}

/** "on 3 Sep", and "today at 5:14 pm" when it was just now. */
function usedOn(iso: string, now = dateNow()): string {
  const at = new Date(iso);
  return lahoreMidnight(at) === lahoreMidnight(now)
    ? `today at ${formatTime(at.getTime())}`
    : `on ${formatDay(iso, now)}`;
}

/** The "Added" row on the punches added screen. */
export function addedLine(visit: LastVisit): string {
  const added = punchCount(visit.punchesAdded);
  const { rewardsCreated: rewards, punchesAfter: after, slots } = visit;
  if (rewards === 0) return `${added}, card now ${after} of ${slots}`;
  const ready = `${rewards} ${rewards === 1 ? 'reward' : 'rewards'} ready`;
  if (after > 0) return `${added}, ${ready}, new card at ${after} of ${slots}`;
  const { slotsBefore: full = slots } = visit;
  return rewards === 1 ? `${added}, card now ${full} of ${full}, ${ready}` : `${added}, ${ready}`;
}

/** The "When" row: "5:14 pm by Bilal". */
export const whenLine = ({ recordedAt, by }: LastVisit): string =>
  `${formatTime(recordedAt)}${by ? ` by ${by.split(' ')[0]}` : ''}`;

export function undoTitle(visit: LastVisit): string {
  return `Undo ${punchCount(visit.punchesAdded)} for ${shortName(visit.customerName)}?`;
}

/** What an undo takes back, worked out from the record result. */
export function undoBody(visit: LastVisit): string {
  const owner = isUnnamed(visit.customerName)
    ? "This customer's"
    : `${shortName(visit.customerName)}'s`;
  const parts = [
    `${owner} ${visit.brandName} card goes back to ${punchesBefore(visit)} of ${visit.slotsBefore ?? visit.slots}`,
  ];
  if (visit.rewardsCreated === 1) parts.push('the reward is removed');
  if (visit.rewardsCreated > 1) parts.push(`the ${visit.rewardsCreated} rewards are removed`);
  const last = parts.pop();
  const list = parts.length ? `${parts.join(', ')}, and ${last}` : last;
  // The counter is not told whether they shared any: it can happen on their phone at any moment.
  return `${list}. Punches they shared from this order go too. You cannot redo this.`;
}

/**
 * After an undo. Punches the payer had shared came back from their friends too, but for those in a
 * reward a friend has used.
 */
export function undoneNotice(
  customerName: string,
  punches: number,
  slots: number,
  shared: SharedBack = { back: 0, kept: 0 },
): string {
  const owner = isUnnamed(customerName) ? 'The' : `${shortName(customerName)}'s`;
  const lines = [`Undone. ${owner} card is back to ${punches} of ${slots}.`];
  if (shared.back > 0) {
    lines.push(
      `The ${punchCount(shared.back)} they shared from this order ${shared.back === 1 ? 'is' : 'are'} off the friend's card too.`,
    );
  }
  if (shared.kept > 0) {
    lines.push(
      `${punchCount(shared.kept)} they shared ${shared.kept === 1 ? 'stays' : 'stay'}: the friend has used the reward.`,
    );
  }
  return lines.join(' ');
}

// Statuses ------------------------------------------------------------------------------

/** Each scan problem has its own icon (16.7). `unsure`: a try with no answer, and no way to ask again. */
export type ProblemKind =
  | 'notCommotion'
  | 'stale'
  | 'signedOut'
  | 'used'
  | 'undone'
  | 'staff'
  | 'offline'
  | 'unsure'
  | 'other';

export type Problem = { kind: ProblemKind; title: string; message: string };

type Refused = PassProblem | Extract<RecordResult, { status: 'staff_here' }>;

/** What the barista was doing with the code when it was refused. */
export type Doing = 'scan' | 'add' | 'redeem';

const NOTHING = 'Nothing was added.';

/** A scan, an Add or a Redeem that changed nothing, and what to say to the customer. */
export function scanProblem(result: Refused, doing: Doing = 'scan', typed = false): Problem {
  const nothing = doing === 'redeem' ? 'The reward was not used.' : NOTHING;
  switch (result.status) {
    case 'invalid_pass':
      return {
        format: {
          kind: 'notCommotion' as const,
          title: 'Not a Commotion code',
          message: `${nothing} Ask them to tap Show my card in the Commotion app.`,
        },
        device: {
          kind: 'signedOut' as const,
          title: 'Signed out of Commotion',
          message: `${nothing} Ask them to sign in again on their phone, then show the new code.`,
        },
        code: {
          kind: 'stale' as const,
          title: 'That code is out of date',
          message:
            doing === 'scan'
              ? `${nothing} Ask them to show the code on their screen now. A screenshot does not work.`
              : // It was good when it was scanned, and changed while the barista was busy.
                typed
                ? `${nothing} It changed after you typed it. Ask them to read out the new one.`
                : `${nothing} It changed after you scanned it. Ask them to show the new code.`,
        },
      }[result.reason];
    case 'code_used':
      return {
        kind: 'used',
        title: 'Code already used',
        message: `${nothing} It was used at another café. Ask them for the next code.`,
      };
    case 'undone':
      return {
        kind: 'undone',
        title: 'That punch was undone',
        message: `${nothing} Ask them for the next code.`,
      };
    case 'staff_here':
      return {
        kind: 'staff',
        title: 'They work here',
        message: `${nothing} Staff cannot earn punches where they work.`,
      };
  }
}

// The digits of a reward ---------------------------------------------------------------

/** What the screen for the digits says under them. `waits`: seconds until this phone may try again. */
export type DigitsSaid = { tone: 'caution' | 'danger'; text: string; waits?: number };

export const digitsCopy = {
  title: "Type a reward's code",
  lead: 'The 4 digits under the code on their phone.',
  typed: 'Digits typed',
  wrong: {
    tone: 'caution',
    text: 'Nothing was used. No reward here has that code now. Ask them to read out the 4 digits on their screen.',
  },
  network: {
    tone: 'danger',
    text: 'No connection. Nothing was used. Check the connection, then type the code again.',
  },
  other: {
    tone: 'danger',
    text: 'Nothing was used. The fault is ours, not theirs. Type the code again.',
  },
} satisfies Record<string, string | DigitsSaid>;

/** After too many wrong ones on this phone. A scan works all the while. */
export function digitsWait(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `Too many wrong codes. Nothing was used. Scan their code, or type again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}

/** An event's ticket in front of the counter's camera: told from its form, and never sent. */
export const ticketHere = "That's an event ticket. Ask for their punch card.";

/** A scan that got no answer, or an error. A scan by itself never adds anything. */
export function connectionProblem(kind: string): Problem {
  return kind === 'network'
    ? {
        kind: 'offline',
        title: 'No connection',
        message: `${NOTHING} Check the connection, then try again.`,
      }
    : {
        kind: 'other',
        title: 'The code could not be checked',
        message: `${NOTHING} The fault is ours, not theirs. Try again.`,
      };
}

/** The scan said this code is recorded already, and then the first result could not be shown. */
export const recordedProblem = (kind: string): Problem => ({
  kind: kind === 'network' ? 'offline' : 'used',
  title: kind === 'network' ? 'No connection' : 'Code already recorded',
  message:
    kind === 'network'
      ? 'This code was already recorded, and nothing was added twice. Try again to see what was added.'
      : 'Nothing was added twice. For another order, ask them for the next code.',
});

// Tries with no answer ------------------------------------------------------------------

/**
 * An Add or a Redeem that got no answer. The server may have done it: the phone never says that
 * nothing was added, and the next scan of that person says what became of it.
 */
export type Unanswered = {
  payload: string;
  /** When the counter stopped waiting, on its own clock. */
  at: number;
  customerName: string;
  memberSince: string | null;
  card: CardState;
  /** Their newest visit here before it (`ScanOk`). */
  lastVisit?: ScanOk['lastVisit'];
  /** A scan has said what became of it: it is not asked about again. */
  told?: boolean;
} & (
  | { what: 'add'; drinks: number; /** With an event's second punches. */ punches?: number }
  | { what: 'redeem'; reward: CardReward }
);

/** After this long a card may have changed for any reason. */
export const UNANSWERED_MS = 30 * 60_000;

/** Until then the server may still be at work on a request that this phone has stopped. */
export const NOT_YET_MS = 60_000;

/** Whose code it was, as far as a counter knows: a code names the phone that shows it. */
type Holder = Pick<Unanswered, 'payload' | 'customerName' | 'memberSince'>;
const phoneOf = (payload: string) => payload.split(':')[1];

/** The same phone, or somebody who signed in again since: the same name and first visit here. */
export const samePerson = (a: Holder, b: Holder): boolean =>
  a.customerName === b.customerName &&
  (phoneOf(a.payload) === phoneOf(b.payload) ||
    (a.memberSince !== null && a.memberSince === b.memberSince));

/** The tries nobody knows the end of yet. */
export const stillOpen = (tries: readonly Unanswered[], now: number): Unanswered[] =>
  tries.filter((one) => !one.told && now - one.at <= UNANSWERED_MS);

/** "2 punches are", of an Add that got no answer. */
function punchesAre({ drinks, punches = drinks }: Extract<Unanswered, { what: 'add' }>): string {
  return `${punchCount(punches)} ${punches === 1 ? 'is' : 'are'}`;
}

/** No answer, and the code can no longer be sent again: only their card can say. */
export function unsureProblem(tried: Unanswered, reason: 'format' | 'device' | 'code'): Problem {
  const scan =
    reason === 'device'
      ? 'They have signed out since. Ask them to sign in again, then scan their new code'
      : 'The code has changed since. Scan their new code';
  return tried.what === 'add'
    ? {
        kind: 'unsure',
        title: 'It may have been added',
        message: `The first try got no answer. ${scan}: you see if the ${punchesAre(tried)} on their card.`,
      }
    : {
        kind: 'unsure',
        title: 'It may have been used',
        message: `The first try got no answer. ${scan}: you see if the reward was used.`,
      };
}

/** On the scanner, when the barista leaves a try that got no answer. */
export function unansweredNotice(tries: readonly Unanswered[]): string {
  const [tried] = tries;
  const names = [...new Set(tries.map((one) => shortName(one.customerName)))];
  if (!tried) return '';
  if (names.length > 1) {
    return `No answer yet for ${names.slice(0, -1).join(', ')} and ${names.at(-1)}. Scan their codes again to see what went through.`;
  }
  const who = shortName(tried.customerName);
  return tried.what === 'add'
    ? `No answer yet for ${who}. Scan their code again to see if the ${punchesAre(tried)} on the card.`
    : `No answer yet for ${who}. Scan their code again to see if the reward was used.`;
}

/** Digits that open nothing. After a Redeem with no answer they may be the ones it used up. */
export function digitsWrong(tries: readonly Unanswered[]): DigitsSaid {
  const redeem = tries.find((one) => one.what === 'redeem');
  if (!redeem) return digitsCopy.wrong;
  return {
    tone: 'caution',
    text: `No reward here has that code now. ${shortName(redeem.customerName)}'s may have been used by the last try. Their phone shows it.`,
  };
}

/** What became of a try with no answer. `yet`: that could still change. */
export type Settled = { tone: 'pink' | 'caution'; text: string; yet?: boolean };

/**
 * Told from the next scan of the same person, by their visits and not by the number on the card: a punch that
 * was added and given to a friend leaves the number as it was. `redeemed` is left out where the
 * server said only what is on the card.
 */
export function settle(
  tried: Unanswered,
  scan: Holder & Pick<ScanOk, 'card' | 'lastVisit' | 'redeemed'>,
  now: number,
): Settled | null {
  if (!samePerson(tried, scan) || now - tried.at > UNANSWERED_MS) return null;
  const { card, lastVisit, redeemed } = scan;
  const yet = now - tried.at < NOT_YET_MS;
  if (tried.what === 'redeem') {
    const { id, item } = tried.reward;
    if (card.rewards.some((reward) => reward.id === id)) {
      return yet
        ? { tone: 'caution', text: 'The reward is not used yet.', yet }
        : { tone: 'caution', text: 'The last try did not go through. The reward was not used.' };
    }
    return redeemed && !redeemed.includes(id)
      ? {
          tone: 'caution',
          text: 'The last try did not go through. The reward is no longer on their card.',
        }
      : { tone: 'pink', text: `The last try went through: ${item} was redeemed.` };
  }
  const { punches = tried.drinks } = tried;
  const added = punchCount(punches);
  const [is, was] = punches === 1 ? ['is', 'was'] : ['are', 'were'];
  const seen = tried.lastVisit ? Date.parse(tried.lastVisit.at) : 0;
  if (lastVisit === null || (lastVisit && Date.parse(lastVisit.at) <= seen)) {
    return yet
      ? { tone: 'caution', text: `The ${added} ${is} not on the card yet.`, yet }
      : {
          tone: 'caution',
          text: `The last try did not go through. The ${added} ${is} not on the card.`,
        };
  }
  if (lastVisit?.drinks !== tried.drinks) {
    return {
      tone: 'caution',
      text: 'The card has changed since the last try. Check it before you add more.',
    };
  }
  const { card: before } = tried;
  const moved = card.punches !== before.punches || card.rewards.length !== before.rewards.length;
  return {
    tone: 'pink',
    // They may have given it to a friend since: then it is not on this card.
    text: `The last try went through: the ${added} ${moved ? `${is} on the card` : `${was} added`} already.`,
  };
}

/** The first try had gone through with another number of drinks than the second. Both in punches. */
export const firstTryCounted = (added: number, asked: number): string =>
  `The first try had gone through with ${punchCount(added)}, so the ${asked} ${asked === 1 ? 'was' : 'were'} not added. To change it, undo and scan their next code.`;

/** Under the stepper when Add got no answer, or an error. The retry is safe. */
export const addFailed = (kind: string) =>
  kind === 'other'
    ? 'Nothing was added. The fault is ours. Tap Add again.'
    : 'No answer from Commotion. Tap Add again: it is never added twice.';

export const redeemFailed = (kind: string) =>
  kind === 'other'
    ? 'The reward was not used. The fault is ours. Tap Redeem again.'
    : 'No answer from Commotion. Tap Redeem again: a reward is never used twice.';

export const undoFailed = (kind: string) =>
  kind === 'other'
    ? 'Nothing was undone. The fault is ours. Tap Undo again.'
    : 'No answer from Commotion. Tap Undo again: it never comes off twice.';

const whatFailed = (kind: string) =>
  kind === 'network' ? 'Could not reach Commotion.' : 'Something went wrong.';

export const inviteFailed = (kind: string) =>
  `${whatFailed(kind)} Tap Send invite again. Nobody is added twice.`;

export function tooManyDrinks(maxDrinks: number): string {
  return `Nothing was added. This café allows up to ${maxDrinks} drinks for one scan. Check the number and add again.`;
}

export const undoRefusalCopy: Record<UndoRefusal, string> = {
  too_late:
    'More than 10 minutes have passed, so this punch cannot be undone. For anything older, message the Commotion team.',
  not_latest: 'They have had a newer visit since, so this one cannot be undone.',
  reward_used: 'A reward from this visit has been used, so it cannot be undone.',
  already_undone: 'This punch was already undone, so nothing more came off.',
  not_found: 'Commotion no longer has this punch, so there is nothing to undo.',
  other_cafe: 'This punch was added at another café. Only that café can undo it.',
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
        message: 'This number already uses Commotion. Scan their card instead.',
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
          '50 customers were added by number here today, the most for one day. Ask them to download Commotion and show their card.',
      };
  }
}

/** True when the message failed, and when this number was sent today's already. */
export const noInviteLine =
  'No new message went out. Ask them to download Commotion and sign in with this number.';

export const undoneAdd = 'That visit was undone. Tap Send invite to add it again.';
