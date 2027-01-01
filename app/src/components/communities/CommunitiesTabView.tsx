// The Communities tab (docs/LAUNCH-FLOWS.md, flow 14; boards 12.1, 12.2, 12.15, 12.16, 12.19, 12.22, 12.23):
// where people meet tonight, drawn on the street like a café on the Explore map, and under it calm rows: what
// needs you, later this week, yours, and the others to discover. A part with nothing in it is left out.
import { Bell, Plus, Users } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COMMUNITY_TAGS,
  type CommunitiesTab,
  type CommunityRow,
  type EventCard,
  type Loaded,
  type ManagedNeed,
  type MostVisited,
} from '../../data';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { CommunitiesOutline } from '../outlines/communities';
import { ReadFailed, SavedLine } from '../states';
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
  PartsText,
  PressableScale,
  Text,
} from '../ui';
import { WalletTicket } from '../WalletTicket';
import { needsYou, weekStatus } from './format';
import { MostVisitedSection } from './MostVisited';
import { managedWords, nextWords, rowWhen, stillOn } from './tabWords';
import { TopEvent, type WhereLine } from './TopEvent';

const ALL = 'All';
const CHIPS = [ALL, ...COMMUNITY_TAGS] as const;

export type CommunitiesTabViewProps = {
  loaded: Loaded<CommunitiesTab | null>;
  now: Date;
  onEvent: (id: string) => void;
  onCommunity: (id: string) => void;
  /** The +: 12.17. */
  onSubmit?: () => void;
  /** The waiting row: 12.20. */
  onRequest?: () => void;
  /** What waits in each community they organise, by id; null until it is read. */
  needs?: Record<string, ManagedNeed> | null;
  /** Whose events the most guests came to this month (12.24); null until it is read. */
  visited?: MostVisited | null;
  onMostVisited?: () => void;
  /** "Verify to see where", for somebody who may not know the café (12.22). */
  onVerify: () => void;
  /** Not verified, and the team is looking at the video. */
  checking?: boolean;
  /** Whether the person has a punch card at this café: it is pink then, as on the map. */
  holdsCard?: (cafeId: string) => boolean;
  /** The bell. Left out: no bell. */
  onNotifications?: () => void;
  /** Nobody is signed in: the way to sign in. */
  onSignIn?: () => void;
};

/** The bar's title grows this far and no more, so the three icons beside it keep their room at 360. */
const BAR_TITLE_MAX = 1.35;
/** With large text it has the room of the icon before it (12.28). */
const BAR_TITLE_ALONE_MAX = 1.75;

export function CommunitiesTabView({
  loaded,
  now,
  onEvent,
  onCommunity,
  onSubmit,
  onRequest,
  needs = null,
  visited = null,
  onMostVisited,
  onVerify,
  checking = false,
  holdsCard,
  onNotifications,
  onSignIn,
}: CommunitiesTabViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const pad = { paddingHorizontal: gutter };
  const large = useLargeText();
  const [tag, setTag] = useState<(typeof CHIPS)[number]>(ALL);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const signedOut = tab?.signedIn === false || (loaded.status === 'ready' && !tab);
  // A copy from yesterday can still have yesterday's event on top.
  const top = tab?.top && stillOn(tab.top, now) ? tab.top : null;
  const week = (tab?.week ?? []).filter((event) => stillOn(event, now));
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
  const locked = [top, ...week].some((event) => event?.verification === 'needed');
  const nextOf = ({ next }: CommunityRow) => (next && stillOn(next, now) ? next : null);

  /** What stands under an event whose café the person may not know. */
  const where = (event: EventCard): WhereLine | null =>
    event.verification !== 'needed'
      ? null
      : signedOut
        ? { words: 'Sign in to see where', onPress: onSignIn }
        : checking
          ? { words: 'Our team is checking your video' }
          : { words: 'Verify to see where', onPress: onVerify };

  const mostVisited = onMostVisited ? (
    <MostVisitedSection visited={visited} onCommunity={onCommunity} onAll={onMostVisited} />
  ) : null;

  return (
    <ScreenScroll
      testID="communities"
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
    >
      <View style={[styles.topBar, pad]}>
        {large ? null : <Icon icon={Users} />}
        <Text
          variant="topBar"
          weight="regular"
          accessibilityRole="header"
          style={styles.flex}
          maxFontSizeMultiplier={large ? BAR_TITLE_ALONE_MAX : BAR_TITLE_MAX}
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
      <Text variant="small" color="textMuted" style={pad}>
        Lahore · groups that meet at cafés
      </Text>

      {loaded.status === 'loading' ? <CommunitiesOutline /> : null}
      <View
        style={[
          styles.body,
          pad,
          top ? styles.underTop : null,
          loaded.status === 'error' ? styles.fills : null,
        ]}
      >
        {loaded.status === 'error' ? (
          <ReadFailed />
        ) : (
          <SavedLine loaded={loaded} what="communities" />
        )}

        {top ? (
          // To the screen's edges, past the gutters.
          <View style={{ marginHorizontal: -gutter }}>
            <TopEvent
              event={top}
              now={now}
              where={where(top)}
              yourCard={holdsCard?.(top.cafe.id)}
              onPress={() => onEvent(top.id)}
            />
          </View>
        ) : null}

        {signedOut && onSignIn ? (
          <View style={styles.note} testID="communities-sign-in">
            <Body>Sign in to see the communities and join one.</Body>
            <Button label="Sign in" onPress={onSignIn} />
          </View>
        ) : null}

        {managed.length > 0 ? (
          <Section title="Managed by you" testID="managed">
            {managed.map((row, i) => {
              // Until what waits is read, "No event planned" would be a guess.
              const known = needs !== null || row.next !== null;
              const { text, waits } = managedWords(needs?.[row.community.id], nextOf(row), now);
              return (
                <TabRow
                  key={row.community.id}
                  mark={row.community}
                  line={known ? text : null}
                  waits={waits}
                  first={i === 0}
                  onPress={() => onCommunity(row.community.id)}
                  testID={`managed-${row.community.id}`}
                />
              );
            })}
          </Section>
        ) : null}

        {waiting && onRequest ? (
          <Section title="Your request" testID="your-request">
            <TabRow
              mark={{ name: waiting.name }}
              line="We're looking at it"
              waits
              first
              onPress={onRequest}
              testID="community-waiting"
            />
          </Section>
        ) : null}

        {week.length > 0 ? (
          <Section title="Later this week" testID="later-this-week">
            {week.map((event, i) => (
              <WeekRow
                key={event.id}
                event={event}
                now={now}
                first={i === 0}
                onPress={() => onEvent(event.id)}
              />
            ))}
          </Section>
        ) : null}

        {joinedNone && !signedOut ? (
          <View style={styles.none} testID="communities-none">
            <Text weight="semibold">
              {tab.discover.length
                ? "You haven't joined a community yet"
                : 'There are no communities yet'}
            </Text>
            <Text variant="small">
              {!tab.discover.length
                ? 'New ones show here.'
                : // The map has no events for somebody who is not verified.
                  `Join one and its events show here${locked ? '' : ' and on the map'}.`}
            </Text>
          </View>
        ) : null}

        {tab && tab.mine.length > 0 ? (
          <Section title="Your communities" testID="your-communities">
            {tab.mine.map((row, i) => (
              <TabRow
                key={row.community.id}
                mark={row.community}
                line={nextWords(nextOf(row), now)}
                first={i === 0}
                onPress={() => onCommunity(row.community.id)}
                testID={`mine-${row.community.id}`}
              />
            ))}
          </Section>
        ) : null}

        {joinedNone ? null : mostVisited}

        {tab && tab.discover.length > 0 ? (
          <Section
            title={joinedNone ? 'Communities to join' : 'Others to discover'}
            testID="discover"
          >
            {/* No kinds to choose from before there are two to discover. */}
            {tab.discover.length > 1 || tag !== ALL ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={[styles.chips, { marginHorizontal: -gutter }]}
                contentContainerStyle={[styles.chipRow, pad]}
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
            ) : null}
            {discover.map((row, i) => (
              <TabRow
                key={row.community.id}
                mark={row.community}
                line={[row.community.kind, row.meetsAt ? `meets at ${row.meetsAt.name}` : null]
                  .filter(Boolean)
                  .join(' · ')}
                first={i === 0}
                onPress={() => onCommunity(row.community.id)}
                testID={`discover-${row.community.id}`}
              />
            ))}
            {discover.length === 0 ? (
              <Body
                color="textMuted"
                accessibilityLiveRegion="polite"
                testID="communities-no-kind"
                style={styles.noKind}
              >
                No other communities of this kind yet.
              </Body>
            ) : null}
          </Section>
        ) : null}

        {/* With nothing joined, the ones to join come first. */}
        {joinedNone ? mostVisited : null}
      </View>
    </ScreenScroll>
  );
}

function Section({
  title,
  testID,
  children,
}: {
  title: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID}>
      <Heading level="section" accessibilityRole="header" style={styles.title}>
        {title}
      </Heading>
      {children}
    </View>
  );
}

/** One row: the community's mark and name, a line under it, and what stands at its right. */
function TabRow({
  mark,
  line,
  waits = false,
  end,
  first,
  label,
  onPress,
  testID,
}: {
  mark: { id?: string; name: string };
  /** Null while it is not known. */
  line: string | null;
  /** It waits on somebody: the line is in the caution colour. */
  waits?: boolean;
  /** With large text it goes under the words, so that these keep the row's width. */
  end?: ReactNode;
  first: boolean;
  /** What a screen reader says, where it is not the name and the line. */
  label?: string;
  onPress: () => void;
  testID: string;
}) {
  const large = useLargeText();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label ?? [mark.name, line].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[styles.row, large ? styles.rowLarge : null, first ? null : styles.divided]}
      testID={testID}
    >
      <CommunityMark id={mark.id} name={mark.name} size="list" />
      <View style={styles.words}>
        <Text weight="semibold">{mark.name}</Text>
        {line === null ? null : (
          <PartsText
            beside={large ? 62 : 130}
            variant="small"
            weight={waits ? 'semibold' : undefined}
            color={waits ? 'caution' : 'textMuted'}
            tabular
          >
            {line}
          </PartsText>
        )}
        {large ? end : null}
      </View>
      {large ? null : end}
    </PressableScale>
  );
}

function WeekRow({
  event,
  now,
  first,
  onPress,
}: {
  event: EventCard;
  now: Date;
  first: boolean;
  onPress: () => void;
}) {
  const when = rowWhen(event, now);
  // Not verified: the day and the area, and nothing beside them.
  const status = event.verification === 'needed' ? null : weekStatus(event);
  return (
    <TabRow
      mark={event.community}
      line={when}
      label={[event.community.name, event.title, when, status?.text].filter(Boolean).join(', ')}
      end={
        !status ? null : status.text === null ? (
          <NotYet width={56} height={16} />
        ) : (
          <Text
            variant="small"
            weight="semibold"
            tabular
            color={status.caution ? 'caution' : 'text'}
          >
            {status.text}
          </Text>
        )
      }
      first={first}
      onPress={onPress}
      testID={`week-${event.id}`}
    />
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
    gap: 10,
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
  body: {
    marginTop: 28,
    gap: 28,
  },
  underTop: {
    marginTop: space[4],
  },
  // Nothing but the words that it did not load (18.6, 18.9).
  fills: {
    flexGrow: 1,
  },
  note: {
    gap: 14,
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  none: {
    gap: 6,
  },
  title: {
    marginBottom: space[1],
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
  words: {
    flex: 1,
    minWidth: 0,
  },
  chips: {
    flexGrow: 0,
    marginVertical: space[1],
  },
  chipRow: {
    gap: space[2],
  },
  noKind: {
    paddingVertical: space[3],
  },
});
