// A community's page: not joined (12.3), joined (12.4), from an invite (12.5), following (12.8),
// and the organiser's view (13.1), which is the same page with an Organiser chip and its tools.
// Past events show how many came, never who.
import { Bell, Check, ChevronRight, MessageCircle, Plus } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CommunityPage, EventCard } from '../../data';
import { isRanked, walkText } from '../../lib/cafe';
import { dayMonth } from '../../lib/dates';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { CafeIcon } from '../ui/CafeIcon';
import { useLargeText } from '../ui/textScale';
import {
  Body,
  Button,
  CommunityMark,
  Heading,
  Icon,
  NotYet,
  PartsText,
  PressableScale,
  Text,
} from '../ui';
import { whenLine } from './format';
import { LinkLine, PhotoStrip, ScreenTop, SectionTitle } from './parts';

export type CommunityPageActions = {
  onBack: () => void;
  onShare: () => void;
  onJoin: () => void;
  onFollow: () => void;
  /** Joined, Following or Change: 12.9. */
  onSettings: () => void;
  onWhatsApp: (link: string) => void;
  onEvent: (id: string) => void;
  onCafe: (id: string) => void;
  onReport: () => void;
  /** The organiser's tools (13.1): post an event, edit, announce, manage. */
  onOrganiser: (tool: 'post' | 'edit' | 'announce' | 'events') => void;
};

/** An organiser's way back (13.1), always to the tab. */
export const ALL_COMMUNITIES = 'View all communities';

/** "Zara Iqbal and Omar Siddiqui"; "A, B and C". */
/** What the server calls someone who no longer organises the community. */
const FORMER = 'An organiser';
const authorOf = ({ author, role }: { author: string; role: string }) =>
  author === FORMER ? author : `${author}, ${role === 'organiser' ? 'organiser' : 'co-host'}`;

const andList = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export function CommunityPageView({
  page,
  busy = false,
  pushes = true,
  eventTools = true,
  error = null,
  ...act
}: {
  page: CommunityPage;
  busy?: boolean;
  /** False leaves out the event alerts line and any words about hearing of an event. */
  pushes?: boolean;
  /** Whether an organiser has their tools here. */
  eventTools?: boolean;
  /** Why the last Join was refused. */
  error?: string | null;
} & CommunityPageActions) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  // With large text, side-by-side parts go under each other so no word is squeezed.
  const large = useLargeText();
  const pair = large ? styles.stack : styles.pair;
  const { community, me } = page;
  const members = `${page.members} ${page.members === 1 ? 'member' : 'members'}`;
  const hosted = page.organisers.length
    ? `Hosted by ${andList(page.organisers.map((o) => o.name))} · ${members}`
    : members;

  return (
    <ScreenScroll
      testID="community-page"
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
    >
      <BlockTop />
      <ScreenTop
        onBack={act.onBack}
        backLabel={me.organiser ? ALL_COMMUNITIES : undefined}
        onShare={act.onShare}
      />
      <View style={[styles.body, { paddingHorizontal: gutter }]}>
        <View style={styles.intro}>
          {page.welcome ? (
            <View style={styles.welcome} accessibilityRole="alert" testID="community-welcome">
              <Icon icon={Check} size="inline" />
              <Text variant="small" style={styles.flex}>
                <Text variant="small" weight="semibold">{`You joined ${community.name}. `}</Text>
                Its next event is below, ready for you to say you are going.
              </Text>
            </View>
          ) : null}

          <View style={[styles.head, page.welcome ? null : styles.headGap]}>
            <CommunityMark id={community.id} name={community.name} size="page" />
            <View style={styles.names}>
              <Heading accessibilityRole="header">{community.name}</Heading>
              <View style={styles.kindRow}>
                <PartsText variant="small" color="textMuted">
                  {`${community.kind} · ${community.area}`}
                </PartsText>
                {me.organiser ? (
                  <View style={styles.organiserChip} testID="organiser-chip">
                    <Text variant="label" weight="semibold">
                      Organiser
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          <Body>{community.about}</Body>

          <Actions page={page} busy={busy} pushes={pushes} {...act} />
          {error ? <ErrorLine text={error} testID="community-error" /> : null}

          {eventTools && me.organiser ? (
            <View style={styles.tools} testID="organiser-tools">
              {/* Outlined with a plus, as on 13.1. */}
              <Button
                variant="secondary"
                icon={Plus}
                label="Post an event"
                onPress={() => act.onOrganiser('post')}
              />
              <View style={pair}>
                <Button
                  variant="secondary"
                  label="Edit page"
                  style={styles.flex}
                  onPress={() => act.onOrganiser('edit')}
                />
                <Button
                  variant="secondary"
                  label="Announce"
                  style={styles.flex}
                  onPress={() => act.onOrganiser('announce')}
                />
              </View>
              <Button
                variant="secondary"
                label="Manage your events"
                onPress={() => act.onOrganiser('events')}
              />
            </View>
          ) : null}

          <PartsText variant="small" color="textMuted">
            {hosted}
          </PartsText>
        </View>

        <View>
          <SectionTitle>Next event</SectionTitle>
          {page.nextEvent ? (
            <NextEventCard
              event={page.nextEvent}
              member={me.kind === 'member' && !me.organiser}
              onPress={() => act.onEvent(page.nextEvent!.id)}
            />
          ) : (
            <View style={styles.card} testID="no-event">
              <Body small color="textMuted">
                {!pushes
                  ? 'No event planned yet.'
                  : me.kind === 'member'
                    ? 'No event planned yet. You will hear first.'
                    : 'No event planned yet. Join to hear first.'}
              </Body>
            </View>
          )}
        </View>

        {page.meetsAt.length ? (
          <View>
            <SectionTitle>Meets at</SectionTitle>
            <View style={styles.list}>
              {page.meetsAt.map(({ cafe, walkMinutes }, i) => {
                const where = [cafe.area, walkText(walkMinutes)].filter(Boolean).join(' · ');
                // No stars before the café is ranked (Ranking: "New" under 5 reviews).
                const rating = isRanked(cafe) ? cafe.rating : null;
                return (
                  <PressableScale
                    key={cafe.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${cafe.name}, ${where}${rating ? `, rated ${rating.toFixed(1)}` : ''}`}
                    onPress={() => act.onCafe(cafe.id)}
                    style={[styles.row, i > 0 ? styles.divider : null]}
                    testID={`meets-${cafe.id}`}
                  >
                    <CafeIcon
                      cafe={cafe}
                      tone={cafe.punches !== null ? 'pink' : 'white'}
                      width={44}
                    />
                    <View style={styles.flex}>
                      <Text weight="semibold">{cafe.name}</Text>
                      <PartsText beside={80} variant="small" color="textMuted" tabular>
                        {where}
                      </PartsText>
                    </View>
                    {rating ? (
                      <Text weight="semibold" color="white" tabular>
                        {rating.toFixed(1)}
                      </Text>
                    ) : null}
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ) : null}

        {page.past.length ? (
          <View>
            <SectionTitle>Past events</SectionTitle>
            <View style={styles.list} testID="past-events">
              {page.past.slice(0, 3).map((p, i) => (
                <View
                  key={p.id}
                  accessible
                  accessibilityLabel={`${dayMonth(new Date(p.startsAt))}, ${p.cafe.name}, ${p.attended} attended`}
                  style={[large ? styles.pastStack : styles.pastRow, i > 0 ? styles.divider : null]}
                >
                  <Text
                    variant="small"
                    color="textMuted"
                    tabular
                    style={large ? null : styles.date}
                  >
                    {dayMonth(new Date(p.startsAt))}
                  </Text>
                  <Text variant="small" style={large ? null : styles.flex}>
                    {p.cafe.name}
                  </Text>
                  <Text variant="small" tabular>{`${p.attended} attended`}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {community.photos.length ? (
        <View
          style={[page.past.length ? styles.photos : styles.below, { paddingLeft: gutter }]}
          testID="community-photos"
        >
          <PhotoStrip photos={community.photos} />
        </View>
      ) : null}

      <View style={[styles.below, styles.end, { paddingHorizontal: gutter }]}>
        {page.announcements.length ? (
          <View>
            <SectionTitle>Announcements</SectionTitle>
            <View style={styles.announcements}>
              {page.announcements.map((a) => (
                <View key={a.id} style={styles.card} testID="announcement">
                  <PartsText beside={32} variant="label" color="textMuted">
                    {`${authorOf(a)} · ${dayMonth(new Date(a.at))}`}
                  </PartsText>
                  {a.needsVerification ? (
                    <Text color="textMuted">
                      It says where or when an event is. Verify to read it.
                    </Text>
                  ) : (
                    <Body>{a.text}</Body>
                  )}
                </View>
              ))}
            </View>
          </View>
        ) : null}
        <LinkLine label="Report this community" onPress={act.onReport} testID="report-community" />
      </View>
    </ScreenScroll>
  );
}

/** Join and Follow, Joined, Following, the WhatsApp group, and the alerts line. */
function Actions({
  page,
  busy,
  pushes,
  onJoin,
  onFollow,
  onSettings,
  onWhatsApp,
}: {
  page: CommunityPage;
  busy: boolean;
  pushes: boolean;
} & CommunityPageActions) {
  const { me, community } = page;
  const large = useLargeText();
  const pair = large ? styles.stack : styles.pair;
  const half = large ? undefined : styles.half;
  const whatsapp = community.whatsapp ? (
    <Button
      variant="secondary"
      icon={MessageCircle}
      label="WhatsApp group"
      size="compact"
      style={me.kind === 'member' && !large ? styles.besideJoined : undefined}
      onPress={() => onWhatsApp(community.whatsapp!)}
      testID="whatsapp"
    />
  ) : null;

  if (me.kind === 'member') {
    return (
      <View style={styles.actions}>
        <View style={pair}>
          <Button
            variant="secondary"
            icon={Check}
            label="Joined"
            size="compact"
            style={large ? undefined : styles.joined}
            onPress={onSettings}
            accessibilityHint="Opens your settings for this community"
            testID="joined"
          />
          {whatsapp}
        </View>
        {pushes ? <AlertsLine on={me.alerts.events} onChange={onSettings} /> : null}
      </View>
    );
  }

  return (
    <View style={styles.actions}>
      <View style={pair}>
        <Button
          label="Join"
          size="compact"
          style={half}
          disabled={busy}
          onPress={onJoin}
          testID="join"
        />
        {me.kind === 'follower' ? (
          <Button
            variant="secondary"
            icon={Check}
            label="Following"
            size="compact"
            style={half}
            onPress={onSettings}
            accessibilityHint="Opens your settings for this community"
            testID="following"
          />
        ) : (
          <Button
            variant="secondary"
            label="Follow"
            size="compact"
            style={half}
            disabled={busy}
            onPress={onFollow}
            testID="follow"
          />
        )}
      </View>
      {whatsapp}
      <Text variant="small" color="textMuted">
        {pushes
          ? 'Join to count as a member. Follow to hear about events only.'
          : 'Join to count as a member. Follow to see its events in your notifications.'}
      </Text>
      {pushes && me.kind === 'follower' ? (
        <AlertsLine on={me.alerts.events} onChange={onSettings} />
      ) : null}
    </View>
  );
}

function AlertsLine({ on, onChange }: { on: boolean; onChange: () => void }) {
  return (
    <View style={styles.alerts}>
      <Icon icon={Bell} size="small" />
      <Text variant="small" style={styles.flex}>
        {on ? 'Event alerts on' : 'Event alerts off'}
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Change event alerts"
        onPress={onChange}
        style={styles.change}
        testID="alerts-change"
      >
        <Text variant="small" color="textMuted">
          Change
        </Text>
      </PressableScale>
    </View>
  );
}

/**
 * Going (12.4, 12.5) for a member who has not answered, when the event is open to all, still to
 * come, free, and is known to have places left; See the event in every other case, and always for
 * whoever runs it: hosts take no place. Both open the event page.
 */
export function offersGoing(event: EventCard, member: boolean): boolean {
  return (
    member &&
    event.mine.status === 'none' &&
    !event.approval &&
    !event.price &&
    event.phase === 'upcoming' &&
    event.placesLeft !== null &&
    event.placesLeft > 0
  );
}

export function NextEventCard({
  event,
  member,
  onPress,
}: {
  event: EventCard;
  member: boolean;
  onPress: () => void;
}) {
  const { going, capacity } = event;
  const large = useLargeText();
  return (
    <View style={styles.card} testID="next-event">
      <View style={styles.eventWords}>
        <Text weight="semibold">{event.title}</Text>
        <Text variant="small" tabular>
          {whenLine(event)}
        </Text>
        <Text variant="small">{event.cafe.name}</Text>
        {event.audience === 'women' ? (
          <Text variant="small" color="textMuted">
            Women only
          </Text>
        ) : null}
      </View>
      {event.verification ? null : (
        <>
          <View style={large ? styles.placesStack : styles.placesRow}>
            {going === null ? (
              <View style={large ? null : styles.flex}>
                <NotYet width={110} height={20} />
              </View>
            ) : (
              <Text variant="small" tabular style={large ? null : styles.flex}>
                {`${going} of ${capacity} going`}
              </Text>
            )}
          </View>
          {going === null ? (
            <View style={styles.bar} />
          ) : (
            <View
              style={styles.bar}
              accessibilityRole="progressbar"
              accessibilityLabel={`${going} of ${capacity} going`}
              accessibilityValue={{ min: 0, max: capacity, now: going }}
            >
              <View
                style={[
                  styles.barFill,
                  { width: `${capacity > 0 ? Math.min(1, going / capacity) * 100 : 0}%` },
                ]}
              />
            </View>
          )}
        </>
      )}
      {offersGoing(event, member) ? (
        <Button label="Going" onPress={onPress} testID="welcome-going" />
      ) : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`See the event, ${event.title}`}
          onPress={onPress}
          style={styles.seeEvent}
          testID="see-event"
        >
          <Text variant="small" weight="semibold" style={styles.flex}>
            See the event
          </Text>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </PressableScale>
      )}
    </View>
  );
}

export const styles = StyleSheet.create({
  content: {
    paddingBottom: space[8],
  },
  body: {
    gap: space[8],
  },
  // From the mark to who hosts it: one block, closer than the sections under it.
  intro: {
    gap: space[4],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  // Two equal halves, whatever their labels.
  half: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  placesStack: {
    alignItems: 'flex-start',
    gap: space[2],
  },
  welcome: {
    marginTop: space[6],
    marginBottom: space[2],
    padding: space[4],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  head: {
    gap: space[4],
  },
  names: {
    gap: space[1],
  },
  // Clear of the back arrow, as the boards have it; the welcome line takes the room on 12.5.
  headGap: {
    marginTop: space[6],
  },
  kindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  organiserChip: {
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.text,
  },
  actions: {
    gap: space[4],
  },
  tools: {
    gap: space[4],
  },
  pair: {
    flexDirection: 'row',
    gap: space[3],
  },
  stack: {
    gap: space[3],
  },
  // "WhatsApp group" has the room its words need beside Joined, on one line at 360 too; what is left
  // over is shared (12.4).
  joined: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
    minWidth: 0,
    paddingHorizontal: space[2],
  },
  besideJoined: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingHorizontal: space[2],
  },
  pastStack: {
    paddingVertical: space[3],
    gap: space[1],
  },
  alerts: {
    minHeight: tapTarget.regular,
    marginTop: -space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  change: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    paddingLeft: space[3],
  },
  card: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  eventWords: {
    gap: space[1],
  },
  placesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  bar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  barFill: {
    height: 4,
    backgroundColor: colors.text,
  },
  seeEvent: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
  },
  list: {
    paddingHorizontal: space[4],
    paddingVertical: space[1],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 72,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  pastRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  date: {
    minWidth: 52,
  },
  photos: {
    marginTop: space[3],
  },
  below: {
    marginTop: space[8],
  },
  end: {
    gap: space[3],
  },
  announcements: {
    gap: space[3],
  },
});
