// Keeps the first version to its own screens. It wraps every screen of a navigator, so a deep link,
// a typed route or a tap left over somewhere never draws a hidden screen: it goes to Home.
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, type ReactElement, type ReactNode } from 'react';

import { inFirstVersion, useFirstVersion } from '../lib/firstVersion';

function GoHome() {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      router.dismissTo('/' as Href);
    }, [router]),
  );
  return null;
}

function Gate({ allowed, children }: { allowed: boolean; children: ReactNode }) {
  const on = useFirstVersion();
  return on && !allowed ? <GoHome /> : children;
}

type LayoutProps = { route: { name: string }; children: ReactElement };

export const gateRootScreen = ({ route, children }: LayoutProps) => (
  <Gate allowed={inFirstVersion('root', route.name)}>{children}</Gate>
);

export const gateTabScreen = ({ route, children }: LayoutProps) => (
  <Gate allowed={inFirstVersion('tabs', route.name)}>{children}</Gate>
);
