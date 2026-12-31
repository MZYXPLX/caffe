// The Leaderboard tab (page 11): the board with its switch (11.1 to 11.3), one challenge (11.4)
// and past seasons (11.5), with the tab bar still showing. A link straight to a page still has
// the board under it.
import { Stack } from 'expo-router';

import { tabPage } from '../../../components/SwipeBack';

import { openOnce } from '../../../lib/openOnce';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { colors } from '../../../theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function LeaderboardLayout() {
  const reduceMotion = useReduceMotion();
  return (
    <Stack
      UNSTABLE_router={openOnce}
      screenLayout={tabPage}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        // Pages come in from the right (board 19.1, "Open a page"); a fade with less motion.
        animation: reduceMotion === false ? 'slide_from_right' : 'fade',
      }}
    />
  );
}
