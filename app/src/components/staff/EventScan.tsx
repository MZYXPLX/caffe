// A scan while an event is on at the café (17.2 to 17.4): who is in so far, the customer and
// where they stand (going, walk-in, not on the list), the drinks, and what the main button adds.
// Someone going or a walk-in with room is checked in with the visit, in the same change, and can
// be checked in with no drink. Anyone else gets a normal visit: no perk and no event XP.
import { TriangleAlert } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  eventAddLabel,
  eventCustomerLine,
  eventHeader,
  eventNote,
  eventSummary,
  type EventScanView,
} from '../../lib/staffEvents';
import type { ScanOk } from '../../lib/staffVisits';
import { borderWidth, colors, radii, space } from '../../theme';
import { InitialsCircle } from '../counter/InitialsCircle';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, CommunityMark, Heading, Icon, Stepper, Text } from '../ui';
import { StaffPage, type StaffScreen } from './StaffFrame';
import type { AddOutcome } from './ScanResult';

export type EventScanProps = StaffScreen & {
  scan: ScanOk;
  event: EventScanView;
  /** Drinks to start on, for a board of the preview page. */
  startDrinks?: number;
  /** Records the visit, with its check-in when there is one. 0 drinks only to check in. */
  onAdd: (drinks: number) => Promise<AddOutcome | undefined>;
  onDone: () => void;
};

export function EventScan({
  scan,
  event,
  startDrinks = 1,
  onAdd,
  onDone,
  ...screen
}: EventScanProps) {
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
    const outcome = await onAdd(count);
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
      <View
        style={styles.event}
        accessible
        accessibilityLabel={`${header.title}. ${header.line}`}
        testID="event-header"
      >
        <CommunityMark name={event.community.name} size="list" />
        <View style={styles.flex}>
          <Text weight="semibold">{header.title}</Text>
          <Body small color="textMuted" tabular>
            {header.line}
          </Body>
        </View>
      </View>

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

const styles = StyleSheet.create({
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
