// The Explore tab: the map, and over it a café's full page, with the tab bar still showing
// (canvas 4e). The picked café is kept here, so back from the page finds it still picked.
import { Stack } from 'expo-router';

import { ExploreStateProvider } from '../../../components/explore/selection';
import { colors } from '../../../theme';

// A link straight to a café page still has the map under it.
export const unstable_settings = { initialRouteName: 'index' };

export default function ExploreLayout() {
  return (
    <ExploreStateProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        {/* The page rises from the sheet. */}
        <Stack.Screen name="cafe/[id]" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </ExploreStateProvider>
  );
}
