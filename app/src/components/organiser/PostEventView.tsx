// Post an event (13.5, 13.14): what, where, when, how many and what about; then rows that open for who can
// come (13.15), walk-ins, repeats, the price and a note to the café. A café with a punch card is asked and
// has 48 hours; at any other the event is live at once. Only the button, the line under it and the note
// change with the café. What is typed stays here until it is posted, also when posting fails.
import { useCallback, useMemo, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import type {
  EventAudience,
  MapCafe,
  OrganiserEvent,
  OrganiserView,
  PostInput,
  PriceTerms,
} from '../../data';
import { hasCard } from '../../lib/cafe';
import { borderWidth, colors, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { rupees } from '../payments/copy';
import { usePriceDraft } from '../payments/PriceFields';
import { NewEventPriceView } from '../payments/PriceView';
import { Button, Heading, Stepper, Text } from '../ui';
import { ToggleRow } from '../ui/Toggle';
import { CafePicker, cafeOrder } from './CafePicker';
import {
  CafeField,
  ChoiceRow,
  Field,
  hoursOf,
  Input,
  LeaveSheet,
  OpenRow,
  OrganiserScreen,
  useStepBack,
  WhenFields,
} from './parts';
import { firstTimes, fitTimes, midnight, timeLabel, timesOpen } from './when';
import { useWhereWarning } from './WhereWarning';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 400;
export const NOTE_MAX = 300;
export const PLACES = { least: 4, most: 60, usual: 20 } as const;
/** How many of a repeating event are posted at once, as the server does. */
export const RUN = { weekly: 'Four weeks in a row', monthly: 'Three months in a row' } as const;
/** The two buttons of the stepper with the number between them. */
const STEPS = 168;

export type PostDraft = {
  title?: string;
  description?: string;
  note?: string;
  /** Picked already, in place of the community's usual one. */
  cafeId?: string;
  startsAt?: number;
  endsAt?: number;
  capacity?: number;
  walkIns?: boolean;
  /** An event the café said no to, or did not answer: all of it is filled in but the café (13.6). */
  from?: OrganiserEvent | null;
  /** The price of that event, with where people pay. */
  price?: PriceTerms | null;
  /** Boards: opens on this step or sheet. */
  open?: Open;
};
export type Posting = Omit<PostInput, 'id'>;

type Open = 'cafe' | 'price' | 'who' | 'walkIns' | 'repeats' | 'note';
type Repeat = PostInput['repeat'];

/** Who can come, in the few words of the row: both rules can be used together. */
export const whoWords = (audience: EventAudience, approval: boolean): string =>
  audience === 'women'
    ? approval
      ? 'Women only, you approve'
      : 'Women only'
    : approval
      ? 'You approve each person'
      : 'Open to all';

const REPEATS: Record<Repeat, string> = { none: 'No', weekly: 'Weekly', monthly: 'Monthly' };

/** Why these times cannot be posted, in the form's own words; null when they can. */
export function whenProblem(cafe: MapCafe | null, times: Times, now: number): string | null {
  if (times.start <= now) return 'That time has passed. Pick a later one.';
  if (!cafe || timesOpen(cafe, times.start, times.end)) return null;
  return `${cafe.name} is closed then. Pick another time.`;
}

type Times = { start: number; end: number };

/** What another café did to the times picked before it; null when they stayed. */
export function movedText(cafe: MapCafe, before: Times, after: Times): string | null {
  if (after.start !== before.start) {
    return `${cafe.name} is closed at ${timeLabel(before.start)}, so the time changed.`;
  }
  return after.end === before.end
    ? null
    : `${cafe.name} is closed at ${timeLabel(before.end)}, so the end changed.`;
}

/** Walk-ins welcome or not (13.5, 13.8), and what that means. */
export function WalkInsSheet({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: boolean;
  onChange: (on: boolean) => void;
  onClose: () => void;
}) {
  return (
    <AskSheet picks visible={visible} title="Walk-ins" onClose={onClose} testID="walk-ins-sheet">
      <View accessibilityRole="radiogroup" accessibilityLabel="Walk-ins">
        <ChoiceRow
          first
          label="Welcome"
          note="From 30 minutes before the start, verified people can take a place that is left without asking. You hear who it is."
          on={value}
          onPress={() => onChange(true)}
          testID="walk-ins-yes"
        />
        <ChoiceRow
          label="No"
          note="People need a place before it starts."
          on={!value}
          onPress={() => onChange(false)}
          testID="walk-ins-no"
        />
      </View>
      <Button label="Done" onPress={onClose} testID="walk-ins-done" />
    </AskSheet>
  );
}

/** The row for walk-ins, on the form and on Change details. */
export const walkInWords = (on: boolean): string => (on ? 'Welcome' : 'No');

export function PostEventView({
  view,
  theirCafes,
  now,
  draft,
  women = false,
  sending,
  error,
  mayCharge = false,
  onBack,
  onSend,
}: {
  view: OrganiserView;
  /** The cafés the community has met at, which show first. */
  theirCafes: string[];
  now: number;
  draft: PostDraft;
  /** A verified woman, who alone can make it women only. */
  women?: boolean;
  sending: boolean;
  error: string | null;
  /** Whether our team lets this organiser set a price (D127). */
  mayCharge?: boolean;
  onBack: () => void;
  onSend: (input: Posting, cafe: MapCafe) => void;
}) {
  const from = draft.from ?? null;
  const cafes = useMemo(() => cafeOrder(view.cafes, theirCafes), [view.cafes, theirCafes]);
  const theirs = useMemo(
    () => cafes.filter((c) => theirCafes.includes(c.id)).length,
    [cafes, theirCafes],
  );
  const [title, setTitle] = useState(draft.title ?? from?.title ?? '');
  const [description, setDescription] = useState(draft.description ?? from?.description ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  // Where they usually meet. A community that has met nowhere yet picks its first café itself.
  const [cafeId, setCafeId] = useState<string | null>(() => {
    if (draft.cafeId) return draft.cafeId;
    return from || theirs === 0 ? null : cafes[0]!.id;
  });
  const cafe = cafes.find((c) => c.id === cafeId) ?? null;
  const [capacity, setCapacity] = useState<number>(
    draft.capacity ?? from?.capacity ?? PLACES.usual,
  );
  const [audience, setAudience] = useState<EventAudience>(from?.audience ?? 'open');
  const [approval, setApproval] = useState(from?.approval ?? false);
  const [walkIns, setWalkIns] = useState(draft.walkIns ?? from?.walkIns ?? false);
  const [repeat, setRepeat] = useState<Repeat>(from?.repeat ?? 'none');
  const price = usePriceDraft(draft.price ?? null);
  const [terms, setTerms] = useState<PriceTerms | null>(draft.price ?? null);
  const [times, setTimes] = useState(() => {
    if (draft.startsAt && draft.endsAt) return { start: draft.startsAt, end: draft.endsAt };
    if (!from) return firstTimes(hoursOf(cafe), now);
    // The same day and time; once that has passed, the same time on the first day still to come.
    const start = Date.parse(from.startsAt);
    const end = Date.parse(from.endsAt);
    if (start > now) return { start, end };
    return fitTimes(midnight(now + 86_400_000), start, end, hoursOf(cafe), now);
  });
  /** Why another café moved the times. */
  const [moved, setMoved] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(draft.open ?? null);
  const [touched, setTouched] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const where = useWhereWarning(view.community.id, view.community.name);

  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setTouched(true);
      set(value);
    };
  const show = (what: Open) => {
    Keyboard.dismiss();
    setOpen(what);
  };
  const close = useCallback(() => setOpen(null), []);
  const moveTo = (next: Times) => {
    setTouched(true);
    setMoved(null);
    setTimes(next);
  };
  const hours = hoursOf(cafe);
  const pickCafe = (next: MapCafe) => {
    const fitted = fitTimes(midnight(times.start), times.start, times.end, next, now);
    setTouched(true);
    setCafeId(next.id);
    setMoved(movedText(next, times, fitted));
    setTimes(fitted);
    setOpen(null);
  };

  const leave = () => (touched ? setLeaving(true) : onBack());
  // The page behind a step or a sheet stays; what was typed is asked about before it goes.
  const inStep = open === 'cafe' || open === 'price';
  const asks = useCallback(() => setLeaving(true), []);
  useStepBack(inStep ? null : touched ? asks : null);

  const asked = cafe !== null && hasCard(cafe);
  const problem = whenProblem(cafe, times, now);
  const ready = title.trim().length > 0 && cafe !== null && problem === null && !sending;
  // One that was women only stays so, whichever of the hosts picks another café for it.
  const wasWomen = from?.audience === 'women';
  const send = () => {
    if (!cafe) return;
    void where.check({ title, description }, { cafeId: cafe.id }, () =>
      onSend(
        {
          communityId: view.community.id,
          cafeId: cafe.id,
          title: title.trim(),
          description: description.trim(),
          startsAt: times.start,
          endsAt: times.end,
          capacity,
          audience,
          approval,
          walkIns,
          repeat,
          note: asked ? note.trim() : '',
          price: terms,
        },
        cafe,
      ),
    );
  };

  return (
    <View style={styles.screen}>
      {/* It stays under a step, so that coming back finds it where it was. */}
      <View
        style={styles.screen}
        accessibilityElementsHidden={inStep}
        importantForAccessibility={inStep ? 'no-hide-descendants' : 'auto'}
      >
        <OrganiserScreen testID="post-event" top={{ onBack: leave, title: 'Your events' }}>
          <View style={styles.head}>
            <Heading accessibilityRole="header">Post an event</Heading>
            <Text variant="small" color="textMuted">
              {view.community.name}
            </Text>
          </View>

          <Field label="Title">
            <Input
              value={title}
              onChange={edit(setTitle)}
              label="Title"
              max={TITLE_MAX}
              testID="post-title"
            />
          </Field>

          <CafeField cafe={cafe} onPress={() => show('cafe')} testID="post-cafe" />

          <WhenFields
            cafe={cafe}
            start={times.start}
            end={times.end}
            now={now}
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

          <View style={styles.places}>
            <Text variant="small" weight="semibold" style={styles.grow}>
              Places
            </Text>
            <View style={styles.steps}>
              <Stepper
                plain
                size="small"
                value={capacity}
                onChange={edit(setCapacity)}
                min={PLACES.least}
                max={PLACES.most}
                label="Places"
                decreaseLabel="Fewer places"
                increaseLabel="More places"
                testID="places"
              />
            </View>
          </View>

          <Field label="Description">
            <Input
              value={description}
              onChange={edit(setDescription)}
              label="Description"
              max={DESCRIPTION_MAX}
              lines={3}
              testID="post-description"
            />
          </Field>

          <View>
            <OpenRow
              first
              label="Who can come"
              value={whoWords(audience, approval)}
              onPress={() => show('who')}
              testID="post-who"
            />
            <OpenRow
              label="Walk-ins"
              value={walkInWords(walkIns)}
              onPress={() => show('walkIns')}
              testID="post-walk-ins"
            />
            <OpenRow
              label="Repeats"
              value={REPEATS[repeat]}
              onPress={() => show('repeats')}
              testID="post-repeats"
            />
            {mayCharge || terms ? (
              <OpenRow
                label="Price"
                value={terms ? rupees(terms.rs) : 'Free'}
                onPress={() => show('price')}
                testID="post-price"
              />
            ) : null}
            {asked ? (
              <OpenRow
                label={`Note to ${cafe.name}`}
                value={note.trim() || 'None'}
                onPress={() => show('note')}
                testID="post-note"
              />
            ) : null}
          </View>

          <View style={styles.foot}>
            {error ? <ErrorLine text={error} testID="post-error" /> : null}
            <Button
              label={asked ? `Send to ${cafe.name}` : 'Post event'}
              disabled={!ready}
              onPress={send}
              testID="post-send"
            />
            {cafe ? (
              <Text variant="small" style={styles.centre} testID="post-line">
                {asked
                  ? `${cafe.name} answers within 48 hours.`
                  : 'People can join as soon as you post it.'}
              </Text>
            ) : null}
          </View>
        </OrganiserScreen>
      </View>

      {open === 'cafe' ? (
        <View style={StyleSheet.absoluteFill}>
          <CafePicker
            cafes={cafes}
            theirs={theirs}
            value={cafeId}
            onBack={close}
            onPick={pickCafe}
          />
        </View>
      ) : open === 'price' ? (
        <View style={StyleSheet.absoluteFill}>
          <NewEventPriceView
            price={price}
            set={terms !== null}
            repeats={repeat !== 'none'}
            onBack={close}
            onUse={(next) => {
              edit(setTerms)(next);
              close();
            }}
            onFree={() => {
              edit(setTerms)(null);
              close();
            }}
          />
        </View>
      ) : null}

      <AskSheet
        picks
        visible={open === 'who'}
        title="Who can come"
        onClose={close}
        testID="who-can-come"
      >
        <View>
          <View accessibilityRole="radiogroup" accessibilityLabel="Who can come">
            <ChoiceRow
              first
              label="Open to all"
              on={!approval}
              onPress={() => edit(setApproval)(false)}
              testID="who-open"
            />
            <ChoiceRow
              label="You approve each person"
              on={approval}
              onPress={() => edit(setApproval)(true)}
              testID="who-approve"
            />
          </View>
          {women || wasWomen ? (
            <View style={styles.over}>
              <ToggleRow
                label="Women only"
                help="Only verified women see it."
                value={audience === 'women'}
                onValueChange={(on) => edit(setAudience)(on ? 'women' : 'open')}
                testID="who-women"
              />
            </View>
          ) : null}
        </View>
        <Button label="Done" onPress={close} testID="who-done" />
      </AskSheet>

      <WalkInsSheet
        visible={open === 'walkIns'}
        value={walkIns}
        onChange={edit(setWalkIns)}
        onClose={close}
      />

      <AskSheet
        picks
        visible={open === 'repeats'}
        title="Repeats"
        onClose={close}
        testID="repeats-sheet"
      >
        <View accessibilityRole="radiogroup" accessibilityLabel="Repeats">
          {(['none', 'weekly', 'monthly'] as const).map((value) => (
            <ChoiceRow
              key={value}
              first={value === 'none'}
              label={REPEATS[value]}
              note={value === 'none' ? undefined : RUN[value]}
              on={repeat === value}
              onPress={() => edit(setRepeat)(value)}
              testID={`repeats-${value}`}
            />
          ))}
        </View>
        {asked && repeat !== 'none' ? (
          <Text variant="small" color="textMuted">
            {`${cafe.name} says yes once for the whole run.`}
          </Text>
        ) : null}
        <Button label="Done" onPress={close} testID="repeats-done" />
      </AskSheet>

      <AskSheet
        picks
        visible={open === 'note'}
        title={cafe ? `Note to ${cafe.name}` : 'Note'}
        onClose={close}
        testID="note-sheet"
      >
        <Input
          value={note}
          onChange={edit(setNote)}
          label={cafe ? `Note to ${cafe.name}` : 'Note'}
          placeholder="Corner tables upstairs, if possible"
          max={NOTE_MAX}
          lines={3}
          testID="note-text"
        />
        <Button label="Done" onPress={close} testID="note-done" />
      </AskSheet>

      {where.sheet}
      <LeaveSheet
        visible={leaving}
        title="Leave without posting?"
        body="What you wrote here will be lost."
        onKeep={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          onBack();
        }}
      />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  head: {
    gap: 6,
  },
  grow: {
    flexGrow: 1,
  },
  places: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
  },
  steps: {
    width: STEPS,
  },
  over: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  foot: {
    gap: 10,
  },
  centre: {
    textAlign: 'center',
  },
});
