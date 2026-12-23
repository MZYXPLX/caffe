// What the server says as the app starts, in one question: the "Sample data" mark, and the oldest
// version it accepts (18.10). The mark (C1b, D105): the test database holds real cafés and communities by name,
// with invented ratings, reviews, visits and people, so a test build that reads it always says so.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { realDataOn } from '../data/realData';
import { getAppEnv } from './appEnv';
import { useAuth } from './auth';
import { getSupabase } from './supabase';
import { setOldestVersion } from './updateNeeded';

/** A call with no answer by now has failed, so the next return to the app asks again. */
export const ASK_TIMEOUT_MS = 10_000;

type Start = { test: boolean; oldest: string | null };

/** The server's answer, or null when it gave none. */
async function askServer(): Promise<Start | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  try {
    const { data, error } = await getSupabase().rpc('app_start').abortSignal(controller.signal);
    const said = (error ? null : data) as {
      test_database?: unknown;
      oldest_version?: unknown;
    } | null;
    if (typeof said?.test_database !== 'boolean') return null;
    const oldest = said.oldest_version;
    return { test: said.test_database, oldest: typeof oldest === 'string' ? oldest : null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether the app shows the mark. Never on the simulated world, whose names are invented. A dev or
 * staging build on the test server shows it from the first frame, unless the server says it is no
 * test database. Production shows it only if the server says it is one. Asked once per start, and
 * again on coming back to the app while there is no answer.
 */
export function useSampleDataMark(): boolean {
  const { client } = useAuth();
  const prod = getAppEnv() === 'prod';
  // With "Real data" off, a dev build can still sign in, and run the counter phone, on the test
  // server (D63); sign-in then has a client.
  const real = prod || realDataOn();
  const onServer = real || client !== null;
  const [answer, setAnswer] = useState<boolean | null>(null);

  useEffect(() => {
    if (!onServer) return;
    let active = true;
    let asking = false;
    let answered = false;
    const ask = async () => {
      if (asking || answered) return;
      asking = true;
      const said = await askServer();
      asking = false;
      if (!active || said === null) return;
      answered = true;
      setAnswer(said.test);
      // The simulated world has a switch of its own for this.
      if (real) setOldestVersion(said.oldest);
    };
    void ask();
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void ask();
    });
    return () => {
      active = false;
      appState.remove();
    };
  }, [onServer, real]);

  return onServer && (answer ?? !prod);
}
