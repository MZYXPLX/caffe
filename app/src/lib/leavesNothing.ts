// Somebody signed out, deleted their account, or somebody else signed in: nothing of the person before stays
// on this phone's screens. What is saved on the phone goes with the device (device.ts) and the chats with their
// engine; this is the rest: an open sheet, a search, a filter, the pages open in the other tabs, and what a few
// modules remember between two screens.
import { useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { useEffect, useRef } from 'react';

import { forgetAllCommunities } from './allCommunities';
import { useAuthIfAny } from './auth';
import { forgetWayBack, takeAskedCafe } from './openCafeOnMap';
import { forgetPageChanges } from './pageChanges';
import { keepPicked } from './pickPhoto';
import { setRewardReady } from './rewardDot';
import { forgetStarting } from './startingHangout';
import { afterVerify } from './verify/gate';

/** What is kept between two screens, outside any of them. */
function forgetBetweenScreens(): void {
  forgetPageChanges();
  forgetAllCommunities();
  forgetWayBack();
  takeAskedCafe();
  forgetStarting();
  // What they wanted to do once verified is not for the next person.
  afterVerify(false);
  keepPicked(null);
  setRewardReady(false);
}

/** For the tabs, which are under every page: once the person is gone they start again, on Explore. */
export function useLeavesNothing(): void {
  const auth = useAuthIfAny();
  const navigation = useNavigation();
  const person = auth?.userId ?? null;
  const known = auth !== null && auth.status !== 'loading';
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!known) return;
    const before = last.current;
    last.current = person;
    if (!before || before === person) return;
    forgetBetweenScreens();
    // A page over the tabs stays, such as "Your account is deleted": it says for itself who may see it.
    // Expo Router takes a whole state only, and gives a route without a key a new one: that starts the tabs afresh.
    const state = navigation.getState();
    if (!state) return;
    navigation.dispatch(
      CommonActions.reset({
        ...state,
        routes: state.routes.map((route) =>
          route.name === '(tabs)' ? { name: route.name } : route,
        ),
      } as Parameters<typeof CommonActions.reset>[0]),
    );
  }, [known, person, navigation]);
}
