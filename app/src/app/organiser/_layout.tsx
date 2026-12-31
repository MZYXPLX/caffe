// The organiser's area of one community (page 13), over the tabs. Pages come in from the right;
// what closes with X (13.2, 13.3, 13.8, the scanner 11.4) rises from the bottom. With less motion, a fade.
import { Stack } from 'expo-router';

import { trackScreen } from '../../components/states';

import { openOnce } from '../../lib/openOnce';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors } from '../../theme';

export default function OrganiserLayout() {
  const reduceMotion = useReduceMotion();
  const still = reduceMotion !== false;
  const rise = still ? 'fade' : 'slide_from_bottom';
  return (
    <Stack
      UNSTABLE_router={openOnce}
      screenLayout={trackScreen}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: still ? 'fade' : 'slide_from_right',
      }}
    >
      <Stack.Screen name="[communityId]/edit" options={{ animation: rise }} />
      <Stack.Screen name="[communityId]/announce" options={{ animation: rise }} />
      <Stack.Screen name="[communityId]/event/[eventId]/change" options={{ animation: rise }} />
      <Stack.Screen name="[communityId]/event/[eventId]/scan" options={{ animation: rise }} />
    </Stack>
  );
}
