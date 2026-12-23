// "Location is off" over the top of the map (board 5.9), with the way to turn it on.
import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, explore, radii, space } from '../../theme';
import { Button, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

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
  // Beside large words the button leaves them one word a line, so it goes under them.
  const large = useLargeText();
  return (
    <View
      testID="location-off"
      style={[styles.banner, large ? styles.stacked : styles.row]}
      onLayout={(event) => onEnd(explore.bannerTop + Math.ceil(event.nativeEvent.layout.height))}
    >
      <Text
        variant="small"
        color="textMuted"
        maxFontSizeMultiplier={explore.maxLabelScale}
        style={large ? null : styles.words}
      >
        <Text variant="small" weight="semibold" maxFontSizeMultiplier={explore.maxLabelScale}>
          Location is off.
        </Text>{' '}
        {ranked ? 'Best ranked first, no walk times.' : 'No walk times.'}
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
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingRight: space[2],
  },
  stacked: {
    gap: space[2],
    paddingRight: space[4],
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
});
