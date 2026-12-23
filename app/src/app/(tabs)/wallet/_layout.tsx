// The Wallet tab: every punch card (canvas 8a), a card (8b) and its reward (8c), with the tab bar
// still showing. A link straight to a card or reward still has the cards under it.
import { Stack } from 'expo-router';

import { trackScreen } from '../../../components/states';

import { useReduceMotion } from '../../../lib/useReduceMotion';
import { colors } from '../../../theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function WalletLayout() {
  const reduceMotion = useReduceMotion();
  return (
    <Stack
      screenLayout={trackScreen}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        // Pages come in from the right (canvas Motion, "Open a page"); a fade with less motion.
        animation: reduceMotion === false ? 'slide_from_right' : 'fade',
      }}
    />
  );
}
