// Propose an event (13.5): title, description, host café, date and time, places, who can come,
// repeats and a note to the café, then Send. The café has 48 hours; no answer means no. Only
// cafés with a punch card, and only inside their hours: closed times cannot be picked.
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type {
  EventAudience,
  MapCafe,
  OrganiserEvent,
  OrganiserView,
  PostInput,
  PriceTerms,
} from '../../data';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { TERMS_PROBLEM } from '../payments/copy';
import { PriceFields, usePriceDraft } from '../payments/PriceFields';
import { Button, Heading, Icon, Text, useLargeText } from '../ui';
import { hostName, requestChip, shortDay } from './copy';
import { CafeChoice, Field, Input, OrganiserScreen, Segments, WhenFields } from './parts';
import { fitTimes, firstTimes, midnight, timesOpen } from './when';
import { useWhereWarning } from './WhereWarning';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 400;
export const NOTE_MAX = 300;
const CAPACITY_MIN = 4;
const CAPACITY_MAX = 60;
/** Cafés shown before "Show all". */
const FIRST_CAFES = 5;

export type ProposeDraft = {
  title?: string;
  description?: string;
  note?: string;
  /** A declined or lapsed event to ask again for (13.6). */
  from?: OrganiserEvent | null;
  /** Opens with a price to fill in. */
  paid?: boolean;
};

/** The community's own cafés first, then the rest, nearest first. */
export function cafeOrder(cafes: MapCafe[], theirs: string[]): MapCafe[] {
  const walk = (c: MapCafe) => c.walkMinutes ?? Number.MAX_SAFE_INTEGER;
  const own = [...new Set(theirs)].flatMap((id) => cafes.filter((c) => c.id === id));
  const rest = cafes.filter((c) => !theirs.includes(c.id)).sort((a, b) => walk(a) - walk(b));
  return [...own, ...rest];
}

/** Places, 4 to 60: two buttons around "20 people". */
export function PlacesStepper({
  value,
  onChange,
  min = CAPACITY_MIN,
  label = 'Capacity',
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  label?: string;
}) {
  const step = (by: number) => onChange(Math.min(CAPACITY_MAX, Math.max(min, value + by)));
  return (
    <View style={styles.capacity}>
      <Text variant="small" weight="semibold" style={styles.label}>
        {label}
      </Text>
      <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fewer places"
          accessibilityState={{ disabled: value <= min }}
          disabled={value <= min}
          onPress={() => step(-1)}
          style={[styles.stepButton, value <= min ? styles.off : null]}
          testID="places-less"
        >
          <Icon icon={Minus} size="inline" />
        </Pressable>
        <Text weight="semibold" tabular style={styles.count} testID="places-count">
          {`${value} people`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More places"
          accessibilityState={{ disabled: value >= CAPACITY_MAX }}
          disabled={value >= CAPACITY_MAX}
          onPress={() => step(1)}
          style={[styles.stepButton, value >= CAPACITY_MAX ? styles.off : null]}
          testID="places-more"
        >
          <Icon icon={Plus} size="inline" />
        </Pressable>
      </View>
    </View>
  );
}

/** Walk-ins on or off (13.5, 13.8), and what that means. */
export function WalkInsChoice({
  value,
  onChange,
  testID,
}: {
  value: boolean;
  onChange: (on: boolean) => void;
  testID: string;
}) {
  return (
    <View style={styles.group}>
      <Segments
        label="Walk-ins"
        value={value ? 'yes' : 'no'}
        onChange={(v) => onChange(v === 'yes')}
        options={[
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes' },
        ]}
        testID={testID}
      />
      <Text variant="label" color="textMuted">
        {value
          ? 'From 30 minutes before the start, verified people can take a free place without asking. You hear who it is.'
          : 'Only people who have a place before the start can be counted.'}
      </Text>
    </View>
  );
}

export function ProposeEventView({
  view,
  theirCafes,
  now,
  draft,
  sending,
  error,
  pushes = true,
  mayCharge = false,
  onBack,
  onSend,
}: {
  view: OrganiserView;
  /** The cafés the community meets at, listed first. */
  theirCafes: string[];
  now: number;
  draft: ProposeDraft;
  sending: boolean;
  error: string | null;
  /** Whether the café's answer comes as a push. */
  pushes?: boolean;
  onBack: () => void;
  /** Whether our team lets this organiser set a price (D127). */
  mayCharge?: boolean;
  onSend: (
    input: Omit<PostInput, 'id' | 'price'>,
    cafeName: string,
    price: PriceTerms | null,
  ) => void;
}) {
  const large = useLargeText();
  const from = draft.from ?? null;
  const cafes = cafeOrder(view.cafes, theirCafes);
  const firstCafe = cafes.find((c) => c.id === from?.cafe.id) ?? cafes[0];
  const [title, setTitle] = useState(draft.title ?? from?.title ?? '');
  const [description, setDescription] = useState(draft.description ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  const [cafeId, setCafeId] = useState(firstCafe?.id ?? '');
  const [allCafes, setAllCafes] = useState(false);
  const [capacity, setCapacity] = useState(from?.capacity ?? 20);
  const [audience, setAudience] = useState<EventAudience>(from?.audience ?? 'open');
  const [approval, setApproval] = useState(from?.approval ?? false);
  const [walkIns, setWalkIns] = useState(from?.walkIns ?? false);
  const where = useWhereWarning(view.community.id, view.community.name);
  const [repeat, setRepeat] = useState<PostInput['repeat']>('none');
  const [paid, setPaid] = useState(draft.paid === true);
  const price = usePriceDraft(null);
  const charges = mayCharge && paid;
  const cafe = cafes.find((c) => c.id === cafeId) ?? firstCafe;
  const [times, setTimes] = useState(() => {
    if (!cafe) return { start: now, end: now };
    if (!from) return firstTimes(cafe, now);
    // Asking again: the same time of day, on the first day still to come.
    const start = Date.parse(from.startsAt);
    const day = Math.max(midnight(start), midnight(now + 86_400_000));
    return fitTimes(day, start, Date.parse(from.endsAt), cafe, now);
  });

  if (!cafe) return null;

  const shown = allCafes ? cafes : cafes.slice(0, FIRST_CAFES);
  if (!allCafes && !shown.some((c) => c.id === cafe.id)) shown.push(cafe);
  const pickCafe = (id: string) => {
    const next = cafes.find((c) => c.id === id);
    if (!next) return;
    setCafeId(id);
    setTimes(fitTimes(midnight(times.start), times.start, times.end, next, now));
  };
  const open = timesOpen(cafe, times.start, times.end) && times.start > now;
  const ready = title.trim().length > 0 && open && !sending;
  const propose = (terms: PriceTerms | null) =>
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
        note: note.trim(),
      },
      cafe.name,
      terms,
    );
  const send = () => {
    const terms = charges ? price.ready() : null;
    if (charges && !terms) return;
    void where.check({ title, description }, { cafeId: cafe.id }, () => propose(terms));
  };
  const requests = view.events
    .filter((e) => e.state !== 'done')
    .slice()
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 5);

  return (
    <OrganiserScreen testID="propose-event" top={{ onBack }}>
      <View style={styles.head}>
        <Heading accessibilityRole="header">Propose an event</Heading>
        <Text variant="small" color="textMuted">
          {`${view.community.name} · you are an organiser`}
        </Text>
      </View>

      <Field label="Title">
        <Input
          value={title}
          onChange={setTitle}
          label="Title"
          max={TITLE_MAX}
          testID="propose-title"
        />
      </Field>
      <Field label="Description">
        <Input
          value={description}
          onChange={setDescription}
          label="Description"
          max={DESCRIPTION_MAX}
          lines={3}
          testID="propose-description"
        />
      </Field>

      <View style={styles.group}>
        <View>
          <Text variant="small" weight="semibold">
            Host café
          </Text>
          <Text variant="label" color="textMuted">
            Cafés with a punch card only. The café accepts or declines.
          </Text>
        </View>
        <CafeChoice cafes={shown} value={cafe.id} onChange={pickCafe} />
        {cafes.length > FIRST_CAFES ? (
          <Button
            label={allCafes ? 'Show fewer cafés' : `Show all ${cafes.length} cafés`}
            variant="quiet"
            size="compact"
            onPress={() => setAllCafes(!allCafes)}
            testID="propose-all-cafes"
          />
        ) : null}
      </View>

      <WhenFields
        cafe={cafe}
        start={times.start}
        end={times.end}
        now={now}
        onDay={(day) => setTimes(fitTimes(day, times.start, times.end, cafe, now))}
        onStart={(start) =>
          setTimes(fitTimes(midnight(start), start, start + (times.end - times.start), cafe, now))
        }
        onEnd={(end) => setTimes({ start: times.start, end })}
      />

      <PlacesStepper value={capacity} onChange={setCapacity} />

      <View style={styles.group}>
        <Segments
          label="Who can come"
          value={audience}
          onChange={setAudience}
          options={[
            { value: 'open', label: 'Open to all' },
            { value: 'women', label: 'Women only' },
          ]}
          testID="propose-who"
        />
        {audience === 'women' ? (
          <Text variant="label" color="textMuted">
            Only women our team has verified see it. Nobody else is told that there is an event.
          </Text>
        ) : null}
      </View>
      <View style={styles.group}>
        <Segments
          label="You approve each person"
          value={approval ? 'yes' : 'no'}
          onChange={(v) => setApproval(v === 'yes')}
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ]}
          testID="propose-approval"
        />
        <Text variant="label" color="textMuted">
          This cannot be changed after you send it.
        </Text>
      </View>
      <WalkInsChoice value={walkIns} onChange={setWalkIns} testID="propose-walk-ins" />

      <View style={styles.group}>
        <Segments
          label="Repeats"
          value={repeat}
          onChange={setRepeat}
          options={[
            { value: 'none', label: 'No' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
          ]}
          testID="propose-repeat"
        />
        {repeat !== 'none' ? (
          <Text variant="label" color="textMuted">
            {`${repeat === 'weekly' ? 'Four weeks' : 'Three months'} in a row. ${cafe.name} says yes once for the whole run.`}
          </Text>
        ) : null}
      </View>

      {mayCharge ? (
        <View style={styles.group}>
          <Segments
            label="Price"
            value={paid ? 'paid' : 'free'}
            onChange={(v) => setPaid(v === 'paid')}
            options={[
              { value: 'free', label: 'Free' },
              { value: 'paid', label: 'Paid' },
            ]}
            testID="propose-price"
          />
          {paid ? (
            <PriceFields draft={price.draft} onChange={price.setDraft} problem={price.problem} />
          ) : null}
        </View>
      ) : null}

      <Field label="Note to the café">
        <Input
          value={note}
          onChange={setNote}
          label="Note to the café"
          max={NOTE_MAX}
          lines={3}
          testID="propose-note"
        />
      </Field>

      <View style={styles.group}>
        {error ? (
          <Text variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {charges && price.problem ? (
          <Text variant="small" color="danger" accessibilityRole="alert" testID="price-problem">
            {`The price is not ready. ${TERMS_PROBLEM[price.problem]}`}
          </Text>
        ) : null}
        <Button
          label={`Send to ${cafe.name}`}
          disabled={!ready}
          onPress={send}
          testID="propose-send"
        />
        <Text variant="label" color="textMuted">
          {`${cafe.name} has 48 hours to accept. ${pushes ? 'You will get a push either way.' : 'The answer shows in Your events.'}`}
        </Text>
      </View>

      {requests.length > 0 ? (
        <View style={styles.group}>
          <Heading level="section">Your requests</Heading>
          <View style={styles.requests}>
            {requests.map((e, i) => {
              const chip = requestChip(e);
              return (
                <View
                  key={e.id}
                  style={[
                    styles.request,
                    large ? styles.requestStacked : null,
                    i > 0 ? styles.divider : null,
                  ]}
                  accessible
                  accessibilityLabel={`${e.title}, ${hostName(e)}, ${shortDay(e.startsAt)}, ${chip.text}`}
                >
                  <View style={large ? null : styles.requestTitle}>
                    <Text weight="semibold">{e.title}</Text>
                    <Text variant="small" color="textMuted">
                      {`${hostName(e)} · ${shortDay(e.startsAt)}`}
                    </Text>
                  </View>
                  <View style={styles.chip}>
                    <Text variant="label" weight="semibold" color={chip.tone}>
                      {chip.text}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
      {where.sheet}
    </OrganiserScreen>
  );
}

export const styles = StyleSheet.create({
  head: {
    gap: space[1],
  },
  group: {
    gap: space[3],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    flexGrow: 1,
  },
  requestTitle: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 160,
    minWidth: 0,
  },
  capacity: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  stepButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  off: {
    opacity: 0.4,
  },
  count: {
    minWidth: 96,
    textAlign: 'center',
  },
  requests: {
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  request: {
    minHeight: tapTarget.regular,
    paddingVertical: space[4],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[3],
  },
  requestStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space[2],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  chip: {
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
});
