// 11.3 Challenges: each challenge with its XP and how far you are, finished ones at the end. Each
// pays its XP once; cafés that count have a small diamond on the map.
import { StyleSheet, View } from 'react-native';

import type { SeasonChallenge, SeasonChallenges } from '../../data';
import { dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, space } from '../../theme';
import { Arrive, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { PageTitle, ProgressBar, XpChip } from './parts';

export const DIAMOND_NOTE = 'Cafés that count toward a challenge have a small diamond on the map.';
export const NO_CHALLENGES = 'There are no challenges this season yet.';

/** "December season · 1 of 3 complete · 80 XP earned". */
export function challengesLine(list: SeasonChallenges): string {
  const done = list.challenges.filter((c) => c.completedAt).length;
  return `${list.month} season · ${done} of ${list.challenges.length} complete · ${list.xpEarned} XP earned`;
}

/** "3 of 4 neighbourhoods", or "Complete · 4 of 4". */
export function progressText(c: SeasonChallenge): string {
  const counted = `${c.done} of ${c.goal} ${c.goal === 1 ? c.unitOne : c.unit}`;
  return c.completedAt ? `Complete · ${c.done} of ${c.goal}` : counted;
}

/** "Ends 31 Dec", or "Done 14 Dec". */
export const dueText = (c: SeasonChallenge) =>
  c.completedAt
    ? `Done ${dayMonth(new Date(c.completedAt))}`
    : `Ends ${dayMonth(new Date(c.endsAt))}`;

/** "+150 XP", or "+80 XP added" once paid. */
export const chipText = (c: SeasonChallenge) => `+${c.xp} XP${c.completedAt ? ' added' : ''}`;

export function ChallengeList({
  list,
  onOpen,
}: {
  list: SeasonChallenges;
  onOpen: (id: string) => void;
}) {
  if (list.challenges.length === 0) {
    return (
      <>
        <PageTitle title="Challenges" line={`${list.month} season`} />
        <Text variant="small" color="textMuted" testID="challenges-empty">
          {NO_CHALLENGES}
        </Text>
      </>
    );
  }
  return (
    <>
      <PageTitle title="Challenges" line={challengesLine(list)} />
      <View style={styles.list}>
        {list.challenges.map((c, i) => (
          <Arrive key={c.id} order={i}>
            <ChallengeRow challenge={c} onPress={() => onOpen(c.id)} />
          </Arrive>
        ))}
      </View>
      <Text variant="label" color="textMuted">
        {DIAMOND_NOTE}
      </Text>
    </>
  );
}

function ChallengeRow({
  challenge: c,
  onPress,
}: {
  challenge: SeasonChallenge;
  onPress: () => void;
}) {
  const large = useLargeText();
  const done = c.completedAt !== null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${c.title}, ${chipText(c)}, ${progressText(c).replace(' · ', ', ')}, ${dueText(c)}`}
      onPress={onPress}
      style={[styles.card, done ? styles.cardDone : null]}
      testID={`challenge-${c.id}`}
    >
      <View style={[styles.head, large ? styles.headStacked : null]}>
        <Text weight="semibold" style={styles.title}>
          {c.title}
        </Text>
        <XpChip text={chipText(c)} filled={done} />
      </View>
      <ProgressBar share={c.done / c.goal} />
      <View style={styles.foot}>
        <Text variant="small" color="textMuted" tabular>
          {progressText(c)}
        </Text>
        <Text variant="small" color="textMuted" tabular>
          {dueText(c)}
        </Text>
      </View>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  card: {
    padding: space[4],
    gap: space[3],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  cardDone: {
    borderColor: colors.cyan,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space[3],
  },
  headStacked: {
    flexDirection: 'column',
  },
  title: {
    flexShrink: 1,
  },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
});
