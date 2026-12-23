// What the simulated counter holds in memory only, gone when the world starts again: something the
// simulated server is to run into once (the connection drops, an invite does not go out, or another
// phone changes the world just before a call), and the code read last. The boards and the simulated
// scan set it, so what the screen then says is the rules' own answer and never made up.
import type { CounterFunction } from '../../lib/counterSource';
import type { World } from './types';

/**
 * The calls a counter phone makes: the server's functions, and staff-add-customer. And the one a
 * customer's phone makes with a printed card.
 */
export type CallName = CounterFunction | 'add_customer' | 'use_card';

export type Meanwhile =
  | 'offline'
  /** The server did it, and its answer never came. */
  | 'answerLost'
  | 'inviteFails'
  | ((world: World, now: number) => Partial<World> | null);

let next: { before: CallName; happens: Meanwhile } | null = null;
let code: string | null = null;

export function beforeNext(before: CallName, happens: Meanwhile): void {
  next = { before, happens };
}

/** What happens before this call, if anything. Taken: it happens once. */
export function takeMeanwhile(name: CallName): Meanwhile | null {
  if (next?.before !== name) return null;
  const { happens } = next;
  next = null;
  return happens;
}

/** The scanner read this code: "Same code again" hands it over once more. */
export function keepCode(payload: string): void {
  code = payload;
}

export const lastCode = () => code;

/** The world started again. */
export function forgetMeanwhile(): void {
  next = null;
  code = null;
}
