// The "Sample data" mark (C1b, D105): the test database holds real cafés and communities by name,
// with invented ratings, reviews, visits and people, so a test build that reads it always says so.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { realDataOn } from '../data/realData';
import { getAppEnv } from './appEnv';
import { useAuth } from './auth';
import { getSupabase } from './supabase';

/** A call with no answer by now has failed, so the next return to the app asks again. */
export const ASK_TIMEOUT_MS = 10_000;

/** The server's yes or no, or null when it gave none. */
async function askServer(): Promise<boolean | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  try {
    const { data, error } = await getSupabase()
      .rpc('is_test_database')
      .abortSignal(controller.signal);
    return !error && typeof data === 'boolean' ? data : null;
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
  const onServer = prod || realDataOn() || client !== null;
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
      setAnswer(said);
    };
    void ask();
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void ask();
    });
    return () => {
      active = false;
      appState.remove();
    };
  }, [onServer]);

  return onServer && (answer ?? !prod);
}
