// What time it is, for the whole app. On a phone whose clock is wrong every code on "Show my card" would be refused
// (lib/totp: the server takes the one of this half minute or the one before it), and a hangout, a check-in, an
// event, a ticket or a reward would start and end too early or too late on the screen. So the app hears the time in
// every answer of the server and goes by that. Screens ask the data layer (dataNow), which asks here.
// Known for as long as the app runs: with no internet since it started, the phone's own clock counts.
// How long something took, or how old a link is, is measured on the phone's own clock and needs none of this.

/** A phone this close to the server has the right time: the rest is the way there and back. */
export const CLOSE_ENOUGH_MS = 5_000;
/** An answer that took longer says too little about when it was sent. */
const SLOW_ANSWER_MS = 8_000;

let ahead = 0;
const listeners = new Set<() => void>();
/** What the phone's clock read when the app heard, beside one that nobody can set. */
let heard = { clock: 0, steady: 0 };

/** `date`: the answer's own Date header, to the second. `sent` and `came`: by the phone's clock. */
export function hearServerTime(date: string | null | undefined, sent: number, came: number): void {
  const said = date ? Date.parse(date) : NaN;
  if (Number.isNaN(said) || came < sent || came - sent > SLOW_ANSWER_MS) return;
  const off = said + 500 - (sent + came) / 2;
  const before = ahead;
  ahead = Math.abs(off) < CLOSE_ENOUGH_MS ? 0 : off;
  heard = { clock: Date.now(), steady: performance.now() };
  if (Math.abs(ahead - before) >= CLOSE_ENOUGH_MS) listeners.forEach((listener) => listener());
}

/** Calls back when an answer of the server moved the app's time: what is on and what is over is asked again. */
export function watchTimeMoved(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * The phone's clock was set since: back, or by what it was behind. It counts again then, or a phone that put
 * itself right would be wrong by as much the other way until the next answer. Any other step forward can be sleep, in
 * which the steady clock stands still.
 */
function setSince(): boolean {
  const step = Date.now() - heard.clock - (performance.now() - heard.steady);
  return step < -CLOSE_ENOUGH_MS || Math.abs(step - ahead) < CLOSE_ENOUGH_MS;
}

/** Now, as the server has it. */
export const timeNow = (): number => {
  if (ahead !== 0 && setSince()) ahead = 0;
  return Date.now() + ahead;
};

export const dateNow = (): Date => new Date(timeNow());

/** Tests only. */
export const forgetServerTimeForTests = (): void => {
  ahead = 0;
};
