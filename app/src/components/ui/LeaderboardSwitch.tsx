import { StyleSheet, View } from 'react-native';

import { haptics } from '../../lib/haptics';
import { borderWidth, colors, radii, tapTarget } from '../../theme';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type LeaderboardView = 'people' | 'communities' | 'challenges';

export const LEADERBOARD_VIEWS: { key: LeaderboardView; label: string }[] = [
  { key: 'people', label: 'People' },
  { key: 'communities', label: 'Communities' },
  { key: 'challenges', label: 'Challenges' },
];

/**
 * The labels grow to 120% and no further, as tab labels stay put: "Communities" must fit a third
 * of a 360 screen. The words are spoken in full at any size.
 */
const LABEL_MAX_SCALE = 1.2;

export type LeaderboardSwitchProps = {
  value: LeaderboardView;
  onChange: (value: LeaderboardView) => void;
  testID?: string;
};

/**
 * The switch at the top of the Leaderboard tab (board 3.3): three equal segments on surface-inner;
 * the chosen one sits on surface with a 1px line border and weight 600.
 */
export function LeaderboardSwitch({ value, onChange, testID }: LeaderboardSwitchProps) {
  return (
    <View testID={testID} accessibilityRole="tablist" style={styles.switch}>
      {LEADERBOARD_VIEWS.map(({ key, label }) => {
        const chosen = key === value;
        return (
          <PressableScale
            key={key}
            testID={testID ? `${testID}-${key}` : undefined}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: chosen }}
            onPress={() => {
              if (chosen) return;
              haptics.light();
              onChange(key);
            }}
            style={[styles.segment, chosen ? styles.chosen : null]}
          >
            <Text
              variant="label"
              weight={chosen ? 'semibold' : 'regular'}
              numberOfLines={1}
              maxFontSizeMultiplier={LABEL_MAX_SCALE}
            >
              {label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular - 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: radii.switchSegment,
    borderWidth: borderWidth.hairline,
    borderColor: 'transparent',
  },
  chosen: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
});
