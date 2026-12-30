// Your events (13.6): every event the community runs, soonest first, with where it stands. "Posted" is
// live without the café having been asked, "Accepted" is its yes, amber waits on the café and red is a no.
// What is over or cancelled goes under the rest.
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { OrganiserEvent, OrganiserView, PaymentsWaiting } from '../../data';
import { borderWidth, colors, space, tapTarget } from '../../theme';
import { waitingText } from '../payments/copy';
import { Body, Button, CafeIcon, Heading, Icon, PressableScale, Text } from '../ui';
import { eventMeta, eventStatus, stateAt } from './copy';
import { OrganiserScreen } from './parts';

const isOver = (event: OrganiserEvent, now: number) =>
  event.state === 'done' || event.state === 'cancelled' || Date.parse(event.endsAt) <= now;

/** What is still to come, soonest first; then what is over or cancelled, the latest first. */
export function eventsInOrder(
  events: readonly OrganiserEvent[],
  now: number,
): { coming: OrganiserEvent[]; over: OrganiserEvent[] } {
  const start = (e: OrganiserEvent) => Date.parse(e.startsAt);
  return {
    coming: events.filter((e) => !isOver(e, now)).sort((a, b) => start(a) - start(b)),
    over: events.filter((e) => isOver(e, now)).sort((a, b) => start(b) - start(a)),
  };
}

/** Where tapping an event goes (13.6). */
export type EventTap = 'manage' | 'requests' | 'again' | 'page' | 'payments';

export function tapFor(event: OrganiserEvent, payments = false): EventTap {
  const ended = event.state === 'cancelled' || event.state === 'done';
  // Over or cancelled, the money that is still open comes first (D127).
  if (ended) return payments ? 'payments' : 'page';
  return 'manage';
}

/** The café said no or did not answer, and the hosts have not asked another one for it yet. */
export function needsCafe(
  event: OrganiserEvent,
  events: readonly OrganiserEvent[],
  now: number,
): boolean {
  if (!['declined', 'lapsed'].includes(stateAt(event, now))) return false;
  return !events.some(
    (e) =>
      e.id !== event.id &&
      e.title === event.title &&
      ['requested', 'confirmed'].includes(stateAt(e, now)) &&
      Date.parse(e.endsAt) > now,
  );
}

export function OrganiserEventsView({
  view,
  now,
  waiting = [],
  onBack,
  onEvent,
  onPost,
}: {
  view: OrganiserView;
  now: number;
  /** Payments to look at and refunds to make, by event. */
  waiting?: PaymentsWaiting[];
  onBack: () => void;
  onEvent: (event: OrganiserEvent, tap: EventTap) => void;
  onPost: () => void;
}) {
  const { coming, over } = eventsInOrder(view.events, now);
  const rows = (events: OrganiserEvent[]) =>
    events.map((event, i) => {
      const open = waiting.find((w) => w.eventId === event.id);
      return (
        <EventRow
          key={event.id}
          event={event}
          now={now}
          first={i === 0}
          money={open ? waitingText(open.waiting, open.refundsOwed) : null}
          again={!isOver(event, now) && needsCafe(event, view.events, now)}
          onTap={(tap) => onEvent(event, tap)}
        />
      );
    });
  return (
    <OrganiserScreen
      testID="organiser-events"
      top={{ onBack, title: view.community.name }}
      bottom={<Button label="Post an event" onPress={onPost} testID="events-post" />}
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Your events</Heading>
        <Text variant="small" color="textMuted">
          {view.community.name}
        </Text>
      </View>
      {coming.length === 0 ? (
        <Body color="textMuted">
          {over.length === 0
            ? 'No events yet. Post one, and it shows here.'
            : 'No event is planned. Post the next one, and it shows here.'}
        </Body>
      ) : (
        <View>{rows(coming)}</View>
      )}
      {over.length > 0 ? (
        <View>
          <Heading level="section">Over and cancelled</Heading>
          {rows(over)}
        </View>
      ) : null}
    </OrganiserScreen>
  );
}

function EventRow({
  event,
  now,
  first,
  money,
  again,
  onTap,
}: {
  event: OrganiserEvent;
  now: number;
  first: boolean;
  money: string | null;
  /** It needs another café. */
  again: boolean;
  onTap: (tap: EventTap) => void;
}) {
  const status = eventStatus(event, now);
  const meta = eventMeta(event, now);
  const state = stateAt(event, now);
  const faint = state === 'cancelled' || state === 'done';
  return (
    <View style={[styles.row, first ? null : styles.divider]}>
      {/* Not verified, a host knows the area only: no café to draw. */}
      {event.verification ? null : (
        <View style={faint ? styles.faint : null}>
          <CafeIcon cafe={event.cafe} tone="white" width={60} />
        </View>
      )}
      <View style={styles.words}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={[event.title, meta, status.text, status.change, money]
            .filter(Boolean)
            .join(', ')}
          onPress={() => onTap(tapFor(event, money !== null))}
          style={status.people ? styles.eventShort : styles.event}
          testID={`organiser-event-${event.id}`}
        >
          <Text weight="semibold">{event.title}</Text>
          <Text variant="small" color="textMuted" tabular>
            {meta}
          </Text>
          {/* With people waiting it stands in the line that leads to them. */}
          {status.people ? null : (
            <Text variant="small" weight="semibold" color={status.tone} tabular>
              {status.text}
            </Text>
          )}
          {status.change ? (
            <Text variant="small" weight="semibold" color="caution" tabular>
              {status.change}
            </Text>
          ) : null}
          {money ? (
            <Text variant="small" weight="semibold" color="caution" tabular>
              {money}
            </Text>
          ) : null}
        </PressableScale>
        {status.people ? (
          <RowLink
            before={`${status.text} · `}
            words={status.people}
            spoken={`${status.people}, ${event.title}`}
            onPress={() => onTap('requests')}
            testID={`organiser-people-${event.id}`}
          />
        ) : null}
        {again ? (
          <RowLink
            words="Pick another café"
            spoken={`Pick another café for ${event.title}`}
            onPress={() => onTap('again')}
            testID={`organiser-again-${event.id}`}
          />
        ) : null}
      </View>
    </View>
  );
}

/** What can be done about an event, under it. */
function RowLink({
  before,
  words,
  spoken,
  onPress,
  testID,
}: {
  /** Where the event stands, in the same line: then the words are somebody waiting for the host. */
  before?: string;
  words: string;
  spoken: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        before ? styles.linkUp : null,
        pressed ? styles.pressed : null,
      ]}
      testID={testID}
    >
      <Text variant="small" weight="semibold" tabular style={styles.linkWords}>
        {before}
        <Text variant="small" weight="semibold" color={before ? 'caution' : 'text'} tabular>
          {words}
        </Text>
      </Text>
      <Icon icon={ChevronRight} size="small" color={before ? 'caution' : 'text'} />
    </Pressable>
  );
}

/** Over and under one small line: together a tap target. */
const LINK_ROOM = 14;

export const styles = StyleSheet.create({
  head: {
    gap: 6,
  },
  row: {
    paddingVertical: space[3],
    flexDirection: 'row',
    gap: 14,
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
  event: {
    minHeight: 64,
    // The scale is about its middle: as wide as the row.
    alignSelf: 'stretch',
  },
  /** Its two lines and the room that makes them a tap target, which `linkUp` takes back. */
  eventShort: {
    minHeight: tapTarget.regular,
    paddingBottom: space[1],
    alignSelf: 'stretch',
  },
  /** Closer to the words over it than its tap area. The room is around the words, so larger ones keep it. */
  link: {
    alignSelf: 'flex-start',
    paddingVertical: LINK_ROOM,
    marginTop: -space[1],
    marginBottom: -10,
    paddingRight: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  /** In the line right under the café: its tap area reaches over that one. */
  linkUp: {
    marginTop: -LINK_ROOM - space[1],
  },
  linkWords: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.88,
  },
  faint: {
    opacity: 0.5,
  },
});
