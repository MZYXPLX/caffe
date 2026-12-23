// This month's leaderboard, in cyan: where the customer stands, or how to get on it.
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Season } from '../../data';
import { daysLeftText, monthName } from '../../lib/dates';
import { colors, home, space } from '../../theme';
import { Icon, Text } from '../ui';
import { CardLink, HomeSection } from './shared';

export function SeasonSection({
  season,
  now,
  onOpen,
}: {
  season: Season;
  now: Date;
  onOpen: () => void;
}) {
  const end = new Date(season.endsAt);
  const { standing, city, checkedIn } = season;
  const title = `${monthName(end)} leaderboard`;

  if (!standing) {
    const nudge = `${checkedIn ? 'Check in once more' : 'Check in'} to join the ${title}.`;
    return (
      <HomeSection title={title}>
        <CardLink label={nudge} onPress={onOpen} style={styles.row} testID="home-season">
          <View style={styles.diamond} />
          <Text style={styles.words}>{nudge}</Text>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </CardLink>
      </HomeSection>
    );
  }

  const { rank, xp, ahead } = standing;
  // Nobody has more, yet you are not first: you have the same as the person above.
  const chase = ahead
    ? `${ahead.xp} XP behind #${ahead.rank}`
    : rank === 1
      ? `Top of ${city}`
      : `Level with #${rank - 1}`;
  const left = daysLeftText(end, now);
  return (
    <HomeSection title={title}>
      <CardLink
        label={`Rank ${rank}, ${xp} XP in ${city}, ${chase.replace('#', 'rank ')}, ${left}`}
        onPress={onOpen}
        style={[styles.row, styles.standing]}
        testID="home-season"
      >
        {/* With large text the words drop under the rank rather than squeeze beside it. */}
        <View style={styles.place}>
          <Text variant="headline" color="cyan" tabular accessibilityRole="none">
            {`#${rank}`}
          </Text>
          <View style={styles.standingWords}>
            <Text weight="semibold" tabular>
              {`${xp} XP in ${city}`}
            </Text>
            <Text variant="small" color="cyan" tabular>
              {`${chase} · ${left}`}
            </Text>
          </View>
        </View>
        <Icon icon={ChevronRight} size="inline" color="textMuted" />
      </CardLink>
    </HomeSection>
  );
}

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  standing: {
    gap: space[4],
  },
  words: {
    flex: 1,
    gap: 2,
  },
  place: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[4],
  },
  standingWords: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: home.textColumn,
    gap: 2,
  },
  diamond: {
    width: home.diamond,
    height: home.diamond,
    backgroundColor: colors.cyan,
    transform: [{ rotate: '45deg' }],
  },
});
