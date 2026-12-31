// The Communities tab: the list (12.1, 12.2), and over it a community's page (12.3 to 12.5, 12.8) and the
// most visited ones (12.24), with the tab bar still showing. An event's page, the settings and Report are drawn without the
// tab bar, so they live in the root stack at app/communities, on the same paths.
import { Stack } from 'expo-router';

import { tabPage } from '../../../components/SwipeBack';

import { openOnce } from '../../../lib/openOnce';
import { colors } from '../../../theme';

// A link straight to a community still has the list under it.
export const unstable_settings = { initialRouteName: 'index' };

export default function CommunitiesLayout() {
  return (
    <Stack
      UNSTABLE_router={openOnce}
      screenLayout={tabPage}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]/index" />
      <Stack.Screen name="most-visited" />
    </Stack>
  );
}
