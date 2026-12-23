// The Leaderboard tab's page (page 11). The top bar and the switch stay the same pieces from one part
// to the next, so the switch slides. People (11.1) fills what is left under them with its own
// scrolling list; the other parts scroll under them, or with them where large text needs the room.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, screenGutter, space } from '../../theme';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { useLargeText } from '../ui/textScale';

export function BoardPage({
  top,
  ownScroll,
  children,
  testID,
}: {
  /** The top bar and the switch. */
  top: ReactNode;
  /** The part scrolls by itself: it gets the height that is left. */
  ownScroll: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const large = useLargeText();
  const gutter = { paddingHorizontal: screenGutter(width) };
  const head = [styles.top, gutter, { paddingTop: insets.top + space[2] }];
  if (large && !ownScroll) {
    return (
      <View style={styles.screen} testID={testID}>
        <ScreenScroll contentContainerStyle={styles.end}>
          <BlockTop />
          <View style={head}>{top}</View>
          <View style={gutter}>{children}</View>
        </ScreenScroll>
      </View>
    );
  }
  return (
    <View style={styles.screen} testID={testID}>
      <BlockTop />
      <View style={head}>{top}</View>
      {ownScroll ? (
        <View style={[styles.rest, gutter]}>{children}</View>
      ) : (
        <ScrollView style={styles.rest} contentContainerStyle={[styles.end, gutter]}>
          {children}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  top: {
    gap: space[4],
    paddingBottom: space[4],
  },
  rest: {
    flex: 1,
  },
  end: {
    flexGrow: 1,
    paddingBottom: space[8],
  },
});
