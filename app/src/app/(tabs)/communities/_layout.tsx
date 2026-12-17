// The Communities tab: the list (12.1, 12.2), and over it a community's page (12.3 to 12.5, 12.8),
// its settings (12.9) and an event's page (12.6, 12.12, 12.13), with the tab bar still showing.
import { Stack } from 'expo-router';

import { colors } from '../../../theme';

// A link straight to a community or an event still has the list under it.
export const unstable_settings = { initialRouteName: 'index' };

export default function CommunitiesLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]/index" />
      <Stack.Screen name="[id]/settings" />
      <Stack.Screen name="event/[id]" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="report" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
