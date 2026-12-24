// Your events (13.6): every event the community runs, soonest first, with its state. Amber is
// waiting on the café, red is declined. Events that are not happening go to the end.
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { OrganiserEvent, OrganiserView, PaymentsWaiting } from '../../data';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { waitingText } from '../payments/copy';
import { Body, Button, Heading, Icon, PressableScale, Text } from '../ui';
import { eventMeta, eventStatus } from './copy';
import { OrganiserScreen } from './parts';

const ENDED = ['declined', 'lapsed', 'cancelled'];

/** Soonest first; declined, lapsed and cancelled after the rest. */
export function eventsInOrder(events: OrganiserEvent[]): OrganiserEvent[] {
  const live = events.filter((e) => !ENDED.includes(e.state));
  const ended = events.filter((e) => ENDED.includes(e.state));
  return [...live, ...ended];
}

/** Where tapping an event goes (13.6). */
export type EventTap = 'manage' | 'requests' | 'again' | 'page' | 'payments';

export function tapFor(event: OrganiserEvent, payments = false): EventTap {
  // Over or cancelled, the money that is still open comes first (D127).
  if (payments && (event.state === 'cancelled' || event.state === 'done')) return 'payments';
  if (event.state === 'declined' || event.state === 'lapsed') return 'again';
  if (event.state === 'cancelled' || event.state === 'done') return 'page';
  if (event.state === 'confirmed' && event.pending > 0) return 'requests';
  return 'manage';
}

export function OrganiserEventsView({
  view,
  now,
  waiting = [],
  onBack,
  onEvent,
  onPropose,
}: {
  view: OrganiserView;
  now: number;
  /** Payments to look at and refunds to make, by event. */
  waiting?: PaymentsWaiting[];
  onBack: () => void;
  onEvent: (event: OrganiserEvent, tap: EventTap) => void;
  onPropose: () => void;
}) {
  const events = eventsInOrder(view.events);
  return (
    <OrganiserScreen
      testID="organiser-events"
      top={{ onBack, title: view.community.name }}
      bottom={<Button label="Propose an event" onPress={onPropose} testID="events-propose" />}
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">Your events</Heading>
        <Text variant="small" color="textMuted">
          {`${view.community.name} · you are an organiser`}
        </Text>
      </View>
      {events.length === 0 ? (
        <Body color="textMuted">
          No events yet. Propose one, and it shows here while the café decides.
        </Body>
      ) : (
        <View style={styles.list}>
          {events.map((event, i) => {
            const status = eventStatus(event);
            const meta = eventMeta(event, now);
            const open = waiting.find((w) => w.eventId === event.id);
            const money = open ? waitingText(open.waiting, open.refundsOwed) : null;
            return (
              <PressableScale
                key={event.id}
                accessibilityRole="button"
                accessibilityLabel={[event.title, meta, status.text, money]
                  .filter(Boolean)
                  .join(', ')}
                onPress={() => onEvent(event, tapFor(event, money !== null))}
                style={[styles.row, i > 0 ? styles.divider : null]}
                testID={`organiser-event-${event.id}`}
              >
                <View style={styles.flex}>
                  <Text weight="semibold">{event.title}</Text>
                  <Text variant="small" color="textMuted">
                    {meta}
                  </Text>
                  <Text variant="small" weight="semibold" color={status.tone}>
                    {status.text}
                  </Text>
                  {money ? (
                    <Text variant="small" weight="semibold" color="caution">
                      {money}
                    </Text>
                  ) : null}
                </View>
                <Icon icon={ChevronRight} size="inline" color="textMuted" />
              </PressableScale>
            );
          })}
        </View>
      )}
    </OrganiserScreen>
  );
}

export const styles = StyleSheet.create({
  head: {
    gap: space[1],
  },
  list: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: tapTarget.regular,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
});
