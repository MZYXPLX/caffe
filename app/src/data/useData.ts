import { useEffect, useState } from 'react';

export type Loaded<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

/** Runs `load` and follows it. Pass a memoised function: a new one starts over. */
export function useData<T>(load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ load: () => Promise<T>; result: Loaded<T> } | null>(null);

  useEffect(() => {
    let active = true;
    const keep = (result: Loaded<T>) => {
      if (active) setState({ load, result });
    };
    load().then(
      (data) => keep({ status: 'ready', data }),
      () => keep({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [load]);

  // A result for an earlier `load` is not shown: that would flash the wrong thing.
  return state?.load === load ? state.result : { status: 'loading' };
}
