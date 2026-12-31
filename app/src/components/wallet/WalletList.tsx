// All punch cards (10.1, 10.6; without internet 18.4). One thing stands on the street in warm light: the reward
// that comes first, or with none the card closest to one. Under it the other rewards, then a row for each card.
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded, MapCafe, Wallet } from '../../data';
import {
  brandAreas,
  cardRule,
  rewardTitle,
  type PlacedCard,
  type WaitingReward,
} from '../../lib/wallet';
import { colors, screenGutter, space } from '../../theme';
import { rewardLine } from '../checkIn/CardCount';
import { HomeScene } from '../home/HomeScene';
import { BlockTop } from '../map/BlockTop';
import { WalletOutline } from '../outlines/wallet';
import { ScreenScroll } from '../ScreenScroll';
import { MyCodeButton, ReadFailed, SavedLine, useOffline } from '../states';
import {
  Arrive,
  Body,
  Heading,
  MiniPunchRow,
  PartsText,
  spokenCount,
  Text,
  useQuietDots,
  useWholeParts,
} from '../ui';
import { SignInForCards, useSignedOut } from './NoCard';
import { ActionBar, BackArrow } from './parts';
import { CardRow, RewardRow, rewardState, whereText } from './rows';
import { WalletEmpty, WalletEmptyAction } from './WalletEmpty';

export const PUNCHES_STAY = 'Punches stay with the café that gave them.';

export function WalletList({
  loaded,
  rewards,
  cards,
  nearest,
  settled,
  clock,
  now,
  onReward,
  onCard,
  onCafe,
  onFindCafe,
  onBack,
}: {
  loaded: Loaded<Wallet | null>;
  /** In order (lib/wallet `waitingRewards`). */
  rewards: readonly WaitingReward[];
  /** In order (lib/wallet `sortCards`). */
  cards: readonly PlacedCard[];
  /** With no card yet (10.2): the nearest café with one, or the best ranked; null while none is known. */
  nearest: MapCafe | null;
  /** What stands first will not change by itself any more. */
  settled: boolean;
  /** Minutes after midnight, for that café's hours. */
  clock: number;
  now: Date;
  onReward: (one: WaitingReward) => void;
  onCard: (card: PlacedCard) => void;
  onCafe: (cafe: MapCafe) => void;
  /** With no café to name: to the map. */
  onFindCafe: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const offline = useOffline();
  const signedOut = useSignedOut();
  const ready = loaded.status === 'ready';
  const savedAt = ready ? (loaded.asOf ?? loaded.savedAt ?? null) : null;
  const [first, ...others] = rewards;
  // What stands on the street is not said twice, as on Home; a reward is another thing than its card.
  const onStreet = first ? null : (cards[0] ?? null);
  const rows = onStreet ? cards.slice(1) : cards;
  const waits = loaded.status === 'loading' || (ready && !settled);
  const empty = ready && !waits && !first && !onStreet && !signedOut;

  return (
    <View style={styles.screen}>
      <ScreenScroll
        testID="wallet"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top,
            // Over the bar with the button (10.2), or down to the phone's bottom edge.
            paddingBottom: space[6] + (empty ? 0 : insets.bottom),
            paddingHorizontal: gutter,
          },
        ]}
      >
        <BlockTop />
        <BackArrow onPress={onBack} />

        <SavedLine loaded={loaded} what="your cards" />

        <View style={styles.intro}>
          <Heading>Your punch cards</Heading>
          <Body small color="textMuted">
            {PUNCHES_STAY}
          </Body>
        </View>

        {loaded.status === 'error' ? (
          <ReadFailed needs="Your cards need" />
        ) : waits ? (
          <WalletOutline />
        ) : first ? (
          <View style={styles.street}>
            <FirstReward one={first} now={now} savedAt={savedAt} onPress={() => onReward(first)} />
          </View>
        ) : onStreet ? (
          <View style={styles.street}>
            <FirstCard card={onStreet} onPress={() => onCard(onStreet)} />
          </View>
        ) : signedOut ? (
          <SignInForCards />
        ) : (
          <WalletEmpty cafe={nearest} clock={clock} onCafe={onCafe} />
        )}

        {ready && !waits && others.length + rows.length > 0 ? (
          // One list: the other rewards, then the cards.
          <View>
            {others.length ? (
              <View testID="wallet-rewards">
                {others.map((one, i) => (
                  <Arrive key={one.reward.id} order={i} testID={`arrive-${i}`}>
                    <RewardRow
                      one={one}
                      first={i === 0}
                      now={now}
                      savedAt={savedAt}
                      onOpen={() => onReward(one)}
                    />
                  </Arrive>
                ))}
              </View>
            ) : null}
            {rows.length ? (
              <View testID="wallet-cards">
                {rows.map((card, i) => {
                  const place = others.length + i;
                  return (
                    <Arrive key={card.brand.id} order={place} testID={`arrive-${place}`}>
                      <CardRow card={card} first={place === 0} onOpen={() => onCard(card)} />
                    </Arrive>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {offline && ready && cards.length ? <MyCodeButton primary /> : null}
      </ScreenScroll>
      {empty ? (
        <ActionBar gutter={gutter}>
          <WalletEmptyAction cafe={nearest} onCafe={onCafe} onFindCafe={onFindCafe} />
        </ActionBar>
      ) : null}
    </View>
  );
}

const sentence = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ');

function FirstReward({
  one,
  now,
  savedAt,
  onPress,
}: {
  one: WaitingReward;
  now: Date;
  savedAt: number | null;
  onPress: () => void;
}) {
  const { card, reward, saved } = one;
  const state = rewardState(one, now, savedAt);
  const where = whereText(card);
  const title = rewardTitle(reward, card.brand);
  const whole = useWholeParts('small');
  const { quiet, onTextLayout } = useQuietDots({ variant: 'small', tabular: true });
  return (
    <HomeScene
      key={reward.id}
      size="wallet"
      cafe={card.brand.cafes[0] ?? card.brand}
      tone="pink"
      closed={card.open === false}
      rewardReady={!saved}
      title={title}
      label={sentence(title, state.text, where)}
      onPress={onPress}
      testID="wallet-first-reward"
    >
      <Text variant="small" tabular style={styles.centred} onTextLayout={onTextLayout}>
        <Text variant="small" weight="semibold" color={state.color} testID="wallet-first-state">
          {whole(state.text)}
        </Text>
        {where ? quiet(` · ${whole(where)}`, dotsIn(state.text)) : ''}
      </Text>
    </HomeScene>
  );
}

function FirstCard({ card, onPress }: { card: PlacedCard; onPress: () => void }) {
  const { brand, punches, slots } = card;
  const where = whereText(card);
  const area = brandAreas(brand);
  const whole = useWholeParts('small');
  const line = rewardLine(punches, slots);
  const { quiet, onTextLayout } = useQuietDots({ variant: 'small', tabular: true });
  return (
    <HomeScene
      key={brand.id}
      size="wallet"
      cafe={brand.cafes[0] ?? brand}
      tone="pink"
      closed={card.open === false}
      title={brand.name}
      label={sentence(brand.name, spokenCount(punches, slots), where, cardRule(card), area)}
      onPress={onPress}
      testID="wallet-first-card"
    >
      <Text variant="small" tabular style={styles.centred} onTextLayout={onTextLayout}>
        <Text variant="small" weight="semibold" color="pink">
          {whole(line)}
        </Text>
        {where ? quiet(` · ${whole(where)}`, dotsIn(line)) : ''}
      </Text>
      <MiniPunchRow punches={punches} slots={slots} />
      <PartsText variant="small" color="textMuted" tabular style={styles.centred}>
        {[cardRule(card), area].filter(Boolean).join(' · ')}
      </PartsText>
    </HomeScene>
  );
}

const dotsIn = (line: string) => line.split('·').length - 1;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    gap: space[5],
  },
  intro: {
    gap: 6,
  },
  // Home's scene stands closer to the line over it than this one.
  street: {
    marginTop: space[3],
  },
  centred: {
    textAlign: 'center',
  },
});
