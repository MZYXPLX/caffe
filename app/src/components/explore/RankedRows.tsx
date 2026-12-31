// The café list (boards 8.7 and 8.21): the switch between nearest first and top rated, and a row for each
// café, drawn as it comes into view: a city has thousands. A café with a punch card and one without look
// the same. The score is white; nothing else carries a colour but the café's own icon.
import { ChevronDown } from 'lucide-react-native';
import { memo, useCallback, type JSX } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import type { MapCafe } from '../../data';
import type { ListOrder } from '../../lib/cafeList';
import { hoursStatus } from '../../lib/cafe';
import { hutTone, rewardReady } from '../../lib/map/cafes';
import { placeIn, rowMeta, scoreText, spokenRow, type TopRated } from '../../lib/rankedList';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { Body, CafeIcon, Heading, Icon, Label, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

/** The café's own building, as on the map (D65). */
export const ROW_ICON = 60;
/** More rows than the tallest phone shows, and as many again each time. */
export const ROWS_AT_ONCE = 12;

const RANKED_FROM = "Ranked from visitors' reviews";
const ORDERS: Record<ListOrder, { label: string; other: string }> = {
  nearest: { label: 'Nearest first', other: 'Top rated' },
  topRated: { label: 'Top rated', other: 'Nearest first' },
};

/** The order the cafés are in, and a tap for the other one. */
export function OrderSwitch({
  order,
  located,
  onPress,
}: {
  order: ListOrder;
  /** With location off there is no nearest: the tap turns it on. */
  located: boolean;
  /** Left out under search, which only says the order (8.18). */
  onPress?: () => void;
}) {
  const { label, other } = ORDERS[order];
  const large = useLargeText();
  if (!onPress) {
    return (
      <View style={styles.order} testID="list-order-line">
        <Label color="textMuted">{label}</Label>
        <Label color="textMuted">{RANKED_FROM}</Label>
      </View>
    );
  }
  return (
    <View style={[styles.order, large ? null : styles.orderOver]} pointerEvents="box-none">
      <Pressable
        testID="list-order"
        accessibilityRole="button"
        accessibilityLabel={
          located
            ? `Order: ${label}. Tap for ${other}`
            : `Order: ${label}. Location is off. Tap to turn it on, for ${other}`
        }
        onPress={onPress}
        style={({ pressed }) => [styles.orderButton, pressed ? styles.pressed : null]}
      >
        <Text variant="small" weight="semibold">
          {label}
        </Text>
        <Icon icon={ChevronDown} size="small" />
      </Pressable>
      <Label color="textMuted">{RANKED_FROM}</Label>
    </View>
  );
}

/** Takes plain values, so that a fresh read of the cafés draws again only the rows that changed. */
export const RankedRow = memo(function RankedRow({
  cafe,
  now,
  withArea = false,
  number = null,
  digits = 1,
  of,
  line = true,
  onOpen,
}: {
  cafe: MapCafe;
  now: number;
  /** It is outside the area the list is about, so it says where it is. */
  withArea?: boolean;
  /** In a top rated list: its place in it, which stands in front, and what the list is of. */
  number?: number | null;
  /** How many digits the longest number of the list has: every café stands clear of it, in one line. */
  digits?: number;
  of?: string;
  /** The line over it. Off for the first. */
  line?: boolean;
  onOpen: (cafe: MapCafe) => void;
}) {
  const large = useLargeText();
  const score = scoreText(cafe);
  // With large text the number would leave no room for the name: it goes beside the score, as nearest first.
  const inFront = of !== undefined && !large;
  const place = of === undefined ? placeIn(cafe, 'area') : number;
  const top = of === undefined ? undefined : { number, of };
  return (
    <PressableScale
      testID={`list-row-${cafe.id}`}
      accessibilityRole="button"
      accessibilityLabel={spokenRow(cafe, now, { withArea, place: top })}
      accessibilityHint="Opens the café page"
      onPress={() => onOpen(cafe)}
      style={[styles.row, line ? null : styles.rowFirst]}
    >
      {inFront ? (
        <View style={styles.place}>
          {/* As wide as the longest number of the list: figures are all as wide as each other. */}
          <Text variant="code" tabular numberOfLines={1} style={styles.widest}>
            {`#${'0'.repeat(digits)}`}
          </Text>
          <Text variant="code" color="white" tabular numberOfLines={1} style={styles.number}>
            {place === null ? '' : `#${place}`}
          </Text>
        </View>
      ) : null}
      <CafeIcon
        cafe={cafe}
        width={ROW_ICON}
        tone={hutTone(cafe)}
        closed={hoursStatus(cafe, now) === 'closed'}
        rewardReady={rewardReady(cafe)}
      />
      <View style={styles.words}>
        {/* The score goes under a name it has no room beside, rather than cutting it. */}
        <View style={styles.nameLine}>
          <Heading level="section" style={styles.name}>
            {cafe.name}
          </Heading>
          <Text weight="semibold" color="white" tabular>
            {score ?? 'New'}
            {score !== null && place !== null && !inFront ? (
              <Text variant="small" color="textMuted" tabular>{` · #${place}`}</Text>
            ) : null}
          </Text>
        </View>
        <Text variant="small" color="textMuted" tabular>
          {rowMeta(cafe, now, withArea)}
        </Text>
      </View>
    </PressableScale>
  );
});

/** What the rows of one list have in common. */
export type RowsOf = {
  /** Minutes after midnight, now. */
  now: number;
  /** The one area the list is about; null where every row says its own. */
  home: string | null;
  /** In a top rated list: each café's place, and what of. */
  top?: TopRated;
  onOpen: (cafe: MapCafe) => void;
};

/** One row of a list, with what they have in common worked out for it. */
export const rowOf = ({ now, home, top, onOpen }: RowsOf, cafe: MapCafe, first: boolean) => (
  <RankedRow
    cafe={cafe}
    now={now}
    withArea={cafe.area !== home}
    number={top?.placeOf(cafe)}
    digits={top?.digits}
    of={top?.of}
    line={!first}
    onOpen={onOpen}
  />
);

/** What every long list here shares: it draws the rows near the screen and forgets the others. */
export const LONG_LIST = {
  initialNumToRender: ROWS_AT_ONCE,
  maxToRenderPerBatch: ROWS_AT_ONCE,
  windowSize: 9,
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: 'on-drag',
} as const;

const keyOf = (cafe: MapCafe) => cafe.id;

/** Cafés in a list of any length. */
export function CafeRows({
  cafes,
  rows,
  gutter,
  header,
  empty,
  testID = 'list-scroll',
}: {
  cafes: readonly MapCafe[];
  rows: RowsOf;
  gutter: number;
  /** What scrolls away with the cafés. */
  header?: JSX.Element | null;
  /** In place of the cafés when there are none. */
  empty?: JSX.Element | null;
  testID?: string;
}) {
  const { now, home, top, onOpen } = rows;
  const renderItem = useCallback(
    ({ item, index }: { item: MapCafe; index: number }) =>
      rowOf({ now, home, top, onOpen }, item, index === 0),
    [now, home, top, onOpen],
  );
  return (
    <FlatList
      {...LONG_LIST}
      testID={testID}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]}
      data={cafes}
      renderItem={renderItem}
      keyExtractor={keyOf}
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={empty ?? undefined}
    />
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
  scroll: {
    flex: 1,
    minWidth: 0,
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  content: {
    paddingBottom: space[4],
  },
  order: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  // The board has 14 from the words to the first café; the button's tap area reaches into it.
  orderOver: {
    marginBottom: -16,
    zIndex: 1,
  },
  orderButton: {
    minHeight: tapTarget.regular,
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  pressed: {
    opacity: 0.88,
  },
  row: {
    minHeight: 80,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  rowFirst: {
    borderTopColor: 'transparent',
  },
  place: {
    minWidth: 32,
    marginRight: -6,
  },
  widest: {
    opacity: 0,
  },
  number: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  name: {
    flexShrink: 1,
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
