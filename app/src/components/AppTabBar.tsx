// The router's tab bar drawn with Commotion's own (canvas TabBar): it only turns route names into
// tabs and back. In the first version Home is the only tab (lib/firstVersion).
import type { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_WITH_ONE_TAB, useFirstVersion } from '../lib/firstVersion';
import { colors } from '../theme';
import { TabBar, type TabKey } from './ui';

export type AppTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Home is the group's index route; the others are named after their tab. */
const routeFor = (tab: TabKey) => (tab === 'home' ? 'index' : tab);
const tabFor = (route: string) => (route === 'index' ? 'home' : route) as TabKey;

const ONLY_HOME: readonly TabKey[] = ['home'];

export function AppTabBar({ state, emitter, navigateToTab }: AppTabBarProps) {
  const current = state.routes[state.index]!;
  const firstVersion = useFirstVersion();
  const insets = useSafeAreaInsets();

  function select(tab: TabKey) {
    const route = state.routes.find((r) => r.name === routeFor(tab));
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== current.key && !event.defaultPrevented) navigateToTab(route.key);
  }

  if (firstVersion) {
    // The wallet's pages have no tab bar (10.1). The phone's bottom edge is still kept clear.
    return TAB_BAR_WITH_ONE_TAB && current.name === 'index' ? (
      <TabBar active="home" only={ONLY_HOME} onSelect={select} testID="tab-bar" />
    ) : (
      <View style={{ height: insets.bottom, backgroundColor: colors.bg }} />
    );
  }

  return <TabBar active={tabFor(current.name)} onSelect={select} testID="tab-bar" />;
}
