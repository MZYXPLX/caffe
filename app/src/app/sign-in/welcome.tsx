// The new card, after signing in from a counter invite (canvas 1d). As it opens, the card rises
// in and the punch fills. The card detail and the map come in later steps; until then both
// buttons go to the start.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Card, Heading, Icon, InnerBox, Label, Text } from '../../components/ui';
import { useCounterInvite, type PunchCard } from '../../data';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { borderWidth, colors, radii, space } from '../../theme';

/** Tiles per row on the canvas. */
const COLUMNS = 3;

/** The entrance, in milliseconds: under a second in all. */
export const ENTRANCE = { delay: 100, card: 350, punch: 250 } as const;

/**
 * Once as the card appears: it rises and fades in, then the punch fills. Both values go from 0
 * to 1. With no animation asked for, they are 1 at once: the still card.
 */
function useEntrance() {
  const reduceMotion = useReduceMotion();
  const [card] = useState(() => new Animated.Value(0));
  const [punch] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      card.setValue(1);
      punch.setValue(1);
      return;
    }
    const entrance = Animated.sequence([
      Animated.timing(card, {
        toValue: 1,
        delay: ENTRANCE.delay,
        duration: ENTRANCE.card,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // A small overshoot, so the punch lands.
      Animated.timing(punch, {
        toValue: 1,
        duration: ENTRANCE.punch,
        easing: Easing.out(Easing.back(2)),
        useNativeDriver: true,
      }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [reduceMotion, card, punch]);

  return { card, punch };
}

export default function SignInWelcomeScreen() {
  const router = useRouter();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const invited = useCounterInvite(invite);

  if (invited.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (invited.status === 'error' || !invited.data) return <Redirect href={'/' as Href} />;
  const { card, xpEarned } = invited.data;
  const toStart = () => router.dismissTo('/' as Href);

  return (
    <FormScreen
      testID="sign-in-welcome"
      footer={
        <View style={styles.actions}>
          <Button label="Open my card" onPress={toStart} testID="open-card" />
          <Button
            variant="quiet"
            label="Explore cafés nearby"
            onPress={toStart}
            testID="explore-cafes"
          />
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
            <Text variant="small" weight="semibold" color="lime" tabular>
              {`+${xpEarned} XP`}
            </Text>{' '}
            {`on the ${card.cafe.city} leaderboard. XP is separate from punches and is never spent.`}
          </Text>
        </View>
      </View>
    </FormScreen>
  );
}

/** The card with its slots, all alike: one drink is one punch. */
function NewCard({ card }: { card: PunchCard }) {
  const { cafe, slots, punches, rewardText } = card;
  const entrance = useEntrance();
  const rise = entrance.card.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  const rows: number[][] = [];
  for (let i = 0; i < slots; i += COLUMNS) {
    rows.push(Array.from({ length: COLUMNS }, (_, n) => i + n));
  }

  return (
    <Animated.View
      style={{ opacity: entrance.card, transform: [{ translateY: rise }] }}
      testID="card-entrance"
    >
      <Card bordered padding="compact" style={styles.card} testID="new-card">
        <View style={styles.cardHeader}>
          <Heading level="section" style={styles.cafe}>
            {cafe.name}
          </Heading>
          <Text variant="small" color="pink" tabular>
            {`${punches} of ${slots} punches`}
          </Text>
        </View>
        {/* The count above says it; the tiles are a picture of it. */}
        <View
          style={styles.grid}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {rows.map((row) => (
            <View key={row[0]} style={styles.gridRow}>
              {row.map((index) =>
                index < slots ? (
                  <Slot key={index} filled={index < punches} punch={entrance.punch} />
                ) : (
                  <View key={index} style={styles.gap} />
                ),
              )}
            </View>
          ))}
        </View>
        <InnerBox>
          <Text variant="small" weight="semibold" color="pink">
            {rewardText}
          </Text>
        </InnerBox>
      </Card>
    </Animated.View>
  );
}

function Slot({ filled, punch }: { filled: boolean; punch: Animated.Value }) {
  if (!filled) {
    return (
      <View style={styles.cell} testID="slot-off">
        <View style={[styles.slot, styles.slotOff]}>
          <Label color="textMuted">Any drink</Label>
        </View>
      </View>
    );
  }
  const scale = punch.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  return (
    <View style={styles.cell} testID="slot-on">
      {/* The empty slot underneath; the punch fills over it. */}
      <View style={[StyleSheet.absoluteFill, styles.under]} />
      <Animated.View
        style={[styles.slot, styles.slotOn, { opacity: punch, transform: [{ scale }] }]}
        testID="punch-fill"
      >
        <Icon icon={Check} size="inline" color="onNeon" />
        <Label color="onNeon" weight="semibold">
          Any drink
        </Label>
      </Animated.View>
    </View>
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
  grid: {
    gap: space[2],
  },
  gridRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  gap: {
    flex: 1,
  },
  cell: {
    flex: 1,
    flexBasis: 0,
  },
  under: {
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  slot: {
    flexGrow: 1,
    minHeight: 64,
    paddingHorizontal: space[1],
    paddingVertical: space[2],
    gap: 2,
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotOn: {
    backgroundColor: colors.pink,
  },
  slotOff: {
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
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
    backgroundColor: colors.lime,
    transform: [{ rotate: '45deg' }],
  },
  xpText: {
    flex: 1,
  },
  actions: {
    gap: space[2],
  },
});
