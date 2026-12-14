// The new card, after signing in from a counter invite (canvas 1d). The card detail and the map
// come in later steps; until then both buttons go to the start.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Card, Heading, Icon, InnerBox, Label, Text } from '../../components/ui';
import { useCounterInvite, type PunchCard } from '../../data';
import { borderWidth, colors, radii, space } from '../../theme';

/** Tiles per row on the canvas. */
const COLUMNS = 3;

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
  const rows: number[][] = [];
  for (let i = 0; i < slots; i += COLUMNS) {
    rows.push(Array.from({ length: COLUMNS }, (_, n) => i + n));
  }

  return (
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
                <Slot key={index} filled={index < punches} />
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
  );
}

function Slot({ filled }: { filled: boolean }) {
  return (
    <View
      style={[styles.slot, filled ? styles.slotOn : styles.slotOff]}
      testID={filled ? 'slot-on' : 'slot-off'}
    >
      {filled ? <Icon icon={Check} size="inline" color="onNeon" /> : null}
      <Label color={filled ? 'onNeon' : 'textMuted'} weight={filled ? 'semibold' : 'regular'}>
        Any drink
      </Label>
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
  slot: {
    flex: 1,
    flexBasis: 0,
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
