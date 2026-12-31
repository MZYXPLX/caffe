// The router's tab bar drawn with Commotion's own (canvas TabBar): it only turns route names into
// tabs and back. The wallet is no tab: it is the ticket in the top bar.
import type { Tabs } from 'expo-router/js-tabs';
import { useEffect, type ComponentProps } from 'react';

import { tabShown } from '../lib/allCommunities';
import { forgetWayBack } from '../lib/openCafeOnMap';
import { TabBar, TABS, type TabKey } from './ui';

export type AppTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** A tab's route has its name. The wallet and "/" have none. */
const tabFor = (route: string) => TABS.find(({ key }) => key === route)?.key;

export function AppTabBar({ state, emitter, navigateToTab }: AppTabBarProps) {
  const current = state.routes[state.index]!;

  useEffect(() => {
    tabShown(current.name);
    if (current.name !== 'explore') forgetWayBack();
  }, [current.name]);

  function select(tab: TabKey) {
    const route = state.routes.find((r) => r.name === tab);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== current.key && !event.defaultPrevented) navigateToTab(route.key);
  }

  // The wallet's pages have no tab bar (10.1), nor has the moment before Explore. Those pages go down to the
  // phone's bottom edge, as the street of a reward does (10.4), and keep it clear themselves.
  const tab = tabFor(current.name);
  return tab ? <TabBar active={tab} onSelect={select} testID="tab-bar" /> : null;
}
