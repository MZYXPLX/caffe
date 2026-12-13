// What the counter's scan, result and undo screens work out and say. All pure, so it is tested.
// The server decides everything; these previews only describe what it will do or did.
import { counterCopy } from './counter';
import type { PassProblem, Recorded, RecordResult, UndoRefusal } from './staffVisits';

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
  /** Punches on the card after the visit. */
  punchesAfter: number;
  punchesAdded: number;
  rewardsCreated: number;
  xpAdded: number;
  /** When this phone heard it was recorded (the phone's clock). */
  recordedAt: number;
  /** The barista who recorded it. */
  by: string;
};

export function lastVisitFrom(
  record: Recorded,
  by: string,
  previous: LastVisit | null,
  now = Date.now(),
): LastVisit {
  // A repeat of the visit already held keeps its time and barista.
  if (previous && previous.visitId === record.visitId) return previous;
  return {
    visitId: record.visitId,
    customerName: record.customerName,
    brandName: record.card.brandName,
    slots: record.card.slots,
    punchesAfter: record.card.punches,
    punchesAdded: record.punchesAdded,
    rewardsCreated: record.rewardsCreated,
    xpAdded: record.xpAdded,
    recordedAt: now,
    by,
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
  return { total: drinksXp + firstVisitXp, firstVisitXp };
}

/** The card after `drinks` more punches: each full card becomes a reward and a new card starts. */
export function cardPreview(punches: number, slots: number, drinks: number) {
  const total = punches + drinks;
  return { rewards: Math.floor(total / slots), after: total % slots };
}

export type CellState = 'filled' | 'new' | 'empty';

/** The current card's slots: punched, about to be punched, or empty. */
export function cardCells(punches: number, slots: number, drinks: number): CellState[] {
  return Array.from({ length: slots }, (_, i) =>
    i < punches ? 'filled' : i < punches + drinks ? 'new' : 'empty',
  );
}

/** The punches on the card before a visit, from the card after it. */
export function punchesBefore(
  visit: Pick<LastVisit, 'punchesAfter' | 'punchesAdded' | 'rewardsCreated' | 'slots'>,
): number {
  return visit.punchesAfter + visit.rewardsCreated * visit.slots - visit.punchesAdded;
}

export const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');
export const punchCount = (n: number) => `${n} ${punchWord(n)}`;

const isUnnamed = (name: string) => name === 'Caffe member';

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

export function cardLine(brandName: string, punches: number, slots: number): string {
  return `${brandName} card ${punches} of ${slots} · ${slots - punches} more for a reward`;
}

export function previewLine(punches: number, slots: number, drinks: number): string {
  const { rewards, after } = cardPreview(punches, slots, drinks);
  const adds = `Adds ${punchCount(drinks)}.`;
  if (rewards === 0) return `${adds} Card goes to ${after} of ${slots}.`;
  if (rewards === 1 && after === 0) {
    return `${adds} Card goes to ${slots} of ${slots}, a reward will be ready.`;
  }
  const ready = rewards === 1 ? 'A reward' : `${rewards} rewards`;
  return `${adds} ${ready} will be ready and the card goes to ${after} of ${slots}.`;
}

export function xpLine(customerName: string, xp: { total: number; firstVisitXp: number }): string {
  const who = shortName(customerName);
  if (xp.total === 0) return `No more XP for ${who} here today.`;
  const bonus = xp.firstVisitXp ? `, including ${xp.firstVisitXp} for a first visit` : '';
  return `+${xp.total} XP for ${who}${bonus}.`;
}

/** The "Added" row on the punches added screen. */
export function addedLine(visit: LastVisit): string {
  const added = punchCount(visit.punchesAdded);
  const { rewardsCreated: rewards, punchesAfter: after, slots } = visit;
  if (rewards === 0) return `${added}, card now ${after} of ${slots}`;
  const ready = `${rewards} ${rewards === 1 ? 'reward' : 'rewards'} ready`;
  return after === 0
    ? `${added}, ${ready}`
    : `${added}, ${ready}, new card at ${after} of ${slots}`;
}

export function undoTitle(visit: LastVisit): string {
  return `Undo ${punchCount(visit.punchesAdded)} for ${shortName(visit.customerName)}?`;
}

/** What an undo takes back, worked out from the record result. */
export function undoBody(visit: LastVisit): string {
  const owner = isUnnamed(visit.customerName)
    ? "This customer's"
    : `${shortName(visit.customerName)}'s`;
  const parts = [
    `${owner} ${visit.brandName} card goes back to ${punchesBefore(visit)} of ${visit.slots}`,
  ];
  if (visit.rewardsCreated === 1) parts.push('the reward is removed');
  if (visit.rewardsCreated > 1) parts.push(`the ${visit.rewardsCreated} rewards are removed`);
  if (visit.xpAdded > 0) parts.push(`the ${visit.xpAdded} XP from this visit is taken off`);
  const last = parts.pop();
  const list = parts.length ? `${parts.join(', ')} and ${last}` : last;
  return `${list}. You cannot redo this.`;
}

export function undoneNotice(customerName: string, punches: number, slots: number): string {
  const owner = isUnnamed(customerName) ? 'The' : `${shortName(customerName)}'s`;
  return `Undone. ${owner} card is back to ${punches} of ${slots}.`;
}

// Statuses ------------------------------------------------------------------------------

export type Problem = { title: string; message: string };

type Refused = PassProblem | Extract<RecordResult, { status: 'staff_here' }>;

/** A scan or record that added nothing. */
export function scanProblem(result: Refused): Problem {
  switch (result.status) {
    case 'invalid_pass':
      return {
        format: {
          title: 'Not a Caffe code',
          message: 'Ask them to open Check in in the Caffe app and show that code.',
        },
        device: {
          title: 'Signed out of Caffe',
          message: 'Ask them to sign in again on their phone, then show the new code.',
        },
        code: {
          title: 'That code is out of date',
          message: 'Ask them to show the code on their screen now. A screenshot does not work.',
        },
      }[result.reason];
    case 'code_used':
      return {
        title: 'Code already used',
        message: 'This code was used at another café. Ask for the next code.',
      };
    case 'undone':
      return {
        title: 'That punch was undone',
        message: 'This code was for a visit that was undone. Ask for the next code.',
      };
    case 'staff_here':
      return {
        title: 'They work here',
        message: 'Staff cannot earn punches or XP where they work. Nothing was added.',
      };
  }
}

export function connectionProblem(kind: string): Problem {
  return kind === 'network'
    ? { title: 'No connection', message: counterCopy.network }
    : { title: 'Something went wrong', message: counterCopy.other };
}

/** Under the Add button when recording did not reach the server. The retry is safe. */
export function addFailed(kind: string): string {
  const what = kind === 'network' ? 'Could not reach Caffe.' : 'Something went wrong.';
  return `${what} Tap Add again. The same code is never counted twice.`;
}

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
