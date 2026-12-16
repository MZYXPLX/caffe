// The router's tab bar drawn with Commotion's own (canvas TabBar): it only turns route names into
// tabs and back.
import type { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';

import { TabBar, type TabKey } from './ui';

export type AppTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Home is the group's index route; the others are named after their tab. */
const routeFor = (tab: TabKey) => (tab === 'home' ? 'index' : tab);
const tabFor = (route: string) => (route === 'index' ? 'home' : route) as TabKey;

export function AppTabBar({ state, emitter, navigateToTab }: AppTabBarProps) {
  const current = state.routes[state.index]!;

  function select(tab: TabKey) {
    const route = state.routes.find((r) => r.name === routeFor(tab));
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== current.key && !event.defaultPrevented) navigateToTab(route.key);
  }

  return <TabBar active={tabFor(current.name)} onSelect={select} testID="tab-bar" />;
}
