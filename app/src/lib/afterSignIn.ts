// Where a person goes once Google or Apple has signed them in: what is still to be asked (the terms,
// their name), the check of a new person, then what they were doing.
import { useRootNavigationState, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { communitiesData } from '../data';
import { onwardOf, tripParams, type SignInTrip } from './signIn';
import type { SignUpStep } from './signUp';

type NavState = { routeNames?: string[]; routes?: { state?: NavState }[] } | undefined;

/** Every screen the app has at its first two levels, where the root screens are. */
const screensOf = (state: NavState): string[] => [
  ...(state?.routeNames ?? []),
  ...(state?.routes ?? []).flatMap((route) => route.state?.routeNames ?? []),
];

/**
 * The check of a new person, once, right after their first sign-up: the verification screens'
 * `/verify`, with `next` for where they were going. Null while this version has no such screen.
 */
export function verifyStep(state: NavState, next: string | null): Href | null {
  const there = screensOf(state).some((name) => name === 'verify' || name === 'verify/index');
  if (!there) return null;
  return { pathname: '/verify', params: next ? { next } : {} } as unknown as Href;
}

/** The path a trip goes on to, as a link; null is Home. */
export function onwardPath(trip: SignInTrip): string | null {
  const onward = onwardOf(trip);
  if (!onward) return null;
  if (onward.pathname === '/communities/[id]') return `/communities/${onward.params!.id}`;
  if (onward.pathname === '/sign-in/welcome') {
    return `/sign-in/welcome?invite=${encodeURIComponent(onward.params!.invite)}`;
  }
  return onward.pathname;
}

/** What the screens after sign-in hand on. `first`: this person has only just signed up. */
export type AfterTrip = SignInTrip & { first?: string };

/**
 * Goes on from Home with whatever is next, so Back never returns to a sign-in screen. Call it once
 * the person is signed in, and again from the terms and name screens with what is still missing.
 */
export function useGoOn() {
  const router = useRouter();
  const state = useRootNavigationState() as NavState;
  return useCallback(
    async (from: SignInTrip, { needs, first }: SignUpStep) => {
      let trip = from;
      if (from.community && needs !== 'terms') {
        // From a community's link the person is a member as soon as they are signed in (6.8). When
        // the invite has stopped working by then, or nothing answered, its own screen says so.
        const joined = await communitiesData()
          .joinFromInvite(from.community)
          .catch(() => null);
        const next = joined?.ok
          ? `/communities/${joined.communityId}`
          : `/i/${encodeURIComponent(from.community)}`;
        trip = { ...from, community: undefined, next };
      }
      router.dismissTo('/' as Href);
      if (needs) {
        const params = { ...tripParams(trip), ...(first ? { first: '1' } : {}) };
        router.push({ pathname: `/sign-in/${needs}`, params } as unknown as Href);
        return;
      }
      const next = onwardPath(trip);
      const check = first ? verifyStep(state, next) : null;
      if (check) router.push(check);
      else if (next) router.push(next as Href);
    },
    [router, state],
  );
}
