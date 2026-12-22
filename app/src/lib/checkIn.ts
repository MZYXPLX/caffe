// The check-in pass's clock and what a scan does to a card (CLAUDE.md "Check-in", "Rewards").
// Pure, so it is tested without drawing.

/** One code window: the pass shows a new code every 30 seconds. */
export const CODE_WINDOW_SECONDS = 30;
const WINDOW_MS = CODE_WINDOW_SECONDS * 1000;

/** The code window a moment falls in, counted from 1970, as TOTP counts its steps. */
export function windowAt(ms: number): number {
  return Math.floor(ms / WINDOW_MS);
}

/** Milliseconds until the next code: 30 000 at the very start of a window, never 0. */
export function msLeftInWindow(ms: number): number {
  return WINDOW_MS - (((ms % WINDOW_MS) + WINDOW_MS) % WINDOW_MS);
}

/** The countdown under the code, in whole seconds: 30 down to 1, then the next code's 30. */
export function secondsLeftInWindow(ms: number): number {
  return Math.ceil(msLeftInWindow(ms) / 1000);
}

/** How much of the window is left, 1 to just above 0: the pink bar's length. */
export function windowFractionLeft(ms: number): number {
  return msLeftInWindow(ms) / WINDOW_MS;
}

/**
 * Whether a code on screen has gone stale: its window has passed. The pass checks this when it
 * comes back from the background or the phone is unlocked, so an old code is never left showing.
 */
export function codeExpired(shownWindow: number, now: number): boolean {
  return windowAt(now) !== shownWindow;
}

/** What a visit's punches do to the card the success screen shows (canvas 7b). */
export type PunchLanding = {
  /** Slots on the card. */
  slots: number;
  /** Punches on the card before the visit. */
  before: number;
  /** Punches on the shown card after the visit: full if the visit filled it. */
  after: number;
  /** How many of those this visit added: they land one by one. */
  landed: number;
  /** Cards the visit filled, one reward each. */
  rewards: number;
  /** Punches on the new card after the last full one. */
  rest: number;
  /** Slots on that new card, when they are not those of the card shown. */
  restSlots?: number;
};

/**
 * One drink is one punch. A full card turns into a reward and the rest of the punches go on a
 * new card; a big group order can fill more than one card. The screen shows the first card the
 * visit filled, or the card it punched. Cards after the first have `nextSlots`: a started card keeps
 * its number of slots when the café changes them.
 */
export function landPunches(
  punchesBefore: number,
  slots: number,
  added: number,
  nextSlots = slots,
): PunchLanding {
  const size = Math.max(1, Math.round(slots));
  const next = Math.max(1, Math.round(nextSlots));
  // A full card has already turned into a reward, so a card holds at most one short of full.
  const before = Math.min(size - 1, Math.max(0, Math.round(punchesBefore)));
  const punches = Math.max(0, Math.round(added));
  const total = before + punches;
  if (total < size) {
    return { slots: size, before, after: total, landed: punches, rewards: 0, rest: 0 };
  }
  return {
    slots: size,
    before,
    after: size,
    landed: size - before,
    rewards: 1 + Math.floor((total - size) / next),
    rest: (total - size) % next,
    ...(next === size ? {} : { restSlots: next }),
  };
}

// ---------------------------------------------------------------------------------------------
// Checked in at an event (board 9.4). The numbers come from the world's rules (N7); these only
// say them.

const drinkWord = (n: number) => (n === 1 ? 'drink' : 'drinks');

/** "Checked in to Margin Notes at Juniper". */
export const eventHeadline = (community: string, cafe: string) =>
  `Checked in to ${community} at ${cafe}`;

/**
 * The line under the cups: "2 punches for 1 drink, double punch at this event." when the café's
 * perk doubled them, and what a scan with no drinks means. Null for drinks with no perk.
 */
export function eventPunchLine(drinks: number, bonusPunches: number): string | null {
  if (drinks <= 0) return 'No drinks on this scan, so no punches. Being there still counts.';
  if (bonusPunches <= 0) return null;
  const punches = drinks + bonusPunches;
  return `${punches} punches for ${drinks} ${drinkWord(drinks)}, double punch at this event.`;
}

/** Where a visit's XP came from, kept apart: event, drinks, and a first visit to the café. */
export type EventXpSplit = {
  event: number;
  drinks: number;
  drinkCount: number;
  firstVisit: number;
  /** A challenge the visit completed. */
  challenges?: number;
};

/** "30 for the event, 10 for your drink"; null when the visit added no XP. */
export function eventXpLine({
  event,
  drinks,
  drinkCount,
  firstVisit,
  challenges = 0,
}: EventXpSplit): string | null {
  const parts = [
    event > 0 ? `${event} for the event` : null,
    drinks > 0 ? `${drinks} for your ${drinkCount === 1 ? 'drink' : `${drinkCount} drinks`}` : null,
    firstVisit > 0 ? `${firstVisit} for your first visit here` : null,
    challenges > 0 ? `${challenges} for a challenge` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** Why an attendance paid no event XP (CLAUDE.md, Events), or null when it paid. */
export function noEventXpLine(
  reason: 'organiser' | 'staff' | 'daily_limit' | null,
  community: string,
  cafe: string,
): string | null {
  switch (reason) {
    case 'organiser':
      return `No event XP: you organise ${community}, and organisers earn none at their own events.`;
    case 'staff':
      return `No event XP: you work at ${cafe}, and its staff earn none at its events.`;
    case 'daily_limit':
      return 'No event XP: it counts 2 events a day, and you have had 2 today.';
    default:
      return null;
  }
}
