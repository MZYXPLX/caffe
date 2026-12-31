import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, screenGutter, space } from '../../theme';

/** Lower windows show the essentials only, so that nothing said stands under the pinned actions. */
export const ROOMY_HEIGHT = 760;

/** Whether a ScrollView has more than it shows: what it is given, and the answer. */
export function useOverflow() {
  const [room, setRoom] = useState(0);
  const [needs, setNeeds] = useState(0);
  return {
    room,
    needs,
    over: needs > room + 1,
    measure: {
      onLayout: ({ nativeEvent }: LayoutChangeEvent) => setRoom(nativeEvent.layout.height),
      onContentSizeChange: (_: number, height: number) => setNeeds(height),
    },
  };
}

/**
 * The actions of a counter screen, kept under what scrolls: with the largest text, on the smallest
 * phone, they are still in reach. The edge shows only while something is scrolled away under them.
 */
export function PinnedActions({
  over,
  style,
  children,
  testID,
}: {
  over: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View
      testID={testID}
      style={[
        styles.actions,
        over ? styles.edge : null,
        { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[6] },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    paddingTop: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.bg,
    backgroundColor: colors.bg,
  },
  edge: {
    borderTopColor: colors.line,
  },
});
