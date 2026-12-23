import { useCallback, useEffect, useState } from 'react';

import { useAuth } from './auth';
import { mySignUp, type SignUp } from './signUp';

/** Nothing is left to ask in the simulated world: the name question goes by the profile. */
const SIMULATED: SignUp = { terms: null, name: '', finished: true, testLogin: false };

export type SignUpState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: SignUp };

/** What the signed-in person's sign-up still asks for (my_sign_up). Asks nothing while `on` is false. */
export function useSignUp(on = true): { signUp: SignUpState; retry: () => void } {
  const { client, userId, simulated } = useAuth();
  const [again, setAgain] = useState(0);
  const key = `${userId} ${again}`;
  const [read, setRead] = useState<{ key: string; state: SignUpState } | null>(null);

  useEffect(() => {
    if (!on || !client || !userId) return;
    let active = true;
    const keep = (state: SignUpState) => active && setRead({ key, state });
    mySignUp(client).then(
      (data) => keep({ status: 'ready', data }),
      () => keep({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [on, client, userId, key]);

  const retry = useCallback(() => setAgain((n) => n + 1), []);
  if (simulated) return { signUp: { status: 'ready', data: SIMULATED }, retry };
  return { signUp: read?.key === key ? read.state : { status: 'loading' }, retry };
}
