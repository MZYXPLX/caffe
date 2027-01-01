// Most visited this month: the communities whose events the most guests came to. The first three on the
// Communities tab (12.1), all of them on a page of their own (12.24). One month and no points; nothing at all
// until three communities have had guests, which the server decides.
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded, MostVisited } from '../../data';
import { borderWidth, colors, screenGutter, space, tapTarget } from '../../theme';
import { MostVisitedOutline } from '../outlines/communities';
import { ReadFailed, SavedLine } from '../states';
import { ScreenScroll } from '../ScreenScroll';
import { BackTo } from '../friends/parts';
import { Body, CommunityMark, Heading, PartsText, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

export const MOST_VISITED = 'Most visited this month';
/** How many the tab has. */
const ON_TAB = 3;
/** What stands beside the words of a row: the place, the mark and the number of guests. */
const BESIDE = 180;

type Visited = MostVisited['communities'][number];
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One community: its place, its mark and name, and how many guests came. */
function VisitedRow({
  row,
  rank,
  full = false,
  onPress,
}: {
  row: Visited;
  rank: number;
  /** On its own page: how many events it held, and whether it is yours. */
  full?: boolean;
  onPress: () => void;
}) {
  const large = useLargeText();
  const guests = count(row.guests, 'guest');
  const events = count(row.events, 'event');
  const number = (
    <Text variant="small" weight="semibold" tabular>
      {guests}
    </Text>
  );
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[
        `Number ${rank}`,
        row.name,
        guests,
        full ? events : null,
        full && row.yours ? 'yours' : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={[styles.row, large ? styles.rowLarge : null, rank > 1 ? styles.divided : null]}
      testID={`visited-${row.id}`}
    >
      <Text
        variant="section"
        // A number, not a heading.
        accessibilityRole="text"
        color="white"
        tabular
        style={styles.rank}
      >
        {`#${rank}`}
      </Text>
      <CommunityMark id={row.id} name={row.name} size="list" />
      <View style={styles.words}>
        <Text weight="semibold">{row.name}</Text>
        {full ? (
          <PartsText variant="small" color="textMuted" tabular beside={BESIDE}>
            {row.yours ? `${events} · Yours` : events}
          </PartsText>
        ) : null}
        {/* Under the name, so that this keeps the row's width. */}
        {large ? number : null}
      </View>
      {large ? null : number}
    </PressableScale>
  );
}

/** On the Communities tab. Left out below three communities. */
export function MostVisitedSection({
  visited,
  onCommunity,
  onAll,
}: {
  visited: MostVisited | null;
  onCommunity: (id: string) => void;
  onAll: () => void;
}) {
  const large = useLargeText();
  if (!visited?.communities.length) return null;
  return (
    <View testID="most-visited">
      <View style={styles.head}>
        <Heading level="section" accessibilityRole="header" style={styles.title}>
          {MOST_VISITED}
        </Heading>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="See all, most visited this month"
          onPress={onAll}
          style={[styles.all, large ? styles.allLarge : null]}
          testID="most-visited-all"
        >
          <Text variant="small" weight="semibold">
            See all
          </Text>
        </PressableScale>
      </View>
      {visited.communities.slice(0, ON_TAB).map((row, i) => (
        <VisitedRow key={row.id} row={row} rank={i + 1} onPress={() => onCommunity(row.id)} />
      ))}
    </View>
  );
}

/** 12.24: every community that had guests this month. */
export function MostVisitedView({
  loaded,
  backTo,
  onBack,
  onCommunity,
}: {
  loaded: Loaded<MostVisited | null>;
  /** The name of the page Back leads to. */
  backTo: string | undefined;
  onBack: () => void;
  onCommunity: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rows = loaded.status === 'ready' ? (loaded.data?.communities ?? []) : [];
  return (
    <ScreenScroll
      testID="most-visited-page"
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top, paddingHorizontal: screenGutter(width) },
      ]}
    >
      {/* It has its own room at the sides. */}
      <View style={{ marginHorizontal: -screenGutter(width) }}>
        <BackTo page={backTo} onBack={onBack} />
      </View>
      <View style={styles.intro}>
        <Heading level="headline" accessibilityRole="header">
          {MOST_VISITED}
        </Heading>
        <Text variant="small" color="textMuted">
          {"Guests who came to an event. Hosts don't count."}
        </Text>
      </View>
      {loaded.status === 'loading' ? (
        <MostVisitedOutline />
      ) : loaded.status === 'error' ? (
        <ReadFailed />
      ) : (
        <View>
          <SavedLine loaded={loaded} what="this list" />
          {rows.map((row, i) => (
            <VisitedRow
              key={row.id}
              row={row}
              rank={i + 1}
              full
              onPress={() => onCommunity(row.id)}
            />
          ))}
          {rows.length === 0 ? (
            <Body color="textMuted" testID="most-visited-none">
              The list starts once three communities have had guests this month.
            </Body>
          ) : null}
        </View>
      )}
    </ScreenScroll>
  );
}

export const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    paddingBottom: space[8],
    gap: space[5],
  },
  intro: {
    gap: 6,
  },
  head: {
    marginBottom: space[1],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  title: {
    flexShrink: 1,
  },
  all: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    marginVertical: -11,
    paddingLeft: space[4],
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  // It can go under the title: level with it, and clear of it.
  allLarge: {
    marginVertical: 0,
    paddingLeft: 0,
    alignItems: 'flex-start',
  },
  row: {
    minHeight: 68,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: 'transparent',
  },
  rowLarge: {
    paddingVertical: 14,
    alignItems: 'flex-start',
  },
  divided: {
    borderTopColor: colors.line,
  },
  rank: {
    minWidth: 30,
    marginRight: -space[1],
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
});
