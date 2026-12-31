// 11.2 Leaderboard, communities: communities ranked by verified attendances at their events this
// season, never by member count. It reads N7's community board (`communityBoardOf`). A community
// you are a member of is marked "(yours)" with a cyan edge. Before anyone is scanned at an event
// this season, the names show without ranks.
import { StyleSheet, View } from 'react-native';

import type { CommunityBoard } from '../../data';
import { borderWidth, colors, radii, space } from '../../theme';
import { CommunityMark, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { PageTitle } from './parts';

export const COMMUNITIES_LINE = 'Ranked by verified attendances at events this season.';
export const ATTENDANCE_NOTE =
  'An attendance counts when a member checks in at the host café while the event is on.';
/** Nobody was scanned at an event in the season, so there is nothing to rank. */
export const NO_COMMUNITY_BOARD = 'The community board has not started yet.';
export const NO_RANKS_YET = 'Ranks start when the first member is checked in at an event.';

type Row = CommunityBoard['rows'][number];

/** "9 events · Oakline, Grove Coffee". */
export function communityMeta(row: Row): string {
  const events = `${row.events} ${row.events === 1 ? 'event' : 'events'}`;
  return row.cafes.length ? `${events} · ${row.cafes.join(', ')}` : events;
}

export function CommunitiesBoard({
  board,
  onOpen,
}: {
  board: CommunityBoard;
  onOpen: (communityId: string) => void;
}) {
  const ranked = board.rows.some((r) => r.attended > 0);
  return (
    <>
      <PageTitle title={`${board.season} season`} line={COMMUNITIES_LINE} />
      {board.rows.length ? (
        <View style={styles.rows}>
          {board.rows.map((row) => (
            <CommunityRow
              key={row.community.id}
              row={row}
              ranked={ranked}
              onPress={() => onOpen(row.community.id)}
            />
          ))}
        </View>
      ) : null}
      <Text variant="label" color="textMuted">
        {ranked ? ATTENDANCE_NOTE : NO_RANKS_YET}
      </Text>
    </>
  );
}

/** In place of the board while there is none. `month` is the season's, "December". */
export function NoCommunityBoard({ month }: { month: string }) {
  return (
    <>
      <PageTitle title={`${month} season`} line={COMMUNITIES_LINE} />
      <Text variant="small" color="textMuted" testID="community-board-empty">
        {NO_COMMUNITY_BOARD}
      </Text>
    </>
  );
}

function CommunityRow({
  row,
  ranked,
  onPress,
}: {
  row: Row;
  ranked: boolean;
  onPress: () => void;
}) {
  const name = row.yours ? `${row.community.name} (yours)` : row.community.name;
  const meta = communityMeta(row);
  const spoken = ranked
    ? `Number ${row.rank}, ${name}, ${meta}, ${row.attended} attended`
    : `${name}, ${meta}`;
  const large = useLargeText();
  const rank = ranked ? (
    <Text
      variant="small"
      weight={row.yours ? 'semibold' : 'regular'}
      color={row.yours ? 'cyan' : 'textMuted'}
      tabular
      style={styles.rank}
    >
      {`#${row.rank}`}
    </Text>
  ) : null;
  const names = (
    // In a column `flex` would leave the names no height, and they would lie over the next row.
    <View style={large ? null : styles.names}>
      <Text variant="small" weight="semibold">
        {name}
      </Text>
      <Text variant="label" color="textMuted">
        {meta}
      </Text>
    </View>
  );
  const count = ranked ? (
    <View style={styles.count}>
      <Text weight="semibold" color="cyan" tabular>
        {String(row.attended)}
      </Text>
      <Text variant="tab" color="textMuted">
        attended
      </Text>
    </View>
  ) : null;
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={spoken}
      accessibilityState={row.yours ? { selected: true } : undefined}
      onPress={onPress}
      style={[styles.row, large ? styles.rowStacked : null, row.yours ? styles.yours : null]}
      testID={`community-row-${row.community.id}`}
    >
      {large ? (
        // At large text the names take the whole width, under the rank, mark and count.
        <>
          <View style={styles.top}>
            {rank}
            <CommunityMark id={row.community.id} name={row.community.name} size="list" />
            <View style={styles.fill} />
            {count}
          </View>
          {names}
        </>
      ) : (
        <>
          {rank}
          <CommunityMark id={row.community.id} name={row.community.name} size="list" />
          {names}
          {count}
        </>
      )}
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  rows: {
    gap: 6,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
  rowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: space[2],
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  fill: {
    flex: 1,
  },
  yours: {
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.strong,
    borderColor: colors.cyan,
  },
  rank: {
    minWidth: 28,
  },
  names: {
    flex: 1,
    minWidth: 0,
  },
  count: {
    alignItems: 'flex-end',
  },
});
