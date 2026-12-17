import { StyleSheet, View } from 'react-native';

import { borderWidth, colors, radii, space } from '../../theme';
import { Text } from './Text';
import { useLargeText } from './textScale';

export type ChallengeCardProps = {
  title: string;
  /** The XP it pays, once. */
  xp: number;
  done: number;
  total: number;
  /** Left of the footer, for example "3 of 5 neighbourhoods". */
  progress: string;
  /** Right of the footer, for example "Ends 31 Oct" or "Done 24 Oct". */
  when: string;
  /** Finished: the card takes a cyan border and the chip says the XP was added. */
  complete?: boolean;
  testID?: string;
};

/** A challenge with its XP chip, a progress bar and the footer, all in cyan (board 3.1). */
export function ChallengeCard({
  title,
  xp,
  done,
  total,
  progress,
  when,
  complete = false,
  testID,
}: ChallengeCardProps) {
  const large = useLargeText();
  const share = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  const chip = complete ? `+${xp} XP added` : `+${xp} XP`;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${title}, ${chip}, ${progress}, ${when}`}
      style={[styles.card, { borderColor: colors[complete ? 'cyan' : 'line'] }]}
    >
      <View style={[styles.head, large ? styles.headStacked : null]}>
        <Text weight="semibold" style={styles.title}>
          {title}
        </Text>
        <View style={[styles.chip, complete ? styles.chipFilled : null]}>
          <Text variant="label" weight="semibold" color={complete ? 'onNeon' : 'cyan'} tabular>
            {chip}
          </Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
      </View>
      <View style={styles.footer}>
        <Text variant="small" color="textMuted" tabular>
          {progress}
        </Text>
        <Text variant="small" color="textMuted">
          {when}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space[4],
    gap: space[3],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.card,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space[3],
  },
  headStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  title: {
    flexShrink: 1,
  },
  chip: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: space[2],
    borderWidth: borderWidth.hairline,
    borderColor: colors.cyan,
    borderRadius: radii.chip,
  },
  chipFilled: {
    backgroundColor: colors.cyan,
  },
  track: {
    height: space[2],
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.bar,
    backgroundColor: colors.cyan,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
});
