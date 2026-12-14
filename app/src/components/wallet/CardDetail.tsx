// A punch card (canvas 8b): the cups and how close the reward is, the café's rule and where its
// reward is used (D48), the rewards ready, every visit that punched it, and the route to the
// nearest of its cafés.
import { Navigation } from 'lucide-react-native';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CardVisit, WalletCard, WalletReward } from '../../data';
import { walkText } from '../../lib/cafe';
import {
  brandAreas,
  cardFace,
  rewardName,
  rewardPlace,
  sinceText,
  visitDetail,
  visitTitle,
} from '../../lib/wallet';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { Hut } from '../map/Hut';
import { Arrive, Button, Heading, PunchCups, RewardLine, Text } from '../ui';
import { ActionBar, BackToWallet, RewardRow } from './parts';

/** The hut beside a card's or reward's title (canvas 8b, 8c). */
export const TITLE_HUT = 72;

export function CardDetail({
  card,
  now,
  onBack,
  onRoute,
  onReward,
}: {
  /** The card with only its ready rewards. */
  card: WalletCard;
  now: Date;
  onBack: () => void;
  onRoute: () => void;
  onReward: (reward: WalletReward) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { brand, slots, rewards } = card;
  const face = cardFace(card);
  const nearest = brand.cafes[0]!;
  const walk = walkText(card.walkMinutes);
  const route = [`Route to ${nearest.shortName}`, walk].filter(Boolean).join(' · ');

  return (
    <View style={styles.screen} testID="card-detail">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
        ]}
      >
        <BackToWallet onPress={onBack} />

        <View style={styles.title}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Hut name={brand.name} tone="pink" width={TITLE_HUT} rewardReady={rewards.length > 0} />
          </View>
          <View style={styles.titleWords}>
            <Heading level="cafeName">{`${brand.name} card`}</Heading>
            <Text variant="small" color="textMuted">
              {`${brandAreas(brand)} · ${sinceText(new Date(card.joinedAt))}`}
            </Text>
          </View>
        </View>

        <Arrive>
          <View
            style={styles.punchCard}
            accessible
            accessibilityLabel={`Punch card, ${face.punches} of ${slots}`}
            testID="card-punches"
          >
            <View style={styles.punchHead}>
              <Heading level="section" accessibilityRole="none" style={styles.shrink}>
                Punch card
              </Heading>
              <Text variant="small" weight="semibold" color="pink" tabular>
                {`${face.punches} of ${slots}`}
              </Text>
            </View>
            <PunchCups have={face.punches} total={slots} cols={6} tile={52} />
            <RewardLine punches={face.punches} slots={slots} />
          </View>
        </Arrive>

        <View style={styles.section}>
          <Heading level="section">{`${brand.shortName}'s rules`}</Heading>
          <View style={styles.rules} testID="card-rules">
            <Text variant="small" weight="semibold">{`${card.rewardText}.`}</Text>
            <Text variant="small">{rewardPlace(brand)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Heading level="section">Rewards available</Heading>
          {rewards.length ? (
            rewards.map((reward) => (
              <RewardRow
                key={reward.id}
                reward={reward}
                detail="For a full card · show your code at the counter"
                now={now}
                grow={false}
                onPress={() => onReward(reward)}
              />
            ))
          ) : (
            <View style={styles.none} testID="no-rewards">
              <Text weight="semibold">None ready yet</Text>
              <Text variant="small" color="textMuted">
                {`Your ${rewardName(card.rewardItem)} appears here when the card is full.`}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Heading level="section">History</Heading>
          <View style={styles.history} testID="card-history">
            {card.history.map((visit, i) => (
              <HistoryRow
                key={visit.id}
                visit={visit}
                card={card}
                last={i === card.history.length - 1}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <ActionBar gutter={gutter}>
        <Button label={route} icon={Navigation} onPress={onRoute} testID="card-route" />
      </ActionBar>
    </View>
  );
}

function HistoryRow({ visit, card, last }: { visit: CardVisit; card: WalletCard; last: boolean }) {
  const title = visitTitle(visit);
  const detail = visitDetail(visit, card.brand);
  return (
    <View
      style={[styles.visit, last ? null : styles.divider]}
      accessible
      accessibilityLabel={`${title}, ${detail}`}
      testID="card-visit"
    >
      <View style={styles.shrink}>
        <Text variant="small">{title}</Text>
        <Text variant="label" color="textMuted" tabular>
          {detail}
        </Text>
      </View>
      <Text variant="small" color="pink" tabular>
        {`+${visit.punches}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[6],
    paddingBottom: space[8],
  },
  title: {
    marginTop: -space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  titleWords: {
    flex: 1,
    gap: space[1],
  },
  punchCard: {
    padding: space[4],
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
  },
  punchHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: space[3],
  },
  shrink: {
    flexShrink: 1,
  },
  section: {
    gap: space[3],
  },
  rules: {
    paddingVertical: space[3],
    paddingHorizontal: 14,
    gap: space[1],
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  none: {
    padding: space[4],
    gap: space[1],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  history: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  visit: {
    paddingVertical: space[3],
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space[3],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
});
