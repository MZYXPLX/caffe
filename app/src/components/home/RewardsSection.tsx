// Rewards ready to claim, and on the first day how far off the first one is. Pink: punch cards
// and rewards only.
import { ChevronRight, Gift } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Home, ReadyReward } from '../../data';
import { walkText } from '../../lib/cafe';
import { borderWidth, colors, home, radii, space } from '../../theme';
import { Icon, NotYet, Text } from '../ui';
import { CardLink, HomeSection } from './shared';

export function RewardsSection({
  rewards,
  onOpen,
}: {
  /** Null while a kept copy cannot say whether they still wait: one grey row in their place. */
  rewards: ReadyReward[] | null;
  /** Opens the reward (canvas 8c). */
  onOpen: (reward: ReadyReward) => void;
}) {
  if (!rewards) {
    return (
      <HomeSection title="Rewards">
        <NotYet width="100%" height={72} style={styles.notYet} />
      </HomeSection>
    );
  }
  return (
    <HomeSection title="Rewards ready">
      {rewards.map((reward) => {
        const title = `${reward.item} at ${reward.cafe.name}`;
        // With location off there is no walk to tell.
        const detail =
          reward.walkMinutes === null
            ? 'Show your code at the counter'
            : `${walkText(reward.walkMinutes)} · show your code at the counter`;
        return (
          <CardLink
            key={reward.id}
            label={`${title}, ${detail.replace(' · ', ', ')}`}
            onPress={() => onOpen(reward)}
            style={styles.reward}
            testID="home-reward"
          >
            <View style={[styles.tile, styles.tileFull]}>
              <Icon icon={Gift} size="inline" color="onNeon" />
            </View>
            <View style={styles.words}>
              <Text weight="semibold">{title}</Text>
              <Text variant="small" color="textMuted">
                {detail}
              </Text>
            </View>
            <Icon icon={ChevronRight} size="inline" color="pink" />
          </CardLink>
        );
      })}
    </HomeSection>
  );
}

export function FirstReward({ first }: { first: NonNullable<Home['firstReward']> }) {
  const { punchesAway, cafeName } = first;
  return (
    <View style={styles.first} testID="home-first-reward">
      <View style={[styles.tile, styles.tileEmpty]}>
        <Icon icon={Gift} size="inline" color="pink" />
      </View>
      <Text style={styles.words}>
        {'Your first reward is '}
        <Text weight="semibold" color="pink">
          {`${punchesAway} ${punchesAway === 1 ? 'punch' : 'punches'} away`}
        </Text>
        {` at ${cafeName}.`}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  notYet: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  reward: {
    minHeight: 64,
    paddingVertical: space[3],
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
  },
  tile: {
    width: home.avatar,
    height: home.avatar,
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileFull: {
    backgroundColor: colors.pink,
  },
  tileEmpty: {
    backgroundColor: colors.surfaceInner,
  },
  words: {
    flex: 1,
    gap: 2,
  },
  first: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
