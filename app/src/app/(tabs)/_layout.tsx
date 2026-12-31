// The customer tabs, and the wallet's pages, which are reached by the ticket in the top bars and have
// no tab. The Leaderboard is in no tab bar while it is hidden, and its address goes to Explore. The app opens
// on Explore, without sign-in (D45): "/" leads there. Android's Back goes from any other tab to Explore, and
// from there out of the app.
import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar } from '../../components/AppTabBar';
import { gateTabScreen } from '../../components/FirstVersionGate';
import { useTellsWhere } from '../../lib/openCafeOnMap';
import { colors } from '../../theme';

export const unstable_settings = { anchor: 'explore' };

export default function TabsLayout() {
  useTellsWhere();
  return (
    <Tabs
      backBehavior="initialRoute"
      screenLayout={gateTabScreen}
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="communities" />
      <Tabs.Screen name="hangouts" />
      <Tabs.Screen name="leaderboard" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="index" />
    </Tabs>
  );
}
