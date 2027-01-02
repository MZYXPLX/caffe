// The Explore tab: the map, its ranked list (canvas 5a), and a café's full page when it is opened from
// anywhere but the map, with the tab bar still showing (canvas 4e). The picked café and the filters the
// map and the list share are kept here, so back from the page finds them as they were.
import { Stack } from 'expo-router';

import { tabPage } from '../../../components/SwipeBack';

import { ExploreStateProvider } from '../../../components/explore/selection';
import { openOnce } from '../../../lib/openOnce';
import { colors, duration } from '../../../theme';

// A link straight to a café page still has the map under it.
export const unstable_settings = { initialRouteName: 'index' };

export default function ExploreLayout() {
  return (
    <ExploreStateProvider>
      <Stack
        UNSTABLE_router={openOnce}
        screenLayout={tabPage}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
      >
        <Stack.Screen name="index" />
        {/* Map and List cross-fade (canvas Motion, "Map and List": fast). */}
        <Stack.Screen
          name="list"
          options={{ animation: 'fade', animationDuration: duration.fast }}
        />
        {/* From the list or a link: a page like any other. On the map it is part of the café's surface. */}
        <Stack.Screen name="cafe/[id]" />
      </Stack>
    </ExploreStateProvider>
  );
}
