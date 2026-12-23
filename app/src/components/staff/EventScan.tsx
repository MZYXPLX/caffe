// A scan while an event is on at the café (17.2 to 17.4): who is in so far, the customer and
// where they stand (going, walk-in, not on the list), the drinks, and what the main button adds.
// Someone going or a walk-in with room is checked in with the visit, in the same change, and can
// be checked in with no drink. Anyone else gets a normal visit: no perk and no event XP.
// With two events on at once the barista picks one; no board draws that choice.
import { Calendar, Check, TriangleAlert } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  eventAddLabel,
  eventChoiceLine,
  eventCustomerLine,
  eventHeader,
  eventNote,
  eventSummary,
} from '../../lib/staffEvents';
import type { ScanEvent, ScanOk } from '../../lib/staffVisits';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { InitialsCircle } from '../counter/InitialsCircle';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, CommunityMark, Heading, Icon, Stepper, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { StaffPage, type StaffScreen } from './StaffFrame';
import type { AddOutcome } from './ScanResult';

export type EventScanProps = StaffScreen & {
  scan: ScanOk;
  /** The events on now, at least one, the likeliest first: the screen opens on that one. */
  events: ScanEvent[];
  /** Drinks to start on, for a board of the preview page. */
  startDrinks?: number;
  /** Records the visit, with its check-in when there is one. 0 drinks only to check in. */
  onAdd: (drinks: number, event: ScanEvent) => Promise<AddOutcome | undefined>;
  onDone: () => void;
};

export function EventScan({
  scan,
  events,
  startDrinks = 1,
  onAdd,
  onDone,
  ...screen
}: EventScanProps) {
  const [event, setEvent] = useState(events[0]);
  const [drinks, setDrinks] = useState(startDrinks);
  const [max, setMax] = useState(scan.maxDrinks);
  const [working, setWorking] = useState<'add' | 'checkIn' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const header = eventHeader(event);
  const note = eventNote(event);
  const summary = eventSummary(
    event,
    scan.customerName,
    drinks,
    scan.xpDrinksLeft,
    scan.firstVisit,
  );

  // Once a check-in is sent it cannot be taken back here, so Back waits too.
  useCounterBack(working ? () => {} : null);

  async function send(what: 'add' | 'checkIn', count: number) {
    if (busy.current) return;
    busy.current = true;
    setWorking(what);
    setError(null);
    const outcome = await onAdd(count, event);
    busy.current = false;
    setWorking(null);
    if (!outcome) return;
    const { maxDrinks } = outcome;
    if (maxDrinks) {
      setMax(maxDrinks);
      setDrinks((value) => Math.min(value, maxDrinks));
    }
    setError(outcome.message);
  }

  return (
    <StaffPage
      {...screen}
      arrive="rise"
      top={space[4]}
      gap={14}
      testID="event-scan"
      close={{
        label: 'Cancel and scan again',
        disabled: working !== null,
        onPress: onDone,
        testID: 'scan-close',
      }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="scan-error" /> : null}
          <Button
            testID="event-add"
            size="staff"
            label={working === 'add' ? 'Adding' : eventAddLabel(event, drinks)}
            disabled={working !== null}
            onPress={() => send('add', drinks)}
          />
          {event.checksIn ? (
            <Button
              testID="event-check-in-only"
              variant="secondary"
              label={working === 'checkIn' ? 'Checking in' : 'Check in without a drink'}
              disabled={working !== null}
              onPress={() => send('checkIn', 0)}
            />
          ) : (
            <Button
              testID="scan-cancel"
              variant="secondary"
              label="Cancel"
              disabled={working !== null}
              onPress={onDone}
            />
          )}
        </>
      }
    >
      {events.length > 1 ? (
        <View style={styles.choices} accessibilityRole="radiogroup" testID="event-choices">
          <Text weight="semibold">Which event are they here for?</Text>
          {events.map((choice) => (
            <EventChoice
              key={choice.eventId}
              event={choice}
              chosen={choice.eventId === event.eventId}
              onPress={() => {
                if (busy.current) return;
                setEvent(choice);
                setError(null);
              }}
            />
          ))}
        </View>
      ) : (
        <View
          style={styles.event}
          accessible
          accessibilityLabel={`${header.title}. ${header.line}`}
          testID="event-header"
        >
          <EventMark name={event.community.name} />
          <View style={styles.flex}>
            <Text weight="semibold">{header.title}</Text>
            <Body small color="textMuted" tabular>
              {header.line}
            </Body>
          </View>
        </View>
      )}

      <Card bordered padding="compact" style={styles.who}>
        <InitialsCircle name={scan.customerName} size={56} />
        <View style={styles.flex}>
          <Heading level="cafeName">{scan.customerName}</Heading>
          <Body small color="textMuted" tabular testID="event-customer-line">
            {eventCustomerLine(event, scan.card)}
          </Body>
        </View>
      </Card>

      {note ? (
        <View
          style={styles.box}
          accessible
          accessibilityRole="alert"
          accessibilityLabel={`${note.lead} ${note.rest}`}
          testID="event-note"
        >
          <Icon icon={TriangleAlert} color="caution" />
          <Text style={styles.flex}>
            <Text weight="semibold">{note.lead}</Text> {note.rest}
          </Text>
        </View>
      ) : null}

      <View style={styles.drinks}>
        <Text weight="semibold">Drinks in this order</Text>
        <Stepper
          testID="drinks"
          size="large"
          value={drinks}
          max={max}
          onChange={(next) => {
            if (busy.current) return;
            setDrinks(next);
            setError(null);
          }}
        />
      </View>

      <View style={[styles.box, styles.summary]} accessible testID="event-summary">
        <Text tabular>{summary.lead}</Text>
        <Text weight="semibold" color="pink" tabular>
          {summary.punches}
        </Text>
        <Text weight="semibold" color="cyan" tabular>
          {summary.xp}
        </Text>
      </View>
    </StaffPage>
  );
}

/** The community's mark, or a calendar for an event the counter may not name. */
function EventMark({ name }: { name: string | null }) {
  return name ? <CommunityMark name={name} size="list" /> : <Icon icon={Calendar} />;
}

/** One of the events on now, in the header's own box: a white edge and a tick when chosen. */
function EventChoice({
  event,
  chosen,
  onPress,
}: {
  event: ScanEvent;
  chosen: boolean;
  onPress: () => void;
}) {
  const line = eventChoiceLine(event);
  const name = event.community.name ?? 'An event';
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={`event-choice-${event.eventId}`}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={`${name}. ${line}`}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.event,
        styles.choice,
        chosen ? null : styles.notChosen,
        pressed ? styles.pressed : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <EventMark name={event.community.name} />
      <View style={styles.flex}>
        <Text weight="semibold">{name}</Text>
        <Body small color="textMuted">
          {line}
        </Body>
      </View>
      {chosen ? <Icon icon={Check} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: {
    gap: space[2],
  },
  choice: {
    minHeight: tapTarget.staff,
  },
  notChosen: {
    borderColor: colors.line,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
  flex: {
    flex: 1,
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.text,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  summary: {
    flexDirection: 'column',
    gap: space[1],
  },
  drinks: {
    gap: 10,
  },
});
