// The code on "Show my card" is made from the time (lib/totp), and the server takes the one of this half minute
// or the one before it. On a phone whose clock is wrong every code would be refused, and nothing on either
// screen could say why. So the app hears the time in every answer of the server and makes codes from that.
// Known for as long as the app runs: with no internet since it started, the phone's own clock counts.

/** A phone this close to the server has the right time: the rest is the way there and back. */
export const CLOSE_ENOUGH_MS = 5_000;
/** An answer that took longer says too little about when it was sent. */
const SLOW_ANSWER_MS = 8_000;

let ahead = 0;
/** What the phone's clock read when the app heard, beside one that nobody can set. */
let heard = { clock: 0, steady: 0 };

/** `date`: the answer's own Date header, to the second. `sent` and `came`: by the phone's clock. */
export function hearServerTime(date: string | null | undefined, sent: number, came: number): void {
  const said = date ? Date.parse(date) : NaN;
  if (Number.isNaN(said) || came < sent || came - sent > SLOW_ANSWER_MS) return;
  const off = said + 500 - (sent + came) / 2;
  ahead = Math.abs(off) < CLOSE_ENOUGH_MS ? 0 : off;
  heard = { clock: Date.now(), steady: performance.now() };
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

/** Now, for the code on the pass. */
export const codeNow = (): number => {
  if (ahead !== 0 && setSince()) ahead = 0;
  return Date.now() + ahead;
};

/** Tests only. */
export const forgetServerTimeForTests = (): void => {
  ahead = 0;
};
