// Keeps the first version to its own screens, and every version away from the screens that are switched
// off: the phone number's while phone codes are off, and the Leaderboard's while it is hidden. It wraps
// every screen of a navigator, so a deep link, a typed route or a tap left over somewhere never draws a
// hidden screen: it goes to Explore, where the app opens.
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, type ReactElement, type ReactNode } from 'react';

import { inFirstVersion, switchedOff, useFirstVersion } from '../lib/firstVersion';
import { Afresh } from './Afresh';
import { TrackScreen } from './states';
import { WithSwipeBack } from './SwipeBack';

function GoToExplore() {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      router.dismissTo('/explore' as Href);
    }, [router]),
  );
  return null;
}

function Gate({
  allowed,
  off = false,
  children,
}: {
  allowed: boolean;
  off?: boolean;
  children: ReactNode;
}) {
  const on = useFirstVersion();
  return off || (on && !allowed) ? <GoToExplore /> : children;
}

type LayoutProps = {
  route: { name: string; key?: string };
  navigation?: unknown;
  children: ReactElement;
};

export const gateRootScreen = ({ route, navigation, children }: LayoutProps) => (
  <Gate allowed={inFirstVersion('root', route.name)} off={switchedOff(route.name)}>
    <WithSwipeBack route={route} navigation={navigation}>
      <TrackScreen navigation={navigation}>{children}</TrackScreen>
    </WithSwipeBack>
  </Gate>
);

/** The tabs that are one screen; the others have a stack, whose screens start afresh by themselves. */
const ONE_SCREEN = ['home', 'hangouts'];

export const gateTabScreen = ({ route, navigation, children }: LayoutProps) => (
  <Gate allowed={inFirstVersion('tabs', route.name)} off={switchedOff(route.name)}>
    <TrackScreen navigation={navigation}>
      {ONE_SCREEN.includes(route.name) ? <Afresh>{children}</Afresh> : children}
    </TrackScreen>
  </Gate>
);
