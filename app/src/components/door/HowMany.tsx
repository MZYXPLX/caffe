import { StyleSheet, View } from 'react-native';

import type { DoorCount } from '../../data';
import { HEADING_MAX_FONT_SCALE, space } from '../../theme';
import { styles as parts } from '../organiser/parts';
import { Text } from '../ui';
import { cameText, hereText } from './copy';

/** "9 of 14 here", or "came" once it is over, with a line that fills. Hosts are in neither number. */
export function HowMany({
  count,
  over = false,
  testID,
}: {
  count: DoorCount;
  over?: boolean;
  testID?: string;
}) {
  const share = count.guests > 0 ? Math.min(1, count.here / count.guests) : 0;
  return (
    <View style={styles.many}>
      <Text variant="code" tabular maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE} testID={testID}>
        {over ? cameText(count) : hereText(count)}
      </Text>
      <View style={parts.track} importantForAccessibility="no-hide-descendants">
        <View style={[parts.fillBar, { width: `${share * 100}%` }]} />
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({ many: { gap: 10 } });
