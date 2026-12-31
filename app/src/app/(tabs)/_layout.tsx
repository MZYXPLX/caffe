// The customer tabs, and the wallet's pages, which are reached by the ticket in the top bars and have
// no tab. The Leaderboard is in no tab bar while it is hidden, and its address goes to Explore. The app opens
// on Explore, without sign-in (D45): "/" leads there. Android's Back goes from any other tab to Explore, and
// from there out of the app.
import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar } from '../../components/AppTabBar';
import { gateTabScreen } from '../../components/FirstVersionGate';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { useTellsWhere } from '../../lib/openCafeOnMap';
import { colors } from '../../theme';

const SCREENS = [
  'home',
  'explore',
  'communities',
  'hangouts',
  ...(LEADERBOARD_SHOWN ? ['leaderboard'] : []),
  'wallet',
  'index',
];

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
      {SCREENS.map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
