// The line above the map: "3 hangouts near you this week." (5.18, 21.33), and for somebody who is not verified
// the events too, with what to do (5.19). A tap raises the list behind it. With nothing on it is not there.
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { colors, explore, space, tapTarget } from '../../theme';
import { Icon, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { NowDot } from './NearList';

export function NearLine({
  text,
  then,
  now,
  gutter,
  open,
  onPress,
}: {
  text: string;
  /** "Verify to join." With large text it is only spoken: the list says it first. */
  then: string | null;
  /** It says what is on now: the dot of the list stands before it, and is not spoken. */
  now: boolean;
  gutter: number;
  /** The list is up: a tap puts it away. */
  open: boolean;
  onPress: () => void;
}) {
  const large = useLargeText();
  return (
    <Pressable
      testID="near-line"
      accessibilityRole="button"
      accessibilityLabel={[text, then].filter(Boolean).join(' ')}
      accessibilityHint={open ? 'Closes the list' : 'Opens the list'}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.line,
        { paddingLeft: gutter },
        pressed ? styles.pressed : null,
      ]}
    >
      {now ? <NowDot /> : null}
      <Text
        variant="small"
        tabular
        numberOfLines={2}
        maxFontSizeMultiplier={explore.maxLabelScale}
        style={styles.words}
      >
        {large || !then ? text : `${text} ${then}`}
      </Text>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: {
    minHeight: tapTarget.regular,
    // The arrow stands under the icons above it.
    paddingRight: 22,
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
});
