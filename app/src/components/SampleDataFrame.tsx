import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSampleDataMark } from '../lib/sampleData';
import { borderWidth, colors } from '../theme';
import { Text } from './ui';

type Above = {
  /** The status bar's height while the band shows, or null without the band. */
  statusBar: number | null;
  /** How far below the top of the window the screens begin: the status bar and the band. */
  height: number;
};

const NOTHING_ABOVE: Above = { statusBar: null, height: 0 };
const AboveContext = createContext<Above>(NOTHING_ABOVE);

/**
 * How far below the top of the window the screens begin, 0 without the band. Only for what
 * measures against the whole window: the keyboard, or a modal.
 */
export function useSpaceAbove(): number {
  return useContext(AboveContext).height;
}

/**
 * The "Sample data" band (C1b, D105), over every screen while the app reads the test database. The
 * band takes the status bar's space and its own, so everything under it is told its top inset is 0
 * and no screen has to know. Without the band nothing changes.
 */
export function SampleDataFrame({ children }: { children: ReactNode }) {
  const shows = useSampleDataMark();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const below = useMemo(() => (shows ? { ...insets, top: 0 } : insets), [shows, insets]);
  const above = useMemo(
    () => (shows ? { statusBar: insets.top, height } : NOTHING_ABOVE),
    [shows, insets.top, height],
  );
  return (
    <AboveContext.Provider value={above}>
      <View style={styles.frame}>
        <SafeAreaInsetsContext.Provider value={below}>
          <View style={styles.screens}>{children}</View>
        </SafeAreaInsetsContext.Provider>
        {/* Last in the tree and first on the screen, so a screen reader starts with the screen. */}
        {shows ? (
          <View
            style={[styles.top, { paddingTop: insets.top }]}
            onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          >
            <Band testID="sample-data-band" />
          </View>
        ) : null}
      </View>
    </AboveContext.Provider>
  );
}

/**
 * The same band for a React Native Modal, which draws in a window of its own over the first one and
 * dims it. Put it last in the modal; it lies exactly over the first and lets touches through.
 */
export function SampleDataBandInModal() {
  const { statusBar } = useContext(AboveContext);
  if (statusBar === null) return null;
  return (
    <View pointerEvents="none" style={[styles.top, styles.inModal, { paddingTop: statusBar }]}>
      <Band testID="sample-data-band-modal" />
    </View>
  );
}

function Band({ testID }: { testID: string }) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel="Sample data. The cafés and communities here are real places; ratings, reviews and people are invented for testing."
      style={styles.band}
    >
      <Text variant="label" weight="semibold" style={styles.words}>
        Sample data
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    flexDirection: 'column-reverse',
  },
  screens: {
    flex: 1,
  },
  top: {
    backgroundColor: colors.bg,
  },
  inModal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // 3 above and below the 18 line, the bottom edge included: 24 at normal text size.
  band: {
    paddingTop: 3,
    paddingBottom: 3 - borderWidth.hairline,
    backgroundColor: colors.surfaceInner,
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  words: {
    textAlign: 'center',
  },
});
