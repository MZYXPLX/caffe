// The Communities tab (12.1, and 12.2 before you join one): the ones you organise (12.15, 12.16),
// this week's events from your communities, yours with their next event, and every other one to
// discover, filtered by kind. Parts with nothing in them are left out. Someone who organises none
// has a + to submit theirs, and while that request waits a row in its place (12.19).
import { Bell, ChevronRight, Plus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COMMUNITY_TAGS,
  type CommunitiesTab,
  type CommunityRow,
  type EventCard,
  type Loaded,
  type ManagedNeed,
} from '../../data';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { CommunitiesOutline } from '../outlines/communities';
import { ReadFailed, SavedLine } from '../states';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { useLargeText } from '../ui/textScale';
import {
  Body,
  Button,
  CommunityMark,
  FilterChip,
  Heading,
  Icon,
  NotYet,
  PressableScale,
  Text,
} from '../ui';
import { managedLine, needsYou, nextLine, shortWhen, weekStatus } from './format';
import { SectionTitle } from './parts';
import { WalletTicket } from '../WalletTicket';

const ALL = 'All';
const CHIPS = [ALL, ...COMMUNITY_TAGS] as const;

export type CommunitiesTabViewProps = {
  loaded: Loaded<CommunitiesTab | null>;
  now: Date;
  onEvent: (id: string) => void;
  onCommunity: (id: string) => void;
  /** + and "Run a community? Submit it": 12.17. */
  onSubmit?: () => void;
  /** The waiting row: 12.20. */
  onRequest?: () => void;
  /** What waits in each community they organise, by id; null until it is read. */
  needs?: Record<string, ManagedNeed> | null;
  /** The bell. Left out: no bell. */
  onNotifications?: () => void;
  /** Nobody is signed in and the communities need it: the way to sign in. */
  onSignIn?: () => void;
};

/** The word fits beside three icons at 360 wide. The headline under it says it at full size. */
const BAR_TITLE_MAX = 1.35;

export function CommunitiesTabView({
  loaded,
  now,
  onEvent,
  onCommunity,
  onSubmit,
  onRequest,
  needs = null,
  onNotifications,
  onSignIn,
}: CommunitiesTabViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const [tag, setTag] = useState<(typeof CHIPS)[number]>(ALL);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const discover = (tab?.discover ?? []).filter((r) => tag === ALL || r.tag === tag);
  // An older saved copy has neither the ones they organise nor their request.
  const needed = (r: CommunityRow) => needsYou(needs?.[r.community.id]);
  const managed = [...(tab?.managed ?? [])].sort((a, b) => Number(needed(b)) - Number(needed(a)));
  const request = tab?.request;
  const waiting = request?.status === 'waiting' ? request : null;
  // One request at a time, a second community goes through the team, and nobody whose request broke
  // the rules can ask again. A request that could not be read says nothing.
  const canSubmit =
    onSubmit !== undefined &&
    tab !== null &&
    tab.signedIn &&
    managed.length === 0 &&
    (request === null || (request?.status === 'declined' && request.canSendAgain));
  const joinedNone = tab !== null && tab.mine.length === 0 && managed.length === 0;

  return (
    <ScreenScroll
      testID="communities"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space[2] }]}
    >
      <BlockTop />
      <View style={[styles.topBar, { paddingHorizontal: gutter }]}>
        <Icon icon={Users} />
        <Text
          variant="topBar"
          weight="semibold"
          style={styles.flex}
          maxFontSizeMultiplier={BAR_TITLE_MAX}
        >
          Communities
        </Text>
        <View style={styles.icons}>
          {canSubmit ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Submit your community"
              onPress={onSubmit}
              style={styles.icon}
              testID="submit-community"
            >
              <Icon icon={Plus} />
            </PressableScale>
          ) : null}
          <WalletTicket />
          {onNotifications ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              onPress={onNotifications}
              style={styles.icon}
            >
              <Icon icon={Bell} />
            </PressableScale>
          ) : null}
        </View>
      </View>

      <View style={[styles.intro, { paddingHorizontal: gutter }]}>
        <Heading>Communities</Heading>
        <Body small color="textMuted">
          Lahore · groups that meet at cafés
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

      <View
        style={[
          styles.body,
          { paddingHorizontal: gutter },
          loaded.status === 'error' ? styles.fills : null,
        ]}
      >
        <SavedLine loaded={loaded} what="communities" />
        {loaded.status === 'error' ? <ReadFailed /> : null}

        {loaded.status === 'ready' && !tab && onSignIn ? (
          <View style={styles.note} testID="communities-sign-in">
            <Body>Sign in to see the communities and join one.</Body>
            <Button label="Sign in" onPress={onSignIn} />
          </View>
        ) : null}

        {waiting && onRequest ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Your request: ${waiting.name}. We are looking at it.`}
            onPress={onRequest}
            style={styles.waiting}
            testID="community-waiting"
          >
            <CommunityMark name={waiting.name} size="list" />
            <View style={styles.words}>
              <Text weight="semibold">{waiting.name}</Text>
              <Text variant="small" color="caution">
                We are looking at it
              </Text>
            </View>
            <Icon icon={ChevronRight} size="inline" color="textMuted" />
          </PressableScale>
        ) : null}

        {managed.length > 0 ? (
          <View>
            <SectionTitle>Managed by you</SectionTitle>
            <View style={styles.list} testID="managed">
              {managed.map((row, i) => (
                <ManagedRow
                  key={row.community.id}
                  row={row}
                  need={needs?.[row.community.id]}
                  read={needs !== null}
                  now={now}
                  divider={i > 0}
                  onPress={() => onCommunity(row.community.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {joinedNone ? (
          <View>
            <View style={styles.note} testID="communities-none">
              <Body>
                {tab.discover.length
                  ? 'You have not joined a community yet. Join one below and its events will show here.'
                  : 'There are no communities yet. New ones show here.'}
              </Body>
            </View>
            {canSubmit ? (
              <PressableScale
                accessibilityRole="button"
                onPress={onSubmit}
                style={styles.submitLine}
                testID="submit-community-line"
              >
                <Text variant="small" weight="semibold">
                  Run a community? Submit it
                </Text>
              </PressableScale>
            ) : null}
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

      {loaded.status === 'loading' ? <CommunitiesOutline /> : null}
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
    </ScreenScroll>
  );
}

function ManagedRow({
  row,
  need,
  read,
  now,
  divider,
  onPress,
}: {
  row: CommunityRow;
  need: ManagedNeed | undefined;
  /** Whether what waits is read: until then "No event planned" would be a guess. */
  read: boolean;
  now: Date;
  divider: boolean;
  onPress: () => void;
}) {
  const line = read || row.next ? managedLine(need, row.next, now) : '';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[row.community.name, line].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[styles.weekRow, divider ? styles.divider : null]}
      testID={`managed-${row.community.id}`}
    >
      <CommunityMark id={row.community.id} name={row.community.name} size="list" />
      <View style={styles.words}>
        <Text weight="semibold">{row.community.name}</Text>
        <Text variant="small" color={needsYou(need) ? 'caution' : 'textMuted'} tabular>
          {line}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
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
  const when = `${shortWhen(new Date(event.startsAt), now, event.dayOnly)} · ${event.cafe.shortName}${event.audience === 'women' ? ' · women only' : ''}`;
  const status = weekStatus(event);
  // With large text the name wraps in full and the count goes under it.
  const below = useLargeText();
  const count =
    status.text === null ? (
      <NotYet width={56} height={16} />
    ) : (
      <Text variant="small" weight="semibold" tabular color={status.caution ? 'caution' : 'text'}>
        {status.text}
      </Text>
    );
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[event.community.name, event.title, when, status.text]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={[styles.weekRow, divider ? styles.divider : null]}
      testID={`week-${event.id}`}
    >
      <CommunityMark id={event.community.id} name={event.community.name} size="list" />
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
  const next = row.next
    ? nextLine(new Date(row.next.startsAt), now, row.next.dayOnly)
    : 'No event planned yet';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${row.community.name}, ${next}`}
      onPress={onPress}
      style={[styles.mineCard, large ? styles.mineCardLarge : null]}
      testID={`mine-${row.community.id}`}
    >
      <CommunityMark id={row.community.id} name={row.community.name} size="list" />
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
      <CommunityMark id={row.community.id} name={row.community.name} size="card" />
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

export const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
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
  // Side by side with no gap, so the title keeps its room at 360.
  icons: {
    marginRight: -space[3],
    flexDirection: 'row',
  },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waiting: {
    padding: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.caution,
    backgroundColor: colors.surface,
  },
  submitLine: {
    minHeight: tapTarget.regular,
    alignSelf: 'flex-start',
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
  // Nothing but the words that it did not load (18.6, 18.9).
  fills: {
    flexGrow: 1,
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
