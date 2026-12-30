// "Location is off" over the top of the map (board 5.9), with the way to turn it on.
import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, explore, radii, space } from '../../theme';
import { Button, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

/** How far down the map it usually ends, until it is measured. */
export const USUAL_BANNER_END = 74;

export function LocationOffBanner({
  ranked,
  onTurnOn,
  onEnd,
}: {
  /** Whether any café has a rank yet: without one there is no ranking to speak of. */
  ranked: boolean;
  onTurnOn: () => void;
  /** How far down the map it ends, so the card over the map stays clear of it. */
  onEnd: (end: number) => void;
}) {
  // With large text it says only the first sentence, so that the café in front stays clear of it. The line
  // over the map says the same, and a screen reader still says all of it.
  const more = ranked ? 'Best ranked first, no walk times.' : 'No walk times.';
  const large = useLargeText();
  return (
    <View
      testID="location-off"
      style={styles.banner}
      onLayout={(event) => onEnd(explore.bannerTop + Math.ceil(event.nativeEvent.layout.height))}
    >
      <Text
        variant="small"
        color="textMuted"
        maxFontSizeMultiplier={explore.maxLabelScale}
        style={styles.words}
        accessibilityLabel={`Location is off. ${more}`}
      >
        <Text variant="small" weight="semibold" maxFontSizeMultiplier={explore.maxLabelScale}>
          Location is off.
        </Text>
        {large ? null : ` ${more}`}
      </Text>
      <Button label="Turn on" size="compact" onPress={onTurnOn} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    top: explore.bannerTop,
    paddingVertical: space[2],
    paddingLeft: space[4],
    paddingRight: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
});
