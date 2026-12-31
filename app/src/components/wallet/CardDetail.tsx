// One punch card (10.3, 10.7): the cups and how close the reward is, the rewards that wait, the orders whose
// punches can be shared, the café's rules in its own words, and everything that ever punched it. The button is
// Route, or Show my card at the café. A full card is a reward and a new card at 0, so never full here.
import { Navigation, ScanLine } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CardVisit, PunchShare, ShareOrder, WalletCard } from '../../data';
import { clock, dayMonth } from '../../lib/dates';
import {
  cardRouteLabel,
  DIRECTIONS_ERROR,
  routeSpokenLabel,
  useWalkingDirections,
} from '../../lib/directions';
import { canShareNow, historyWith, shareWords } from '../../lib/friends';
import {
  brandAreas,
  isChain,
  redeemedAt,
  rewardName,
  sinceText,
  visitDetail,
  visitTitle,
  waitingOn,
  type PlacedCard,
  type WaitingReward,
} from '../../lib/wallet';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { ScreenScroll } from '../ScreenScroll';
import { SavedLine } from '../states';
import { Arrive, Button, Heading, PartsText, PunchCups, RewardLine, Text } from '../ui';
import { ActionBar, BackToWallet, CafeScene } from './parts';
import { RewardRow, ShareRow as ShareOrderRow } from './rows';

/** The street at the top of a card's page, as board 10.3 draws it. */
export const HEADER_HEIGHT = 290;
/** What stands beside the words of a history row: the card's edges, the count, and the room before it. */
const BESIDE = 2 * space[4] + space[3] + 40;

export function CardDetail({
  card,
  now,
  savedAt = null,
  asOf,
  onBack,
  onReward,
  onShowCard,
  orders = [],
  onShare,
  shares = [],
}: {
  card: PlacedCard;
  now: Date;
  /** When the kept copy it is from was read. */
  savedAt?: number | null;
  /** The same, once the server could not be reached. */
  asOf?: number;
  onBack: () => void;
  onReward: (one: WaitingReward) => void;
  /** At the café (10.7): the way to the card's code. It takes Route's place: one main button. */
  onShowCard?: () => void;
  /** This card's recent orders, whose punches can still be shared. */
  orders?: readonly ShareOrder[];
  onShare?: (order: ShareOrder) => void;
  /** Punches shared from this card and to it. */
  shares?: readonly PunchShare[];
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { brand, slots, punches } = card;
  const rewards = waitingOn(card, now);
  const open = orders.filter((order) => canShareNow(order, now));
  const nearest = brand.cafes[0]!;
  const directions = useWalkingDirections();
  const { place } = card;
  const history = historyWith(card.history, shares);

  return (
    <View style={styles.screen} testID="card-detail">
      <ScreenScroll
        headerHeight={HEADER_HEIGHT}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
          onShowCard || place ? null : { paddingBottom: space[8] + insets.bottom },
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
            rewardReady={rewards.some((one) => !one.saved)}
          />
          <View style={[styles.headerBack, { top: insets.top + space[2], left: gutter }]}>
            <BackToWallet onPress={onBack} />
          </View>
        </View>

        <View style={styles.title}>
          <View style={styles.titleWords}>
            <Heading level="cafeName">{`${brand.name} card`}</Heading>
            <PartsText variant="small" color="textMuted">
              {`${brandAreas(brand)} · ${sinceText(new Date(card.joinedAt))}`}
            </PartsText>
          </View>
        </View>

        {asOf === undefined ? null : (
          <SavedLine loaded={{ status: 'ready', data: null, asOf }} what="your card" />
        )}

        <Arrive>
          <View
            style={styles.punchCard}
            accessible
            accessibilityLabel={`Punch card, ${punches} of ${slots}`}
            testID="card-punches"
          >
            <View style={styles.punchHead}>
              <Heading level="section" accessibilityRole="none" style={styles.shrink}>
                Punch card
              </Heading>
              <Text variant="small" weight="semibold" color="pink" tabular>
                {`${punches} of ${slots}`}
              </Text>
            </View>
            <PunchCups have={punches} total={slots} cols={6} tile={52} />
            <RewardLine punches={punches} slots={slots} />
          </View>
        </Arrive>

        {rewards.length ? (
          <View style={styles.rows} testID="card-rewards">
            {rewards.map((one, i) => (
              <RewardRow
                key={one.reward.id}
                one={one}
                first={i === 0}
                now={now}
                savedAt={savedAt}
                withDay
                onOpen={() => onReward(one)}
              />
            ))}
          </View>
        ) : null}

        {open.length && onShare ? (
          <View style={styles.rows} testID="card-shares">
            {open.map((order, i) => (
              <ShareOrderRow
                key={order.visitId}
                order={order}
                first={i === 0}
                now={now}
                onShare={() => onShare(order)}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Heading level="section">{`${brand.shortName}'s rules`}</Heading>
          <View style={styles.rules} testID="card-rules">
            <Text variant="small" weight="semibold">{`${card.rewardText}.`}</Text>
            <Text variant="small">{redeemedAt(brand)}</Text>
          </View>
        </View>

        {rewards.length ? null : (
          <View style={styles.section}>
            <Heading level="section">Rewards available</Heading>
            <View style={styles.none} testID="no-rewards">
              <Text weight="semibold">None ready yet</Text>
              <Text variant="small" color="textMuted">
                {`Your ${rewardName(card.rewardItem)} appears here when the card is full.`}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Heading level="section">History</Heading>
          <View style={styles.history} testID="card-history">
            {history.map((entry, i) =>
              entry.kind === 'visit' ? (
                <HistoryRow
                  key={entry.visit.id}
                  visit={entry.visit}
                  card={card}
                  last={i === history.length - 1}
                />
              ) : (
                <ShareRow
                  key={entry.share.id}
                  share={entry.share}
                  card={card}
                  last={i === history.length - 1}
                />
              ),
            )}
          </View>
        </View>
      </ScreenScroll>

      {onShowCard ? (
        <ActionBar gutter={gutter}>
          <Button
            label="Show my card"
            icon={ScanLine}
            onPress={onShowCard}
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
            onPress={() => directions.open({ ...place, name: nearest.name })}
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
        <PartsText
          beside={BESIDE}
          variant="small"
          color={undone ? 'textMuted' : 'text'}
          style={struck}
        >
          {title}
        </PartsText>
        <PartsText beside={BESIDE} variant="label" color="textMuted" tabular>
          {detail}
        </PartsText>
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

/** Punches a friend gave, or that went to one. No visit and no XP comes with them. */
function ShareRow({ share, card, last }: { share: PunchShare; card: WalletCard; last: boolean }) {
  const { title, count, undone, struck } = shareWords(share);
  const at = new Date(share.at);
  const when = `${dayMonth(at)}, ${clock(at)}`;
  const detail = isChain(card.brand) ? `${when} · ${share.cafe.name}` : when;
  const crossed = struck ? styles.struck : null;
  const quiet = struck || share.way === 'given';
  return (
    <View
      style={[styles.visit, last ? null : styles.divider]}
      accessible
      accessibilityLabel={`${title}, ${detail}${undone ? `, ${undone}` : ''}`}
      testID={`card-share-${share.way}`}
    >
      <View style={styles.shrink}>
        <Text variant="small" color={struck ? 'textMuted' : 'text'} style={crossed}>
          {title}
        </Text>
        <PartsText beside={BESIDE} variant="label" color="textMuted" tabular>
          {detail}
        </PartsText>
        {undone ? (
          <Text variant="label" color="textMuted" testID="card-share-undone">
            {undone}
          </Text>
        ) : null}
      </View>
      <Text variant="small" color={quiet ? 'textMuted' : 'pink'} tabular style={crossed}>
        {count}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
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
  // A row has its own room over and under it.
  rows: {
    marginVertical: -space[2],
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
