// The router's tab bar drawn with Commotion's own (canvas TabBar): it only turns route names into
// tabs and back. The wallet is no tab: it is the ticket in the top bar.
import type { Tabs } from 'expo-router/js-tabs';
import { useEffect, type ComponentProps } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabShown } from '../lib/allCommunities';
import { colors } from '../theme';
import { TabBar, TABS, type TabKey } from './ui';

export type AppTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Home is the group's index route; the others are named after their tab. */
const routeFor = (tab: TabKey) => (tab === 'home' ? 'index' : tab);
const tabFor = (route: string) =>
  TABS.find(({ key }) => key === (route === 'index' ? 'home' : route))?.key;

export function AppTabBar({ state, emitter, navigateToTab }: AppTabBarProps) {
  const current = state.routes[state.index]!;
  const insets = useSafeAreaInsets();

  useEffect(() => tabShown(current.name), [current.name]);

  function select(tab: TabKey) {
    const route = state.routes.find((r) => r.name === routeFor(tab));
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== current.key && !event.defaultPrevented) navigateToTab(route.key);
  }

  // The wallet's pages have no tab bar (10.1). The phone's bottom edge is still kept clear.
  const tab = tabFor(current.name);
  return tab ? (
    <TabBar active={tab} onSelect={select} testID="tab-bar" />
  ) : (
    <View style={{ height: insets.bottom, backgroundColor: colors.bg }} />
  );
}
