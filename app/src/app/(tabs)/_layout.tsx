// The five customer tabs. Home is the first screen of the app, and opens without sign-in (D45).
import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar } from '../../components/AppTabBar';
import { colors } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="communities" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="leaderboard" />
    </Tabs>
  );
}
