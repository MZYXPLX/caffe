// Somebody signed out, deleted their account, or somebody else signed in: nothing of the person before stays
// on this phone's screens. What is saved on the phone goes with the device (device.ts) and the chats with their
// engine; this is the rest: an open sheet, a search, a filter, the pages open in the other tabs, and what a few
// modules remember between two screens.
import { useNavigation } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useEffect, useRef } from 'react';

import { forgetAllCommunities } from './allCommunities';
import { useAuthIfAny } from './auth';
import { somebodyLeft } from './departures';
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

type Stack = {
  type: string;
  key: string;
  index: number;
  routes: { key: string; name: string; state?: unknown }[];
};
type State = Pick<Stack, 'routes'>;

/** For the tabs, which are under every page: once the person is gone they start again. */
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
    somebodyLeft();
    // The pages they opened in the tabs. One over the tabs stays, such as "Your account is deleted": it says for
    // itself who may see it.
    const pages = navigation.getState() as State | undefined;
    const tabs = pages?.routes.find((route) => route.name === '(tabs)')?.state as State | undefined;
    for (const { state } of tabs?.routes ?? []) {
      const stack = state as Stack | undefined;
      if (stack?.type !== 'stack' || !stack.index) continue;
      const source = stack.routes[stack.index]!.key;
      navigation.dispatch({ ...StackActions.popToTop(), source, target: stack.key });
    }
  }, [known, person, navigation]);
}
