// The thin line over the buttons at the foot of a page: there is more of the page behind them. Only on a low
// phone or with large text, where the words may stop right above the buttons; the boards draw none on a usual one.
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { borderWidth, colors } from '../theme';
import { ROOMY_HEIGHT, useOverflow } from './counter/PinnedActions';
import { useLargeText } from './ui/textScale';

/** A low phone, or large text: not everything the boards draw fits on one screen. */
export function useLittleRoom(): boolean {
  const large = useLargeText();
  return useWindowDimensions().height < ROOMY_HEIGHT || large;
}

/** `measure` goes on the page that scrolls, `line` into the foot. It takes no room of its own. */
export function useFootLine() {
  const { over, measure } = useOverflow();
  const little = useLittleRoom();
  return {
    measure,
    line:
      over && little ? (
        <View pointerEvents="none" style={styles.line} testID="foot-line" />
      ) : null,
  };
}

const styles = StyleSheet.create({
  line: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
});
