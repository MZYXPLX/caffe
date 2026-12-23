// Wallet, all punch cards (canvas 8a): the cards in the board's order, each with its cups and what
// it gives, and a line that points to the leaderboard for the XP the same visits earned.
import { Bell, ScanLine } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded, Wallet, WalletCard } from '../../data';
import { brandAreas, cardFace, cardRule, expiryNotice, walletSummary } from '../../lib/wallet';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { BlockTop } from '../map/BlockTop';
import { WalletOutline, WalletSummaryOutline } from '../outlines/wallet';
import { ScreenScroll } from '../ScreenScroll';
import { MyCodeButton, ReadFailed, SavedLine, useOffline } from '../states';
import { CafeIcon } from '../ui/CafeIcon';
import {
  Arrive,
  Body,
  Button,
  Heading,
  Icon,
  Label,
  MiniPunchRow,
  PressableScale,
  spokenCount,
  Text,
  TopBar,
} from '../ui';
import { ExpiryLine } from './parts';
import { WalletEmpty } from './WalletEmpty';

/** Above the cards, under the count: the board's own words. */
/** The café on each card, as board 10.1 draws it. */
export const CARD_HUT = 56;

export const PUNCHES_STAY = 'Punches stay with the café that gave them.';

export function WalletList({
  loaded,
  cards,
  now,
  onOpen,
  onLeaderboard,
  onNotifications,
  onFindCafe,
  onScanCard,
  onBack,
}: {
  loaded: Loaded<Wallet | null>;
  /** The cards in Wallet's order, with only their ready rewards. */
  cards: WalletCard[];
  now: Date;
  onOpen: (card: WalletCard) => void;
  onLeaderboard?: () => void;
  /** The bell. Left out in the first version, where the wallet is a page with Back. */
  onNotifications?: () => void;
  /** No cards yet (board 10.2): to the map, nearest café in focus. */
  onFindCafe?: () => void;
  /** To the scanner for a printed one-time card. */
  onScanCard?: () => void;
  /** Opened as a page from the ticket (10.1): a back arrow, not a tab's own bar. */
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const offline = useOffline();

  return (
    <ScreenScroll
      testID="wallet"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space[2], paddingHorizontal: screenGutter(width) },
      ]}
    >
      <BlockTop />
      {onBack ? (
        <TopBar title="Wallet" kind="pushed" onBack={onBack} />
      ) : (
        <View style={styles.topBar}>
          <Text variant="topBar" weight="semibold" accessibilityRole="header">
            Wallet
          </Text>
          {onNotifications ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              onPress={onNotifications}
              style={styles.bell}
            >
              <Icon icon={Bell} />
            </PressableScale>
          ) : null}
        </View>
      )}

      <SavedLine loaded={loaded} what="your cards" />

      <View style={styles.intro}>
        <Heading>Your punch cards</Heading>
        {loaded.status === 'ready' ? (
          <Body small color={cards.length ? 'text' : 'textMuted'} testID="wallet-summary">
            {cards.length
              ? `${walletSummary(cards)} ${PUNCHES_STAY}`
              : 'Each café keeps its own card for you.'}
          </Body>
        ) : loaded.status === 'loading' ? (
          <WalletSummaryOutline />
        ) : null}
      </View>

      {loaded.status === 'loading' ? (
        <WalletOutline />
      ) : loaded.status === 'error' ? (
        <ReadFailed needs="Your cards need" />
      ) : cards.length === 0 ? (
        <WalletEmpty onFindCafe={onFindCafe} />
      ) : (
        <View style={styles.cards}>
          {cards.map((card, i) => (
            <Arrive key={card.brand.id} order={i} testID={`arrive-${i}`}>
              <CardRow card={card} now={now} onPress={() => onOpen(card)} />
            </Arrive>
          ))}
        </View>
      )}

      {onScanCard && loaded.status === 'ready' ? (
        <Button
          testID="wallet-scan-card"
          variant="secondary"
          icon={ScanLine}
          label="Scan a printed card"
          onPress={onScanCard}
        />
      ) : null}

      {cards.length && onLeaderboard ? <XpLine onPress={onLeaderboard} /> : null}
      {offline && loaded.status === 'ready' && cards.length ? <MyCodeButton primary /> : null}
    </ScreenScroll>
  );
}

/** One card: its name and area, a pink hut, the cups and what it gives (canvas 8a). */
function CardRow({ card, now, onPress }: { card: WalletCard; now: Date; onPress: () => void }) {
  const { brand, slots, rewards } = card;
  const face = cardFace(card);
  const ready = Boolean(rewards?.length);
  const area = brandAreas(brand);
  const rule = cardRule(card);
  const first = rewards?.[0];
  const notice = first ? expiryNotice(new Date(first.expiresAt), now, 'Reward expires') : null;
  const count = face.punches === null ? null : spokenCount(face.punches, slots);
  const label = [brand.name, area, count, ready && !face.full ? 'reward ready' : null, rule, notice]
    .filter(Boolean)
    .join(', ');

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.card, ready ? styles.cardReady : null]}
      testID="wallet-card"
    >
      <View
        style={styles.hut}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <CafeIcon cafe={brand.cafes[0] ?? brand} tone="pink" width={CARD_HUT} rewardReady={ready} />
      </View>
      <View style={styles.name}>
        <Heading level="section" accessibilityRole="none">
          {brand.name}
        </Heading>
        <Label color="textMuted">{area}</Label>
      </View>
      <View style={styles.bottom}>
        <MiniPunchRow punches={face.punches} slots={slots} />
        <Text variant="small" style={styles.rule}>
          {rule}
        </Text>
      </View>
      {notice ? <ExpiryLine text={notice} testID="wallet-card-expiry" /> : null}
    </PressableScale>
  );
}

/** XP is the leaderboard's, never the card's: a cyan mark and the way there. */
function XpLine({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel="XP from these visits is on the leaderboard"
      onPress={onPress}
      style={styles.xp}
      testID="wallet-leaderboard"
    >
      <View style={styles.diamond} />
      <Text variant="small" color="textMuted" style={styles.xpText}>
        {'XP from these visits is on the '}
        <Text variant="small" style={styles.link}>
          leaderboard
        </Text>
        .
      </Text>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: space[4],
    paddingBottom: space[8],
  },
  topBar: {
    minHeight: tapTarget.regular,
    marginRight: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bell: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: {
    gap: 6,
  },
  cards: {
    gap: 10,
  },
  card: {
    padding: space[4],
    gap: space[3],
    backgroundColor: colors.surface,
    borderRadius: radii.card,
  },
  cardReady: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
    // The border sits inside the same size as a card without one.
    padding: space[4] - borderWidth.hairline,
  },
  hut: {
    position: 'absolute',
    top: space[2],
    right: space[2],
  },
  name: {
    paddingRight: CARD_HUT + space[2],
  },
  bottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[2],
  },
  rule: {
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 'auto',
  },
  xp: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  diamond: {
    width: space[2],
    height: space[2],
    backgroundColor: colors.cyan,
    transform: [{ rotate: '45deg' }],
  },
  xpText: {
    flex: 1,
  },
  link: {
    textDecorationLine: 'underline',
  },
});
