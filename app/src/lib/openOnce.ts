// A row tapped twice quickly must open its page once. Every stack of the app takes `openOnce`: a
// push of the page that is already in front changes nothing. It reads the navigator's own state, in
// the order the taps came in, so it holds on a slow phone, has no timer and leaves nothing blocked:
// after going back the page is not in front any more, and the next tap opens it.
//
// Expo Router's own ways do not fit. `navigate` and a singular page (`dangerouslySingular`) know a
// page by its path without what follows the "?", and a singular page also takes an earlier copy out
// from under the others, so Back from "person, hangout, same person" would skip a step.
//
// The other half is in TrackScreen (components/states): a page that is no longer in front takes no
// taps. It covers a tap that lands on the old page when the new one has sent people on (to sign-in).
import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

type StackRouter = NonNullable<ComponentProps<typeof Stack>['UNSTABLE_router']>;
type Params = Record<string, unknown>;

/** What Expo Router adds to a page's params for itself. */
const INTERNAL = '__internal';

/** The same params, whatever their order; one that is undefined counts as not given. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const given = (of: object) =>
    Object.entries(of).filter(([key, value]) => value !== undefined && !key.startsWith(INTERNAL));
  const left = given(a);
  return (
    left.length === given(b).length && left.every(([key, value]) => same(value, (b as Params)[key]))
  );
}

/** `UNSTABLE_router` of every stack: the page in front is not opened again over itself. */
export const openOnce: StackRouter = (original) => ({
  getStateForAction(state, action, options) {
    const page = action.payload as { name?: string; params?: object } | undefined;
    const front = state.routes[state.index ?? state.routes.length - 1];
    if (
      action.type === 'PUSH' &&
      (!action.target || action.target === state.key) &&
      front?.name === page?.name &&
      same(front?.params ?? {}, page?.params ?? {})
    ) {
      return { state, affectedRouteKey: front?.key };
    }
    return original.getStateForAction(state, action, options);
  },
});
