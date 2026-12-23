// A punch card (canvas 8b): the cups and how close the reward is, the café's rule and where its
// reward is used (D48), the rewards ready, every visit that punched it, and Route, which opens
// Google Maps with the walk to the nearest of its cafés (CLAUDE.md, Check-in).
import { Navigation, ScanLine } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CardVisit, WalletCard, WalletReward } from '../../data';
import {
  cardRouteLabel,
  DIRECTIONS_ERROR,
  routeSpokenLabel,
  useWalkingDirections,
} from '../../lib/directions';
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
import { ErrorLine } from '../ErrorLine';
<<<<<<< HEAD
import { Arrive, Button, Heading, NotYet, PunchCups, RewardLine, Text } from '../ui';
=======
import { ScreenScroll } from '../ScreenScroll';
import { Arrive, Button, Heading, PunchCups, RewardLine, Text } from '../ui';
>>>>>>> origin/main
import { ActionBar, BackToWallet, CafeScene, RewardRow } from './parts';

/** The hut beside a card's or reward's title (canvas 8b, 8c). */
export const TITLE_HUT = 72;

/** The street at the top of a card's page, as board 10.3 draws it. */
const HEADER_HEIGHT = 290;

export function CardDetail({
  card,
  now,
  onBack,
  onReward,
  checkIn,
}: {
  /** The card with only its ready rewards. */
  card: WalletCard;
  now: Date;
  onBack: () => void;
  onReward: (reward: WalletReward) => void;
  /** The way to the check-in code (8.5, odd cases). It takes Route's place: one main button. */
  checkIn?: { cafeName: string; onPress: () => void };
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { brand, slots, rewards } = card;
  const face = cardFace(card);
  const nearest = brand.cafes[0]!;
  const directions = useWalkingDirections();
  const { place } = card;

  return (
    <View style={styles.screen} testID="card-detail">
      <ScreenScroll
        headerHeight={HEADER_HEIGHT}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
        ]}
      >
        <View
          style={[
            styles.header,
            { marginTop: -(insets.top + space[2]), marginHorizontal: -gutter },
          ]}
        >
          <CafeScene
            cafe={brand.cafes[0] ?? brand}
            width={width}
            height={HEADER_HEIGHT}
            rewardReady={Boolean(rewards?.length)}
          />
          <View style={[styles.headerBack, { top: insets.top + space[2], left: gutter }]}>
            <BackToWallet onPress={onBack} />
          </View>
        </View>

        <View style={styles.title}>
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
            accessibilityLabel={
              face.punches === null ? 'Punch card' : `Punch card, ${face.punches} of ${slots}`
            }
            testID="card-punches"
          >
            <View style={styles.punchHead}>
              <Heading level="section" accessibilityRole="none" style={styles.shrink}>
                Punch card
              </Heading>
              {face.punches === null ? null : (
                <Text variant="small" weight="semibold" color="pink" tabular>
                  {`${face.punches} of ${slots}`}
                </Text>
              )}
            </View>
            {face.punches === null ? (
              // A kept copy cannot say whether the full card's reward still waits.
              <NotYet width="100%" height={52 * Math.ceil(slots / 6)} />
            ) : (
              <>
                <PunchCups have={face.punches} total={slots} cols={6} tile={52} />
                <RewardLine punches={face.punches} slots={slots} />
              </>
            )}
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
          {rewards === null ? (
            <NotYet width="100%" height={72} style={styles.notYet} />
          ) : rewards.length ? (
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
      </ScreenScroll>

      {checkIn ? (
        <ActionBar gutter={gutter}>
          <Button
            label={`Check in at ${checkIn.cafeName}`}
            icon={ScanLine}
            onPress={checkIn.onPress}
            testID="card-check-in"
          />
        </ActionBar>
      ) : place ? (
        <ActionBar gutter={gutter}>
          {directions.failed ? <ErrorLine text={DIRECTIONS_ERROR} testID="route-error" /> : null}
          <Button
            label={cardRouteLabel(nearest.shortName)}
            accessibilityLabel={routeSpokenLabel(nearest.name, card.walkMinutes)}
            icon={Navigation}
            onPress={() => directions.open(place)}
            testID="card-route"
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

function HistoryRow({ visit, card, last }: { visit: CardVisit; card: WalletCard; last: boolean }) {
  const title = visitTitle(visit);
  const detail = visitDetail(visit, card.brand);
  const { undone } = visit;
  const struck = undone ? styles.struck : null;
  return (
    <View
      style={[styles.visit, last ? null : styles.divider]}
      accessible
      accessibilityLabel={`${title}, ${detail}${undone ? `, ${undone.reason}` : ''}`}
      testID="card-visit"
    >
      <View style={styles.shrink}>
        <Text variant="small" color={undone ? 'textMuted' : 'text'} style={struck}>
          {title}
        </Text>
        <Text variant="label" color="textMuted" tabular>
          {detail}
        </Text>
        {undone ? (
          <Text variant="label" color="textMuted" testID="card-visit-undone">
            {undone.reason}
          </Text>
        ) : null}
      </View>
      <Text variant="small" color={undone ? 'textMuted' : 'pink'} tabular style={struck}>
        {`+${visit.punches}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notYet: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[6],
    paddingBottom: space[8],
  },
  header: {
    height: HEADER_HEIGHT,
  },
  headerBack: {
    position: 'absolute',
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
