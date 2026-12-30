// Change an event (13.8). Places, walk-ins and description change at once. So do the time and the café at a
// café without a punch card; one with a card is asked, and the old ones stand until it says yes. What will
// happen shows as soon as either is touched. Both are locked in the last 3 hours, when the event can still
// be cancelled.
import { Info, Lock, TriangleAlert } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ChangeInput, MapCafe, OrganiserEvent } from '../../data';
import { hasCard } from '../../lib/cafe';
import { space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Button, Heading, Text } from '../ui';
import { CafePicker, cafeOrder } from './CafePicker';
import {
  CafeField,
  Field,
  hoursOf,
  Input,
  LeaveSheet,
  Notice,
  OpenRow,
  OrganiserScreen,
  useStepBack,
  WhenFields,
} from './parts';
import {
  DESCRIPTION_MAX,
  movedText,
  PLACES,
  walkInWords,
  WalkInsSheet,
  whenProblem,
} from './PostEventView';
import { useWhereWarning } from './WhereWarning';
import { fitTimes, midnight } from './when';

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

/** What a new time or café means, by whether the café it goes to is asked (13.8). */
export function changeText(
  touched: string,
  to: { name: string; asked: boolean },
  now: { accepted: boolean; cafeChanged: boolean; going: number; pushes: boolean },
): { bold: string; rest: string } {
  const bold = `You changed ${touched}.`;
  if (!to.asked && !now.accepted) {
    // It waited for a café; at this one there is nobody to wait for.
    return { bold, rest: ' It is on as soon as you save, and people can join.' };
  }
  if (!to.asked) {
    const told = now.going > 0 && now.pushes ? ', and everyone going gets a push' : '';
    return { bold, rest: ` It changes as soon as you save${told}.` };
  }
  const old = now.cafeChanged ? 'time and café stand' : 'time stands';
  return {
    bold,
    rest: ` ${to.name} gets a new request and has 48 hours to accept.${
      now.accepted ? ` The old ${old} until it does.` : ''
    }`,
  };
}

export function ChangeEventView({
  community,
  event,
  cafes: all,
  theirCafes,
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
  /** Every café it could move to. */
  cafes: MapCafe[];
  /** The ones the community has met at, which show first. */
  theirCafes: string[];
  now: number;
  /** A start and end already picked (the board's state). */
  initial?: { start: number; end: number } | null;
  sending: boolean;
  error: string | null;
  /** Whether the people going are told of a new time by a push. */
  pushes?: boolean;
  onClose: () => void;
  /** `cafe`: where it is, or moves to. */
  onSave: (edit: ChangeInput, cafe: { name: string }) => void;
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
  /** Why another café moved the times. */
  const [moved, setMoved] = useState<string | null>(null);
  const [places, setPlaces] = useState(String(event.capacity));
  const [description, setDescription] = useState(event.description ?? '');
  const [walkIns, setWalkIns] = useState(event.walkIns);
  const [open, setOpen] = useState<'cafe' | 'walkIns' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const where = useWhereWarning(community.id, community.name);

  const cafes = useMemo(() => cafeOrder(all, theirCafes), [all, theirCafes]);
  // A café that is not in the app any more can still be the one it is at.
  const cafe = cafes.find((c) => c.id === cafeId) ?? null;
  const cafeName = cafe?.name ?? event.cafe.name;
  const touched = event.locked ? null : touchedText(before, { ...times, cafeId });
  const moves = touched !== null;
  const asked = cafe ? hasCard(cafe) : event.cafeHasCard !== false;
  const capacity = Number.parseInt(places, 10);
  const placesChanged = Number.isFinite(capacity) && capacity !== event.capacity;
  const descriptionChanged = description.trim() !== (event.description ?? '').trim();
  const walkInsChanged = walkIns !== event.walkIns;
  const changed =
    moves || placesChanged || descriptionChanged || walkInsChanged || places.trim() === '';
  const problem = moves ? whenProblem(cafe, times, now) : null;
  const ready = changed && problem === null && Number.isFinite(capacity) && !sending;
  const hours = hoursOf(cafe);
  const note = changeText(
    touched ?? '',
    { name: cafeName, asked },
    {
      accepted: event.state === 'confirmed',
      cafeChanged: cafeId !== before.cafeId,
      going: event.going,
      pushes,
    },
  );

  const shut = () => setOpen(null);
  const ask = () => setLeaving(true);
  const inStep = open === 'cafe';
  useStepBack(inStep ? null : changed ? ask : null);
  const close = () => (changed ? setLeaving(true) : onClose());
  const moveTo = (next: { start: number; end: number }) => {
    setMoved(null);
    setTimes(next);
  };
  const pickCafe = (next: MapCafe) => {
    // Back at the café it is at, at the time it has: nothing to fit.
    const fitted =
      next.id === before.cafeId && times.start === before.start && times.end === before.end
        ? times
        : fitTimes(midnight(times.start), times.start, times.end, next, now);
    setCafeId(next.id);
    setMoved(movedText(next, times, fitted));
    setTimes(fitted);
    setOpen(null);
  };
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
    const send = () => onSave(edit, { name: cafeName });
    if (!descriptionChanged) return send();
    void where.check({ description: edit.description }, { cafeId, eventId: event.id }, send);
  };
  const going = event.going;

  return (
    <View style={styles.screen}>
      {/* It stays under the list of cafés, so that coming back finds it where it was. */}
      <View
        style={styles.screen}
        accessibilityElementsHidden={inStep}
        importantForAccessibility={inStep ? 'no-hide-descendants' : 'auto'}
      >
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
            <Notice
              icon={asked ? TriangleAlert : Info}
              tone={asked ? 'caution' : 'text'}
              testID="change-warning"
            >
              <Text variant="small" weight="semibold">
                {note.bold}
              </Text>
              {note.rest}
            </Notice>
          ) : null}

          <WhenFields
            cafe={cafe}
            start={times.start}
            end={times.end}
            now={now}
            locked={event.locked}
            onDay={(day) => moveTo(fitTimes(day, times.start, times.end, hours, now))}
            onStart={(start) =>
              moveTo(
                fitTimes(midnight(start), start, start + (times.end - times.start), hours, now),
              )
            }
            onEnd={(end) => moveTo({ start: times.start, end })}
            wrong={problem}
            note={moved}
          />

          <CafeField
            cafe={cafe ?? { ...NO_MAP, ...event.cafe }}
            locked={event.locked}
            onPress={() => setOpen('cafe')}
            testID="change-cafe"
          />

          <Field
            label="Places"
            help={
              going > 0
                ? `${PLACES.least} to ${PLACES.most}. Never fewer than the ${going} ${going === 1 ? 'person' : 'people'} already going.`
                : `${PLACES.least} to ${PLACES.most}.`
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

          <OpenRow
            first
            label="Walk-ins"
            value={walkInWords(walkIns)}
            onPress={() => setOpen('walkIns')}
            testID="change-walk-ins"
          />

          <View style={styles.group}>
            <Text variant="label" color="textMuted">
              {pushes
                ? 'Places, walk-ins and description change at once. Everyone going gets a push when the time or café changes.'
                : 'Places, walk-ins and description change at once.'}
            </Text>
            {error ? <ErrorLine text={error} testID="change-error" /> : null}
            <Button
              label={moves && asked ? `Send to ${cafeName}` : 'Save'}
              disabled={!ready}
              onPress={save}
              testID="change-save"
            />
          </View>
        </OrganiserScreen>
      </View>

      {inStep ? (
        <View style={StyleSheet.absoluteFill}>
          <CafePicker
            cafes={cafes}
            theirs={cafes.filter((c) => theirCafes.includes(c.id)).length}
            value={cafeId}
            onBack={shut}
            onPick={pickCafe}
          />
        </View>
      ) : null}
      <WalkInsSheet
        visible={open === 'walkIns'}
        value={walkIns}
        onChange={setWalkIns}
        onClose={shut}
      />
      {where.sheet}
      <LeaveSheet
        visible={leaving}
        onKeep={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          onClose();
        }}
      />
    </View>
  );
}

/** What a café that is not in the list cannot say. */
const NO_MAP = { walkMinutes: null, punches: null, challenge: false } as const;

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  group: {
    gap: space[3],
  },
});
