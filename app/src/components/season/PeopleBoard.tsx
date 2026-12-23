// 11.1 Leaderboard, people (D99): the top three, a line saying how many are above and below you, then
// a list that scrolls, up to 49 people above you and 50 below, opening with your own row in view.
// The top three stay above the list and are not repeated in it. Someone who hides from boards is "A
// Commotion member" to everyone else. With large text, or on a short phone, the list would have no
// room under the top three, so they scroll away with it; it still opens at your row.
import { memo, useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BoardPlace, SeasonPeople } from '../../data';
import { daysLeftText, dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, space } from '../../theme';
import { LeaderboardRow, PressableScale, Text } from '../ui';
import { HIDDEN_MEMBER } from '../ui/LeaderboardRow';
import { LARGE_TEXT, useTextScale } from '../ui/textScale';
import { Initials, PageTitle, xpText } from './parts';

export const XP_FOOTNOTE =
  'XP comes from coffees at partner cafés and from challenges. It shows your standing only and is never spent.';

/** "Lahore · ends 31 Dec · 14 days left"; a past month is "Lahore · ended 30 Nov". */
export function seasonLine(people: Pick<SeasonPeople, 'city' | 'endsAt'>, now: Date): string {
  const end = new Date(people.endsAt);
  if (end < now) return `${people.city} · ended ${dayMonth(end)}`;
  return `${people.city} · ends ${dayMonth(end)} · ${daysLeftText(end, now)}`;
}

/** "43 above you, 50 below": the people in the list, the top three apart. Null when it needs no line. */
export function listLine({ list, you }: Pick<SeasonPeople, 'list' | 'you'>): string | null {
  if (!list.length) return null;
  const mine = list.findIndex((p) => p.you);
  if (mine < 0 && you?.kind !== 'notYet') {
    // You are in the top three, or not in this month.
    return `${list.length} ${list.length === 1 ? 'other' : 'others'}`;
  }
  const above = mine < 0 ? list.length : mine;
  const below = list.length - 1 - mine;
  if (mine < 0 || !below) return above ? `${above} above you` : null;
  return above ? `${above} above you, ${below} below` : `${below} below you`;
}

/** One row of the list: a place, or your own row before your first XP. */
type Item = BoardPlace | { notYet: string };

const ROW_GAP = 6;
/** Rows of the list above your own when it opens, as the board draws it. */
const ABOVE_ON_OPEN = 2;
/** The height the list needs inside the safe area to be worth keeping under the top three. */
const ROOM = 700;
const ROOM_FOR_TEXT = 240;

/**
 * Each row's height, known before it is drawn, so the list opens exactly at yours and only the rows
 * near the screen exist. 52 and 60 as drawn; larger text gets two lines for a name, and large
 * text the XP under it.
 */
function rowHeights(scale: number) {
  const lines = scale > 1.1 ? 2 : 1;
  const name = 20 * lines * scale;
  const behind = 18 * lines * scale;
  const xp = scale >= LARGE_TEXT ? 20 * scale : 0;
  return {
    lines,
    other: Math.max(52, Math.ceil(name + xp) + 18),
    you: Math.max(60, Math.ceil(name + behind + xp) + 20),
  };
}

/** How the board stands at this text size, in the room between the bars: for it and its outline. */
export function boardLayout(scale: number, room: number) {
  return {
    rows: rowHeights(scale),
    gap: ROW_GAP,
    /** The top three are rows, not steps. */
    listed: scale >= LARGE_TEXT,
    /** The month and the top three scroll with the list. */
    together: scale >= LARGE_TEXT || room < ROOM + ROOM_FOR_TEXT * Math.max(0, scale - 1),
  };
}

export function PeopleBoard({
  people,
  now,
  onPastSeasons,
}: {
  people: SeasonPeople;
  now: Date;
  onPastSeasons: () => void;
}) {
  const scale = useTextScale();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { you } = people;
  const items: Item[] =
    you?.kind === 'notYet' ? [...people.list, { notYet: you.name }] : people.list;
  const mine = items.findIndex((item) => 'notYet' in item || item.you);
  const { rows, together, listed } = boardLayout(scale, height - insets.top - insets.bottom);

  const list = useRef<FlatList<Item>>(null);
  /** The top three's height while they scroll with the list. */
  const [headHeight, setHeadHeight] = useState(0);
  const offsetOf = (index: number) =>
    index * (rows.other + ROW_GAP) + (mine >= 0 && index > mine ? rows.you - rows.other : 0);
  // Where it opens. Later reads move the rows, not the person's place in the list.
  const [opensAt] = useState(() => Math.max(0, mine - ABOVE_ON_OPEN));
  const opened = useRef(false);

  const onHeadLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.height;
    setHeadHeight(measured);
    if (opened.current) return;
    opened.current = true;
    if (opensAt > 0) {
      list.current?.scrollToOffset({ offset: measured + offsetOf(opensAt), animated: false });
    }
  };

  const ahead = you?.kind === 'ranked' ? you.ahead : null;
  const behind = ahead ? `${xpText(ahead.xp)} behind #${ahead.rank}` : undefined;
  const renderItem = ({ item }: ListRenderItemInfo<Item>) =>
    'notYet' in item ? (
      <NotYetRow name={item.notYet} height={rows.you} lines={rows.lines} />
    ) : (
      <PlaceRow
        rank={item.rank}
        name={item.name}
        xp={item.xp}
        you={item.you}
        hidden={item.hidden}
        behind={item.you ? behind : undefined}
        height={item.you ? rows.you : rows.other}
        lines={rows.lines}
      />
    );

  const line = listLine(people);
  const head = (
    <View style={styles.head} onLayout={together ? onHeadLayout : undefined}>
      <PageTitle
        title={`${people.month} season`}
        line={seasonLine(people, now)}
        aside={
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel="Past seasons"
            onPress={onPastSeasons}
            style={styles.past}
            testID="season-past"
          >
            <Text variant="small" weight="semibold">
              Past seasons
            </Text>
          </PressableScale>
        }
      />
      {people.top.length ? (
        listed ? (
          <View style={styles.rows} accessibilityLabel={topLabel(people.top)} testID="season-top">
            {people.top.map((p) => (
              <PlaceRow
                key={p.rank}
                rank={p.rank}
                name={p.name}
                xp={p.xp}
                you={p.you}
                hidden={p.hidden}
                behind={p.you ? behind : undefined}
                top
              />
            ))}
          </View>
        ) : (
          <Podium top={people.top} />
        )
      ) : (
        <Text variant="small" color="textMuted" testID="season-empty">
          {new Date(people.endsAt) < now
            ? 'Nobody earned XP that month.'
            : 'Nobody has XP yet this season. The first check-in tops the board.'}
        </Text>
      )}
      {line ? <ListLine text={line} /> : null}
    </View>
  );

  return (
    <View style={styles.board}>
      {together ? null : head}
      <FlatList
        ref={list}
        style={styles.list}
        contentContainerStyle={styles.listEnd}
        data={items}
        renderItem={renderItem}
        keyExtractor={(item) => ('notYet' in item ? 'you' : String(item.rank))}
        getItemLayout={(_, index) => ({
          index,
          length: (index === mine ? rows.you : rows.other) + ROW_GAP,
          offset: (together ? headHeight : 0) + offsetOf(index),
        })}
        initialScrollIndex={opensAt || undefined}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        ListHeaderComponent={together ? head : undefined}
        ListFooterComponent={
          <Text variant="label" color="textMuted" style={styles.footnote}>
            {XP_FOOTNOTE}
          </Text>
        }
        accessibilityLabel="People around you"
        testID="season-list"
      />
    </View>
  );
}

/**
 * One place, by the shared row (board 3.1). It takes plain values, so a fresh read of the board
 * draws again only the rows that changed.
 */
const PlaceRow = memo(function PlaceRow({
  rank,
  name,
  xp,
  you,
  hidden,
  behind,
  top = false,
  height,
  lines = 1,
}: Omit<BoardPlace, 'hidden'> & {
  hidden: boolean;
  behind?: string;
  top?: boolean;
  /** Set in the list; the top three grow with their words. */
  height?: number;
  lines?: number;
}) {
  return (
    <LeaderboardRow
      place={rank}
      name={name}
      xp={xp}
      kind={you ? 'you' : hidden ? 'hidden' : top ? 'top' : 'default'}
      behind={behind}
      fixed={height ? { height, lines } : undefined}
      testID={you ? 'season-you' : `season-place-${rank}`}
    />
  );
});

/** No XP yet: your row asks for the first check-in (Proposed, built as written). */
function NotYetRow({ name, height, lines }: { name: string; height: number; lines: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`${name}, you, not on the board yet. Check in once to join.`}
      style={[styles.notYet, { height }]}
      testID="season-you"
    >
      <View style={styles.notYetPlace} />
      <Initials name={name} size={32} lit />
      <View style={styles.who}>
        <Text variant="small" weight="semibold" numberOfLines={lines}>
          {`${name} (you)`}
        </Text>
        <Text variant="label" color="cyan" numberOfLines={lines}>
          Check in once to join
        </Text>
      </View>
    </View>
  );
}

/** "43 above you, 50 below", between two rules. */
function ListLine({ text }: { text: string }) {
  return (
    <View style={styles.gap} accessible accessibilityLabel={text} testID="season-line">
      <View style={styles.gapRule} />
      <Text variant="label" color="textMuted" style={styles.lineText}>
        {text}
      </Text>
      <View style={styles.gapRule} />
    </View>
  );
}

const topLabel = (top: BoardPlace[]) => (top.length < 3 ? 'Top of the board' : 'Top three');

/**
 * The top three side by side: second, first, third, the first raised and edged in cyan. With one
 * or two people on the board they share the width, and no step stands empty.
 */
function Podium({ top }: { top: BoardPlace[] }) {
  const order = [top[1], top[0], top[2]];
  return (
    <View style={styles.podium} accessibilityLabel={topLabel(top)} testID="season-top">
      {order.map((p) =>
        p ? (
          <View
            key={p.rank}
            accessible
            accessibilityLabel={`Number ${p.rank}, ${shownName(p)}, ${xpText(p.xp)}`}
            style={[styles.step, p.rank === 1 ? styles.first : null]}
            testID={`season-top-${p.rank}`}
          >
            <Text variant="label" weight="semibold" color="cyan" tabular>
              {`#${p.rank}`}
            </Text>
            <Initials
              name={p.name}
              size={p.rank === 1 ? 52 : 44}
              lit={p.rank === 1}
              ring={p.rank !== 1}
              hidden={p.hidden}
            />
            <Text
              variant="label"
              weight="semibold"
              color={p.hidden ? 'textMuted' : 'text'}
              style={styles.center}
            >
              {shownName(p)}
            </Text>
            <Text variant="label" color="cyan" tabular>
              {xpText(p.xp)}
            </Text>
          </View>
        ) : null,
      )}
    </View>
  );
}

const shownName = (p: BoardPlace) =>
  p.hidden ? HIDDEN_MEMBER : p.you ? `${p.name} (you)` : p.name;

export const styles = StyleSheet.create({
  board: {
    flex: 1,
  },
  head: {
    gap: space[4],
    paddingBottom: space[2],
  },
  list: {
    flex: 1,
  },
  listEnd: {
    paddingBottom: space[8],
  },
  footnote: {
    paddingTop: space[2],
  },
  lineText: {
    flexShrink: 1,
    textAlign: 'center',
  },
  // A 48 tap area that takes no more room than its line.
  past: {
    minHeight: 48,
    marginVertical: -space[3],
    justifyContent: 'center',
  },
  podium: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  step: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: space[2],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  first: {
    paddingTop: space[5],
    borderColor: colors.cyan,
  },
  center: {
    textAlign: 'center',
  },
  rows: {
    gap: ROW_GAP,
  },
  gap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  gapRule: {
    flex: 1,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
  notYet: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: space[2],
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.strong,
    borderColor: colors.cyan,
    borderRadius: radii.inner,
  },
  notYetPlace: {
    minWidth: 32,
  },
  who: {
    flex: 1,
    minWidth: 0,
  },
});
