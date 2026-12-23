// "Your cards": a row of punch cards to swipe through, or the one card on the first day.
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PunchCard } from '../../data';
import { daysBetween } from '../../lib/dates';
import { home, screenGutter, space } from '../../theme';
import { CafeIcon } from '../ui/CafeIcon';
import { Heading, Label, MiniPunchRow, spokenCount } from '../ui';
import { useTextScalePreview } from '../ui/textScale';
import { CardLink, HomeSection } from './shared';

export function CardsSection({
  cards,
  now,
  onOpen,
  onAll,
}: {
  cards: PunchCard[];
  now: Date;
  /** Opens one card (canvas 8b). */
  onOpen: (card: PunchCard) => void;
  /** Opens Wallet, every card (8a). */
  onAll: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const gutter = screenGutter(width);
  const preview = useTextScalePreview();
  const scale = Math.min(home.maxTileScale, Math.max(1, fontScale, preview));
  const alone = cards.length === 1;

  return (
    <HomeSection
      title="Your cards"
      link={alone ? undefined : { label: `All ${cards.length} cards`, onPress: onAll }}
    >
      {alone ? (
        <CardTile card={cards[0]!} now={now} onOpen={() => onOpen(cards[0]!)} />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // The row runs to the screen's edges, past the gutters.
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={[styles.row, { paddingHorizontal: gutter }]}
        >
          {cards.map((card) => (
            <CardTile
              key={card.cafe.id}
              card={card}
              now={now}
              onOpen={() => onOpen(card)}
              width={Math.round(home.cardTileWidth * scale)}
            />
          ))}
        </ScrollView>
      )}
    </HomeSection>
  );
}

function CardTile({
  card,
  now,
  onOpen,
  width,
}: {
  card: PunchCard;
  now: Date;
  onOpen: () => void;
  /** Fixed width in the row; the full width when it is the only card. */
  width?: number;
}) {
  const { cafe, punches, slots, joinedAt } = card;
  const joinedToday = joinedAt ? daysBetween(new Date(joinedAt), now) === 0 : false;
  const place = joinedToday ? `${cafe.area} · joined today` : cafe.area;
  return (
    <CardLink
      label={[
        cafe.name,
        place.replace(' · ', ', '),
        punches === null ? null : spokenCount(punches, slots),
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onOpen}
      // Alone, the card is as tall as its words (7.2); in the row the tiles share one height.
      style={[styles.tile, width === undefined ? null : [styles.inRow, { width }]]}
      testID="home-card"
    >
      <View
        style={styles.hut}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <CafeIcon
          cafe={cafe}
          tone="pink"
          width={home.cardTileHut}
          rewardReady={punches !== null && punches >= slots}
        />
      </View>
      <View style={styles.name}>
        <Heading level="section" accessibilityRole="none">
          {cafe.name}
        </Heading>
        <Label color="textMuted">{place}</Label>
      </View>
      <MiniPunchRow punches={punches} slots={slots} />
    </CardLink>
  );
}

export const styles = StyleSheet.create({
  row: {
    gap: space[3],
  },
  tile: {
    gap: 14,
  },
  inRow: {
    minHeight: home.cardTileMinHeight,
    justifyContent: 'space-between',
  },
  hut: {
    position: 'absolute',
    top: space[2],
    right: space[2],
  },
  name: {
    paddingRight: home.cardTileHut,
    gap: 2,
  },
});
