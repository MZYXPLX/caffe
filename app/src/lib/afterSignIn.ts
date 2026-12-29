// Where a person goes once Google or Apple has signed them in: what is still to be asked (the terms,
// their name), then what they were doing. A web link opened while signed out counts as that too.
//
// The check of a new person ("Verify it's you") is not opened from here. The verification screens
// offer it themselves, once, over whatever screen the person came to, and closing it goes back to
// that screen. Opening it here as well would show it twice and lose the way back to a link.
import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { communitiesData } from '../data';
import { onwardOf, tripParams, type SignInTrip } from './signIn';
import type { SignUpStep } from './signUp';

/** The path a trip goes on to, as a link; null is Explore. */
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
 * Goes on from Explore with whatever is next, so Back never returns to a sign-in screen. Call it once
 * the person is signed in, and again from the terms and name screens with what is still missing.
 */
export function useGoOn() {
  const router = useRouter();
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
      router.dismissTo('/explore' as Href);
      if (needs) {
        const params = { ...tripParams(trip), ...(first ? { first: '1' } : {}) };
        router.push({ pathname: `/sign-in/${needs}`, params } as unknown as Href);
        return;
      }
      const next = onwardPath(trip);
      if (next) router.push(next as Href);
    },
    [router],
  );
}
