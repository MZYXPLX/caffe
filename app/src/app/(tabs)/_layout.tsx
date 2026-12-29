// The customer tabs, and the wallet's pages, which are reached by the ticket in the top bars and have
// no tab. The Leaderboard is in no tab bar while it is hidden, and its address goes to Home. Home is the first screen of the app, and opens without sign-in (D45).
import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar } from '../../components/AppTabBar';
import { gateTabScreen } from '../../components/FirstVersionGate';
import { colors } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenLayout={gateTabScreen}
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="communities" />
      <Tabs.Screen name="hangouts" />
      <Tabs.Screen name="leaderboard" />
      <Tabs.Screen name="wallet" />
    </Tabs>
  );
}
