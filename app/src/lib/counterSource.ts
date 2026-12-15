// Where the counter phone's screens get their answers (D51, D63): the test server, or the simulated
// world. One interface, two sources. Both answer the server's own functions, by name and in its
// shapes, so everything above this file (lib/counter, lib/staffVisits and the screens) is the same
// code for both and cannot tell which it is on. Production is always the server.
import { useCallback, useSyncExternalStore } from 'react';

import { simCounterSource } from '../data/sim';
import { useAuth } from './auth';
import {
  clearCounterConfig,
  getCounterConfig,
  saveCounterConfig,
  type CounterConfig,
  type OwnedCafe,
} from './counter';
import type { Database } from './database.types';
import type { TypedSupabaseClient } from './supabase';

type Functions = Database['public']['Functions'];

/** The functions the counter phone calls (supabase/README.md, "Counter functions"). */
export type CounterFunction =
  | 'is_owner_at'
  | 'register_counter_device'
  | 'revoke_counter_device'
  | 'counter_staff'
  | 'counter_unlock'
  | 'counter_lock'
  | 'staff_scan'
  | 'staff_record_visit'
  | 'staff_redeem_reward'
  | 'staff_undo_visit';

export type FunctionArgs<N extends CounterFunction> = Functions[N]['Args'];
export type FunctionReturns<N extends CounterFunction> = Functions[N]['Returns'];

export type RpcAnswer<T> = {
  data: T | null;
  /** The server's error, with its SQLSTATE. An empty code is no answer at all. */
  error: { code?: string | null; message?: string } | null;
};

export type CounterRpc = <N extends CounterFunction>(
  name: N,
  args: FunctionArgs<N>,
) => Promise<RpcAnswer<FunctionReturns<N>>>;

export type CounterSource = {
  rpc: CounterRpc;
  /** The cafés where a signed-in person is a current owner. Rejects when they cannot be read. */
  ownedCafes(userId: string): Promise<OwnedCafe[]>;

  /** The counter's clock, in milliseconds: idle time, blocks and undo are counted on it. */
  now(): number;
  /** Calls back when that clock jumps, as it can on the preview page. Returns a stop function. */
  watchClock(onChange: () => void): () => void;

  /** What this phone keeps once it is a café's counter; null while it is an ordinary phone. */
  loadSetUp(): Promise<CounterConfig | null>;
  saveSetUp(config: CounterConfig): Promise<void>;
  clearSetUp(): Promise<void>;
  /** Calls back with the set-up when it changes in any way but the two above, or by them. */
  watchSetUp(onChange: (config: CounterConfig | null) => void): () => void;
};

const neverChanges = () => () => {};

/** The server: caffe-dev in dev and staging. Null when Supabase is not configured. */
function serverCounterSource(client: TypedSupabaseClient | null): CounterSource {
  const rpc: CounterRpc = async (name, args) => {
    if (!client) return { data: null, error: { code: 'unconfigured' } };
    const { data, error } = await client.rpc(name, args);
    return { data: data as FunctionReturns<typeof name> | null, error };
  };
  return {
    rpc,

    async ownedCafes(userId) {
      if (!client) throw new Error('Supabase is not configured');
      const { data, error } = await client
        .from('cafe_staff')
        .select('cafe_id, cafes(name)')
        .eq('user_id', userId)
        .eq('role', 'owner')
        .is('removed_at', null);
      if (error) throw error;
      return (data ?? [])
        .map((row) => ({ cafeId: row.cafe_id, cafeName: row.cafes?.name ?? '' }))
        .filter((cafe) => cafe.cafeName !== '')
        .sort((a, b) => a.cafeName.localeCompare(b.cafeName));
    },

    now: () => Date.now(),
    watchClock: neverChanges,

    loadSetUp: getCounterConfig,
    saveSetUp: saveCounterConfig,
    clearSetUp: clearCounterConfig,
    watchSetUp: neverChanges,
  };
}

const unconfigured = serverCounterSource(null);
const perClient = new WeakMap<TypedSupabaseClient, CounterSource>();

/** One source for each client, so an effect that depends on it runs once. */
function serverSourceFor(client: TypedSupabaseClient | null): CounterSource {
  if (!client) return unconfigured;
  let source = perClient.get(client);
  if (!source) {
    source = serverCounterSource(client);
    perClient.set(client, source);
  }
  return source;
}

/** The source in use, the same as sign-in's. Null until that is known, right after launch. */
export function useCounterSource(): CounterSource | null {
  const { client, simulated, status } = useAuth();
  // Sign-in is simulated only in dev and staging (lib/auth), so production never gets the world.
  if (simulated) return simCounterSource;
  if (!client && status === 'loading') return null;
  return serverSourceFor(client);
}

const SECOND = 1000;

/**
 * The time on the counter's clock, rounded up to the second, so a count of minutes is never one
 * too many. It moves on by itself while `running`, and at
 * once when the clock jumps: what is counted down on screen follows the preview page's clock.
 */
export function useCounterNow(running: boolean): number {
  const source = useCounterSource();
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!running || !source) return () => {};
      const timer = setInterval(onChange, SECOND);
      const stop = source.watchClock(onChange);
      return () => {
        clearInterval(timer);
        stop();
      };
    },
    [source, running],
  );
  const read = () => Math.ceil((source?.now() ?? Date.now()) / SECOND) * SECOND;
  return useSyncExternalStore(subscribe, read, read);
}
