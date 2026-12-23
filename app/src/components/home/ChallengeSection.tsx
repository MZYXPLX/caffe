// Challenges in cyan: the one under way, or one to start. XP only, never punches.
import { StyleSheet, View } from 'react-native';

import type { Challenge, ChallengeSuggestion } from '../../data';
import { dayMonth } from '../../lib/dates';
import { borderWidth, colors, home, radii, space } from '../../theme';
import { Button, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { CardLink, HomeSection } from './shared';

export function ChallengeSection({
  challenge,
  count,
  onOpen,
}: {
  challenge: Challenge;
  /** Challenges under way, this one included. */
  count: number;
  onOpen: () => void;
}) {
  const large = useLargeText();
  const { title, xp, done, goal, unit, endsAt } = challenge;
  const progress = `${done} of ${goal} ${unit}`;
  const ends = `Ends ${dayMonth(new Date(endsAt))}`;
  return (
    <HomeSection
      title="Challenges"
      link={count > 1 ? { label: `All ${count}`, onPress: onOpen } : undefined}
    >
      <CardLink
        label={`${title}, ${xp} XP, ${progress}, ${ends.toLowerCase()}`}
        onPress={onOpen}
        style={styles.card}
        testID="home-challenge"
      >
        <View style={[styles.top, large ? styles.stacked : null]}>
          <Text weight="semibold" style={large ? null : styles.title}>
            {title}
          </Text>
          <XpChip xp={xp} />
        </View>
        <View style={styles.track}>
          <View
            testID="challenge-progress"
            style={[styles.fill, { width: `${Math.round((100 * done) / goal)}%` }]}
          />
        </View>
        <View style={styles.foot}>
          <Text variant="small" color="textMuted" tabular>
            {progress}
          </Text>
          <Text variant="small" color="textMuted" tabular>
            {ends}
          </Text>
        </View>
      </CardLink>
    </HomeSection>
  );
}

export function SuggestionSection({
  suggestion,
  onStart,
}: {
  suggestion: ChallengeSuggestion;
  onStart: () => void;
}) {
  const large = useLargeText();
  return (
    <HomeSection title="A challenge to start">
      <View style={[styles.card, styles.suggestion]} testID="home-suggestion">
        <View style={[styles.top, large ? styles.stacked : null]}>
          <View style={large ? null : styles.title}>
            <Text weight="semibold">{suggestion.title}</Text>
            <Text variant="small" color="textMuted">
              {suggestion.note}
            </Text>
          </View>
          <XpChip xp={suggestion.xp} />
        </View>
        <Button variant="secondary" size="compact" label="Start" onPress={onStart} />
      </View>
    </HomeSection>
  );
}

function XpChip({ xp }: { xp: number }) {
  return (
    <View style={styles.chip}>
      <Text variant="label" color="cyan" tabular>
        {`+${xp} XP`}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    gap: space[3],
  },
  suggestion: {
    padding: space[4],
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[3],
  },
  // With large text the chip goes under the title, so a long word keeps the whole width.
  stacked: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: home.titleColumn,
    minWidth: 0,
    gap: 2,
  },
  chip: {
    paddingVertical: 2,
    paddingHorizontal: space[2],
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.cyan,
  },
  track: {
    height: home.progressHeight,
    borderRadius: radii.bar,
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  fill: {
    height: '100%',
    borderRadius: radii.bar,
    backgroundColor: colors.cyan,
  },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
});
