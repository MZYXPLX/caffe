// The ranked list's heading and rows (canvas 5a). Each row opens the café's full page. The rank
// and stars are white, the card line pink; nothing else carries a colour. A filter fades the cafés
// it leaves out and the rest close up (listMotion).
import { ChevronDown } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { MapCafe, RankedCafes } from '../../data';
import { hoursStatus, RANKED_FROM_REVIEWS } from '../../lib/cafe';
import { hutTone } from '../../lib/map/cafes';
import {
  anyRanked,
  cardLine,
  listMeta,
  listTitle,
  rankLabel,
  ratingLine,
  spokenRow,
  type RankScale,
} from '../../lib/rankedList';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { Body, CafeIcon, Heading, Icon, Label, PressableScale, Text } from '../ui';
import { rowEntering, rowExiting, rowLayout } from './listMotion';

/** The café's own building, as on the map (D65). */
export const ROW_ICON = 64;

export function ListHeading({
  list,
  onChange,
}: {
  list: Pick<RankedCafes, 'area' | 'city' | 'cafes'>;
  onChange: () => void;
}) {
  const where = list.area ?? `all of ${list.city}`;
  return (
    <View style={styles.heading}>
      <View style={styles.headingWords}>
        <Heading level="section" accessibilityRole="header">
          {listTitle(list)}
        </Heading>
        <Label color="textMuted">
          {anyRanked(list)
            ? "Ranked from verified visitors' reviews"
            : `Cafés are ranked from ${RANKED_FROM_REVIEWS} reviews.`}
        </Label>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change neighbourhood, ${where}`}
        onPress={onChange}
        style={({ pressed }) => [styles.change, pressed ? styles.pressed : null]}
      >
        <Text variant="small" weight="semibold">
          Change
        </Text>
        <Icon icon={ChevronDown} size="small" />
      </Pressable>
    </View>
  );
}

export const RankedRow = memo(function RankedRow({
  cafe,
  now,
  scale,
  reduceMotion,
  fadesIn = true,
  onOpen,
}: {
  cafe: MapCafe;
  now: number;
  scale: RankScale;
  reduceMotion: boolean;
  /** Off for a row that comes as the list scrolls: nothing moves for scrolling. */
  fadesIn?: boolean;
  onOpen: (cafe: MapCafe) => void;
}) {
  const card = cardLine(cafe);
  const city = scale === 'city';
  return (
    <Animated.View
      entering={fadesIn ? rowEntering(reduceMotion) : undefined}
      exiting={rowExiting(reduceMotion)}
      layout={rowLayout(reduceMotion)}
    >
      <PressableScale
        testID={`list-row-${cafe.id}`}
        accessibilityRole="button"
        accessibilityLabel={spokenRow(cafe, now, { scale, withArea: city })}
        accessibilityHint="Opens the café page"
        onPress={() => onOpen(cafe)}
        style={styles.row}
      >
        <CafeIcon
          cafe={cafe}
          width={ROW_ICON}
          tone={hutTone(cafe)}
          closed={hoursStatus(cafe, now) === 'closed'}
          rewardReady={card?.ready}
        />
        <View style={styles.words}>
          <View style={styles.nameLine}>
            <Text variant="small" weight="semibold" color="white" tabular>
              {rankLabel(cafe, scale)}
            </Text>
            <Heading level="section" style={styles.name}>
              {cafe.name}
            </Heading>
          </View>
          <Body small color="white" tabular>
            {ratingLine(cafe)}
          </Body>
          <Body small color="textMuted">
            {listMeta(cafe, now, city)}
          </Body>
          {card ? (
            <Text
              variant="label"
              weight="semibold"
              color={card.ready ? 'onNeon' : 'pink'}
              style={[styles.card, card.ready ? styles.cardReady : null]}
            >
              {card.text}
            </Text>
          ) : null}
        </View>
      </PressableScale>
    </Animated.View>
  );
});

/** Between the ranked cafés and the new ones. */
export function NewLine() {
  return (
    <View
      style={styles.newLine}
      accessible
      accessibilityLabel="New, not ranked yet"
      testID="list-new"
    >
      <View style={styles.newRule} />
      <Label color="textMuted">New, not ranked yet</Label>
      <View style={styles.newRule} />
    </View>
  );
}

/** When the filters leave nothing in this list. */
export function NoneShown({ onShowAll }: { onShowAll: () => void }) {
  return (
    <View style={styles.none}>
      <Body color="textMuted">No café here matches these filters. Turn one off to see more.</Body>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show every café"
        onPress={onShowAll}
        style={({ pressed }) => [styles.showAll, pressed ? styles.pressed : null]}
      >
        <Text weight="semibold">Show every café</Text>
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  newLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingVertical: space[1],
  },
  newRule: {
    flex: 1,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space[2],
  },
  headingWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  change: {
    minHeight: tapTarget.regular,
    paddingLeft: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderRadius: radii.button,
  },
  pressed: {
    opacity: 0.88,
  },
  row: {
    flexDirection: 'row',
    gap: space[3],
    padding: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: space[2],
  },
  name: {
    flexShrink: 1,
  },
  card: {
    alignSelf: 'flex-start',
    marginTop: 3,
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
    overflow: 'hidden',
  },
  cardReady: {
    backgroundColor: colors.pink,
  },
  none: {
    gap: space[3],
    paddingVertical: space[4],
  },
  showAll: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    paddingHorizontal: space[5],
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
