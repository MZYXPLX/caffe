// Change an event (13.8). Places and description change at once. A new time or café is a new
// request to the café, and the old one stands until it says yes; a warning shows as soon as either
// is touched. Both are locked in the last 3 hours, when only cancelling is left.
import { Lock, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ChangeInput, MapCafe, OrganiserEvent } from '../../data';
import { space } from '../../theme';
import { Button, Heading, Text } from '../ui';
import { CafeChoice, Field, Input, LeaveSheet, Notice, OrganiserScreen, WhenFields } from './parts';
import { DESCRIPTION_MAX, WalkInsChoice } from './ProposeEventView';
import { useWhereWarning } from './WhereWarning';
import { fitTimes, midnight, timesOpen } from './when';

/** What was touched, in words: "the start time", "the date and the café". */
export function touchedText(
  before: { start: number; end: number; cafeId: string },
  after: { start: number; end: number; cafeId: string },
): string | null {
  const parts: string[] = [];
  const timeOfDay = (ms: number) => ms - midnight(ms);
  if (midnight(after.start) !== midnight(before.start)) parts.push('date');
  if (timeOfDay(after.start) !== timeOfDay(before.start)) parts.push('start time');
  if (after.end - after.start !== before.end - before.start) parts.push('end time');
  if (after.cafeId !== before.cafeId) parts.push('café');
  if (parts.length === 0) return null;
  const named = parts.map((p) => `the ${p}`);
  return named.length === 1 ? named[0]! : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
}

export function ChangeEventView({
  community,
  event,
  cafes,
  now,
  initial,
  sending,
  error,
  pushes = true,
  onClose,
  onSave,
}: {
  community: { id: string; name: string };
  event: OrganiserEvent;
  /** The current host first, then the cafés it could move to. */
  cafes: MapCafe[];
  now: number;
  /** A start and end already picked (the board's state). */
  initial?: { start: number; end: number } | null;
  sending: boolean;
  error: string | null;
  /** Whether the people going are told of a new time by a push. */
  pushes?: boolean;
  onClose: () => void;
  onSave: (edit: ChangeInput, sendsTo: string | null) => void;
}) {
  const before = {
    start: Date.parse(event.startsAt),
    end: Date.parse(event.endsAt),
    cafeId: event.cafe.id,
  };
  const [times, setTimes] = useState(
    initial && !event.locked ? initial : { start: before.start, end: before.end },
  );
  const [cafeId, setCafeId] = useState(event.cafe.id);
  const [allCafes, setAllCafes] = useState(false);
  const [places, setPlaces] = useState(String(event.capacity));
  const [description, setDescription] = useState(event.description ?? '');
  const [walkIns, setWalkIns] = useState(event.walkIns);
  const [leaving, setLeaving] = useState(false);
  const where = useWhereWarning(community.id, community.name);

  const cafe = cafes.find((c) => c.id === cafeId) ?? cafes[0]!;
  const after = { ...times, cafeId };
  const touched = event.locked ? null : touchedText(before, after);
  const moves = touched !== null;
  const capacity = Number.parseInt(places, 10);
  const placesChanged = Number.isFinite(capacity) && capacity !== event.capacity;
  const descriptionChanged = description.trim() !== (event.description ?? '').trim();
  const walkInsChanged = walkIns !== event.walkIns;
  const changed =
    moves || placesChanged || descriptionChanged || walkInsChanged || places.trim() === '';
  const open = !moves || (timesOpen(cafe, times.start, times.end) && times.start > now);
  const ready = changed && open && Number.isFinite(capacity) && !sending;
  const shown = event.locked ? cafes.slice(0, 1) : allCafes ? cafes : cafes.slice(0, 2);
  if (!shown.some((c) => c.id === cafe.id)) shown.push(cafe);

  const close = () => (changed ? setLeaving(true) : onClose());
  const save = () => {
    const edit: ChangeInput = {};
    if (placesChanged) edit.capacity = capacity;
    if (descriptionChanged) edit.description = description.trim();
    if (walkInsChanged) edit.walkIns = walkIns;
    if (moves) {
      edit.cafeId = cafeId;
      edit.startsAt = times.start;
      edit.endsAt = times.end;
    }
    const send = () => onSave(edit, moves ? cafe.name : null);
    if (!descriptionChanged) return send();
    void where.check({ description: edit.description }, { cafeId, eventId: event.id }, send);
  };
  const going = event.going;

  return (
    <OrganiserScreen
      testID="change-event"
      top={{ onBack: close, close: true, title: 'Change details' }}
    >
      <Heading accessibilityRole="header">{event.title}</Heading>

      {event.locked ? (
        <Notice icon={Lock} testID="change-locked">
          <Text variant="small" weight="semibold">
            Less than 3 hours to go.
          </Text>
          {' Time and café are locked. You can still change places and description, or cancel.'}
        </Notice>
      ) : touched ? (
        <Notice icon={TriangleAlert} tone="caution" testID="change-warning">
          <Text variant="small" weight="semibold">{`You changed ${touched}.`}</Text>
          {` ${cafe.name} gets a new request and has 48 hours to accept. The old ${
            cafeId !== before.cafeId ? 'time and café stand' : 'time stands'
          } until it does.`}
        </Notice>
      ) : null}

      <WhenFields
        cafe={cafe}
        start={times.start}
        end={times.end}
        now={now}
        locked={event.locked}
        onDay={(day) => setTimes(fitTimes(day, times.start, times.end, cafe, now))}
        onStart={(start) =>
          setTimes(fitTimes(midnight(start), start, start + (times.end - times.start), cafe, now))
        }
        onEnd={(end) => setTimes({ start: times.start, end })}
      />

      <View style={styles.group}>
        <Text variant="small" weight="semibold">
          Host café
        </Text>
        <CafeChoice
          cafes={shown}
          value={cafeId}
          onChange={(id) => {
            if (event.locked) return;
            const next = cafes.find((c) => c.id === id);
            if (!next) return;
            setCafeId(id);
            setTimes(fitTimes(midnight(times.start), times.start, times.end, next, now));
          }}
          note={(c) => (c.id === event.cafe.id ? 'current host' : null)}
        />
        {!event.locked && cafes.length > 2 ? (
          <Button
            label={allCafes ? 'Show fewer cafés' : `Show all ${cafes.length} partner cafés`}
            variant="quiet"
            size="compact"
            onPress={() => setAllCafes(!allCafes)}
            testID="change-all-cafes"
          />
        ) : null}
      </View>

      <Field
        label="Places"
        help={
          going > 0
            ? `4 to 60. Never fewer than the ${going} ${going === 1 ? 'person' : 'people'} already going.`
            : '4 to 60.'
        }
      >
        <Input
          value={places}
          onChange={(t) => setPlaces(t.replace(/[^0-9]/g, ''))}
          label="Places"
          keyboard="number-pad"
          max={2}
          tabular
          testID="change-places"
        />
      </Field>

      <WalkInsChoice value={walkIns} onChange={setWalkIns} testID="change-walk-ins" />

      <Field label="Description">
        <Input
          value={description}
          onChange={setDescription}
          label="Description"
          max={DESCRIPTION_MAX}
          lines={3}
          testID="change-description"
        />
      </Field>

      <View style={styles.group}>
        <Text variant="label" color="textMuted">
          {pushes
            ? 'Places, walk-ins and description change at once. Everyone going gets a push when the time or café changes.'
            : 'Places, walk-ins and description change at once.'}
        </Text>
        {error ? (
          <Text variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button
          label={moves ? `Send to ${cafe.name}` : 'Save'}
          disabled={!ready}
          onPress={save}
          testID="change-save"
        />
      </View>

      {where.sheet}
      <LeaveSheet
        visible={leaving}
        onKeep={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          onClose();
        }}
      />
    </OrganiserScreen>
  );
}

export const styles = StyleSheet.create({
  group: {
    gap: space[3],
  },
});
