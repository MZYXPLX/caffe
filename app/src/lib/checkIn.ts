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
