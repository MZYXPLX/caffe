// The Explore tab: the map, its ranked list (canvas 5a), and over them a café's full page, with
// the tab bar still showing (canvas 4e). The picked café and the filters the map and the list
// share are kept here, so back from the page finds them as they were.
import { Stack } from 'expo-router';

import { tabPage } from '../../../components/SwipeBack';

import { ExploreStateProvider } from '../../../components/explore/selection';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { colors, duration } from '../../../theme';

// A link straight to a café page still has the map under it.
export const unstable_settings = { initialRouteName: 'index' };

export default function ExploreLayout() {
  const still = useReduceMotion() !== false;
  return (
    <ExploreStateProvider>
      <Stack
        screenLayout={tabPage}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
      >
        <Stack.Screen name="index" />
        {/* Map and List cross-fade (canvas Motion, "Map and List": fast). */}
        <Stack.Screen
          name="list"
          options={{ animation: 'fade', animationDuration: duration.fast }}
        />
        {/* The page rises from the sheet. */}
        <Stack.Screen
          name="cafe/[id]"
          options={
            still
              ? { animation: 'fade', animationDuration: duration.fast }
              : { animation: 'slide_from_bottom' }
          }
        />
      </Stack>
    </ExploreStateProvider>
  );
}
