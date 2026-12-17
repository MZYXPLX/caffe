import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { blockTop } from './streets/blockTop';
import { StreetCanvasLoader } from './StreetCanvasLoader';

/** The board draws the street 390 by 220. */
const BOARD = { width: 390, height: 220 };

export type BlockTopProps = {
  /** Defaults to the screen's width. */
  width?: number;
  testID?: string;
};

/**
 * A faded piece of the night map behind the top of a screen (board 3.10). Put it first inside
 * the screen's scroll content: it sits behind the header, scrolls away with the page and never
 * sits behind body text. It scales with the screen's width, keeping the board's shape.
 * Decorative: hidden from screen readers and from touches.
 */
export function BlockTop({ width: given, testID }: BlockTopProps) {
  const window = useWindowDimensions();
  const width = given ?? window.width;
  const height = Math.round((width * BOARD.height) / BOARD.width);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.top, { height }]}
    >
      <StreetCanvasLoader scene={blockTop} width={width} height={height} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
  },
});
