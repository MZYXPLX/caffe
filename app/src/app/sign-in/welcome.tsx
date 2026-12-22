// The new card, after signing in from a counter invite (canvas 1d). As it opens, the card rises
// in and the first cup empties. "Open my card" opens it in Wallet (8b); the other button, Explore.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { FormScreen } from '../../components/FormScreen';
import {
  Body,
  Button,
  Card,
  Heading,
  InnerBox,
  PunchCups,
  RewardLine,
  Text,
} from '../../components/ui';
import { useCounterInvite, type PunchCard } from '../../data';
import { useFirstVersion } from '../../lib/firstVersion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { cardHref } from '../../lib/wallet';
import { borderWidth, colors, radii, space } from '../../theme';

/** The entrance, in milliseconds: under a second in all. */
export const ENTRANCE = { delay: 100, card: 350, punch: 250 } as const;

/**
 * Once as the card appears: it rises and fades in, then the punch lands. Both values go from 0
 * to 1. With no animation asked for, they are 1 at once: the still card.
 */
function useEntrance() {
  const reduceMotion = useReduceMotion();
  const card = useSharedValue(0);
  const punch = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      card.set(1);
      punch.set(1);
      return;
    }
    const still = ReduceMotion.Never;
    card.set(
      withDelay(
        ENTRANCE.delay,
        withTiming(1, {
          duration: ENTRANCE.card,
          easing: Easing.out(Easing.cubic),
          reduceMotion: still,
        }),
        still,
      ),
    );
    // A small overshoot, so the punch lands.
    punch.set(
      withDelay(
        ENTRANCE.delay + ENTRANCE.card,
        withTiming(1, {
          duration: ENTRANCE.punch,
          easing: Easing.out(Easing.back(2)),
          reduceMotion: still,
        }),
        still,
      ),
    );
  }, [reduceMotion, card, punch]);

  return { card, punch };
}

export default function SignInWelcomeScreen() {
  const router = useRouter();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const invited = useCounterInvite(invite);
  const firstVersion = useFirstVersion();

  if (invited.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (invited.status === 'error' || !invited.data) return <Redirect href={'/' as Href} />;
  const { card, xpEarned } = invited.data;
  const toCard = () => router.dismissTo(cardHref(card.cafe.id) as Href);
  const toExplore = () => router.dismissTo('/explore' as Href);

  return (
    <FormScreen
      testID="sign-in-welcome"
      street
      footer={
        <View style={styles.actions}>
          <Button label="Open my card" onPress={toCard} testID="open-card" />
          {firstVersion ? null : (
            <Button
              variant="quiet"
              label="Explore cafés nearby"
              onPress={toExplore}
              testID="explore-cafes"
            />
          )}
        </View>
      }
    >
      <View style={styles.page}>
        <View style={styles.intro}>
          <Heading>{`Your ${card.cafe.name} card is ready.`}</Heading>
          <Body weight="semibold" color="pink">
            {`${card.punches} ${card.punches === 1 ? 'punch' : 'punches'} already added.`}
          </Body>
        </View>

        <NewCard card={card} />

        <View style={styles.xp}>
          <View style={styles.diamond} />
          <Text variant="small" color="textMuted" style={styles.xpText}>
            The same visit earned{' '}
            <Text variant="small" weight="semibold" color="cyan" tabular>
              {`+${xpEarned} XP`}
            </Text>{' '}
            {`on the ${card.cafe.city} leaderboard. XP is separate from punches and is never spent.`}
          </Text>
        </View>
      </View>
    </FormScreen>
  );
}

/** The card with its cups: one drink is one punch, so no slot names a drink. */
function NewCard({ card }: { card: PunchCard }) {
  const { cafe, slots, punches, rewardText } = card;
  const entrance = useEntrance();
  const { card: shown } = entrance;
  const rise = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: interpolate(shown.value, [0, 1], [24, 0]) }],
  }));

  return (
    <Animated.View style={rise} testID="card-entrance">
      <Card bordered padding="compact" style={styles.card} testID="new-card">
        <View style={styles.cardHeader}>
          <Heading level="section" style={styles.cafe}>
            {cafe.name}
          </Heading>
          {/* The line under the cups speaks the count. */}
          <Text
            variant="small"
            color="pink"
            tabular
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {`${punches} of ${slots} punches`}
          </Text>
        </View>
        {/* Three to a row: six in a line looked crowded (canvas 1d). */}
        <PunchCups have={punches} total={slots} cols={3} tile={64} landing={[entrance.punch]} />
        <RewardLine punches={punches} slots={slots} />
        <InnerBox>
          <Text variant="small" weight="semibold" color="pink">
            {rewardText}
          </Text>
        </InnerBox>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  page: {
    // The canvas starts the headline 48 under the status bar; FormScreen already leaves 8.
    marginTop: space[10],
    gap: space[6],
  },
  intro: {
    gap: space[3],
  },
  card: {
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: space[3],
  },
  cafe: {
    flexShrink: 1,
  },
  xp: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  diamond: {
    width: 9,
    height: 9,
    marginTop: 6,
    backgroundColor: colors.cyan,
    transform: [{ rotate: '45deg' }],
  },
  xpText: {
    flex: 1,
  },
  actions: {
    gap: space[2],
  },
});
