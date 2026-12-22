// The Communities tab (12.1, and 12.2 before you join one): this week's events from your
// communities, yours with their next event, and every other one to discover, filtered by kind.
// Parts with nothing in them are left out.
import { Bell, ChevronRight, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COMMUNITY_TAGS,
  type CommunitiesTab,
  type CommunityRow,
  type EventCard,
  type Loaded,
} from '../../data';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { useLargeText } from '../ui/textScale';
import {
  Body,
  Button,
  CommunityMark,
  FilterChip,
  Heading,
  Icon,
  PressableScale,
  Text,
} from '../ui';
import { nextLine, shortWhen, weekStatus } from './format';
import { SectionTitle } from './parts';
import { WalletTicket } from '../WalletTicket';

const ALL = 'All';
const CHIPS = [ALL, ...COMMUNITY_TAGS] as const;

export type CommunitiesTabViewProps = {
  loaded: Loaded<CommunitiesTab | null>;
  now: Date;
  onEvent: (id: string) => void;
  onCommunity: (id: string) => void;
  /** Left out in the first version, which has no notifications. */
  onNotifications?: () => void;
  /** Nobody is signed in and the communities need it: the way to sign in. */
  onSignIn?: () => void;
  /** False says nothing of the map, which does not show them yet. */
  whole?: boolean;
};

export function CommunitiesTabView({
  loaded,
  now,
  onEvent,
  onCommunity,
  onNotifications,
  onSignIn,
  whole = true,
}: CommunitiesTabViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const [tag, setTag] = useState<(typeof CHIPS)[number]>(ALL);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const discover = (tab?.discover ?? []).filter((r) => tag === ALL || r.tag === tag);
  const joinedNone = tab !== null && tab.mine.length === 0;

  return (
    <ScrollView
      testID="communities"
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space[2] }]}
    >
      <BlockTop />
      <View style={[styles.topBar, { paddingHorizontal: gutter }]}>
        <Icon icon={Users} />
        <Text variant="topBar" weight="semibold" style={styles.flex}>
          Communities
        </Text>
        <WalletTicket />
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

      <View style={[styles.intro, { paddingHorizontal: gutter }]}>
        <Heading>Communities</Heading>
        <Body small color="textMuted">
          Lahore · groups that meet at partner cafés
        </Body>
      </View>

      {/* No kinds to choose from before there are two to discover. */}
      {tab && tab.discover.length < 2 && tag === ALL ? null : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.chips, { paddingHorizontal: gutter }]}
          accessibilityRole="tablist"
          accessibilityLabel="Kinds of community"
        >
          {CHIPS.map((label) => (
            <FilterChip
              key={label}
              label={label}
              selected={tag === label}
              onPress={() => setTag(label)}
              testID={`chip-${label}`}
            />
          ))}
        </ScrollView>
      )}

      <View style={[styles.body, { paddingHorizontal: gutter }]}>
        {loaded.status === 'loading' ? (
          <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
        ) : loaded.status === 'error' ? (
          <ErrorLine text="Could not load communities. Check your connection and try again." />
        ) : null}

        {loaded.status === 'ready' && !tab && onSignIn ? (
          <View style={styles.note} testID="communities-sign-in">
            <Body>Sign in to see the communities and join one.</Body>
            <Button label="Sign in" onPress={onSignIn} />
          </View>
        ) : null}

        {joinedNone ? (
          <View style={styles.note} testID="communities-none">
            <Body>
              {tab.discover.length
                ? `You have not joined a community yet. Join one below and its events will show here${whole ? ' and on the map' : ''}.`
                : 'There are no communities yet. New ones show here.'}
            </Body>
          </View>
        ) : null}

        {tab && tab.week.length > 0 ? (
          <View>
            <SectionTitle>This week</SectionTitle>
            <View style={styles.list} testID="this-week">
              {tab.week.map((event, i) => (
                <WeekRow
                  key={event.id}
                  event={event}
                  now={now}
                  divider={i > 0}
                  onPress={() => onEvent(event.id)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {tab && tab.mine.length > 0 ? (
        <View style={styles.block}>
          <View style={{ paddingHorizontal: gutter }}>
            <SectionTitle>Your communities</SectionTitle>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.mine, { paddingHorizontal: gutter }]}
            testID="your-communities"
          >
            {tab.mine.map((row) => (
              <MineCard
                key={row.community.id}
                row={row}
                now={now}
                onPress={() => onCommunity(row.community.id)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {tab && tag !== ALL && discover.length === 0 ? (
        <View style={{ paddingHorizontal: gutter }}>
          <Body color="textMuted" testID="communities-no-kind">
            No other communities of this kind yet.
          </Body>
        </View>
      ) : null}

      {discover.length > 0 ? (
        <View style={[styles.block, { paddingHorizontal: gutter }]}>
          <SectionTitle>Discover</SectionTitle>
          <View style={styles.discover} testID="discover">
            {discover.map((row) => (
              <DiscoverRow
                key={row.community.id}
                row={row}
                onPress={() => onCommunity(row.community.id)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function WeekRow({
  event,
  now,
  divider,
  onPress,
}: {
  event: EventCard;
  now: Date;
  divider: boolean;
  onPress: () => void;
}) {
  const when = `${shortWhen(new Date(event.startsAt), now)} · ${event.cafe.shortName}`;
  const status = weekStatus(event);
  // With large text the name wraps in full and the count goes under it.
  const below = useLargeText();
  const count = (
    <Text variant="small" weight="semibold" tabular color={status.caution ? 'caution' : 'text'}>
      {status.text}
    </Text>
  );
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${event.community.name}, ${event.title}, ${when}, ${status.text}`}
      onPress={onPress}
      style={[styles.weekRow, divider ? styles.divider : null]}
      testID={`week-${event.id}`}
    >
      <CommunityMark name={event.community.name} size="list" />
      <View style={styles.words}>
        <Text weight="semibold">{event.community.name}</Text>
        <Text variant="small" color="textMuted" tabular>
          {when}
        </Text>
        {below ? count : null}
      </View>
      {below ? null : count}
    </PressableScale>
  );
}

function MineCard({ row, now, onPress }: { row: CommunityRow; now: Date; onPress: () => void }) {
  // With large text the card widens so a name breaks between words, not inside one.
  const large = useLargeText();
  const next = row.next ? nextLine(new Date(row.next.startsAt), now) : 'No event planned yet';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${row.community.name}, ${next}`}
      onPress={onPress}
      style={[styles.mineCard, large ? styles.mineCardLarge : null]}
      testID={`mine-${row.community.id}`}
    >
      <CommunityMark name={row.community.name} size="list" />
      <View style={styles.mineWords}>
        <Heading level="section">{row.community.name}</Heading>
        <Text variant="label" color="textMuted" tabular>
          {next}
        </Text>
      </View>
    </PressableScale>
  );
}

function DiscoverRow({ row, onPress }: { row: CommunityRow; onPress: () => void }) {
  const meets = row.meetsAt
    ? `${row.community.kind} · meets at ${row.meetsAt.name}`
    : row.community.kind;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${row.community.name}, ${meets}, ${row.often}`}
      onPress={onPress}
      style={styles.discoverRow}
      testID={`discover-${row.community.id}`}
    >
      <CommunityMark name={row.community.name} size="card" />
      <View style={styles.words}>
        <Heading level="section">{row.community.name}</Heading>
        <Text variant="small">{meets}</Text>
        <Text variant="small" color="textMuted">
          {row.often}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingBottom: space[8],
  },
  topBar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  flex: {
    flex: 1,
  },
  bell: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    marginRight: -space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: {
    marginTop: space[4],
    gap: space[1],
  },
  chips: {
    gap: space[2],
    paddingVertical: space[5],
  },
  body: {
    gap: space[6],
  },
  note: {
    gap: space[4],
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  list: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  weekRow: {
    minHeight: 72,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  block: {
    marginTop: space[6],
  },
  mine: {
    gap: space[3],
  },
  mineCardLarge: {
    width: 264,
  },
  mineCard: {
    width: 168,
    minHeight: 128,
    padding: space[4],
    justifyContent: 'space-between',
    gap: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  mineWords: {
    gap: 2,
  },
  discover: {
    gap: space[3],
  },
  discoverRow: {
    minHeight: 88,
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
