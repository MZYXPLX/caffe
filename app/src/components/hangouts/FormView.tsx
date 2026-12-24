// Start a hangout (21.3) and Change a hangout (21.16): the same fields, and over them the step that
// picks the place (21.4). What is typed stays here until it is posted, also when posting fails.
import { ChevronRight, MapPin } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';

import {
  HANGOUT_LIMITS,
  type HangoutDraft,
  type HangoutRefusal,
  type Loaded,
  type MapCafe,
  type PlaceDraft,
  type RankedCafes,
} from '../../data';
import { daysBetween, longDay } from '../../lib/dates';
import { borderWidth, buttonHeight, colors, radii, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import {
  CafeChoice,
  Field,
  Input,
  Notice,
  OrganiserScreen,
  PickBox,
  Radio,
  Segments,
} from '../organiser/parts';
import { dayChoices, midnight, timeLabel } from '../organiser/when';
import { RankedListOutline } from '../outlines/explore';
import { ReadFailed } from '../states';
import { useSwipeStep } from '../SwipeBack';
import { Body, Button, Icon, PressableScale, Stepper, Text, useLargeText } from '../ui';

/** The place on the form. `draft` null: where it is now, which is not sent again. */
export type PlaceField = { draft: PlaceDraft | null; name: string; area: string };
export type HangoutFields = {
  title: string;
  /** Midnight of the day. */
  day: number | null;
  /** Minutes after midnight. */
  time: number | null;
  place: PlaceField | null;
  people: number;
  womenOnly: boolean;
};
export const NO_FIELDS: HangoutFields = {
  title: '',
  day: null,
  time: null,
  place: null,
  people: 4,
  womenOnly: false,
};

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => i * 30);
/** By the calendar, so that it stays the same time of day whatever the clocks do. */
export const momentOf = (day: number, time: number) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, time).getTime();
};
const TO_COME = 'Pick a time that is still to come';

/** What the server said no to, at the field it is about. */
const FIELD_OF: Partial<Record<HangoutRefusal, 'title' | 'when' | 'place' | 'people' | 'who'>> = {
  words: 'title',
  contact: 'title',
  place_in_title: 'title',
  starts_at: 'when',
  point: 'place',
  going: 'people',
  who: 'who',
  women: 'who',
};

export function HangoutFormView({
  change = false,
  start,
  cafes,
  women,
  going = 0,
  now,
  sending,
  refused,
  error,
  placeOpen = false,
  onClose,
  onSend,
}: {
  change?: boolean;
  start: HangoutFields;
  /** Every partner café in the city, by rank. */
  cafes: Loaded<RankedCafes | null>;
  /** A verified woman, who alone can ask women only. */
  women: boolean;
  /** How many are going already: no fewer people than that, and who can ask is fixed. */
  going?: number;
  now: number;
  sending: boolean;
  /** Why the server said no, and its words. */
  refused: { reason: HangoutRefusal; text: string } | null;
  /** It did not get there. */
  error: string | null;
  /** Boards: opens on the place step. */
  placeOpen?: boolean;
  onClose: () => void;
  onSend: (draft: Omit<HangoutDraft, 'place'> & { place: PlaceDraft | null }) => void;
}) {
  const [fields, setFields] = useState(start);
  const [placing, setPlacing] = useState(placeOpen);
  const [picking, setPicking] = useState<'day' | 'time' | null>(null);
  const large = useLargeText();
  const set = (some: Partial<HangoutFields>) => setFields((all) => ({ ...all, ...some }));

  if (placing) {
    return (
      <PlaceView
        cafes={cafes}
        start={fields.place}
        onBack={() => setPlacing(false)}
        onUse={(place) => {
          set({ place });
          setPlacing(false);
        }}
      />
    );
  }

  const { title, day, time, place, people, womenOnly } = fields;
  const startsAt = day === null || time === null ? null : momentOf(day, time);
  const past = startsAt !== null && startsAt <= now;
  const said = (field: (typeof FIELD_OF)[HangoutRefusal]) =>
    refused && FIELD_OF[refused.reason] === field ? refused.text : null;
  const elsewhere = refused && !FIELD_OF[refused.reason] ? refused.text : error;
  const ready = title.trim() !== '' && startsAt !== null && !past && place !== null;
  const dayName = (at: number) =>
    ['Today', 'Tomorrow'][daysBetween(new Date(now), new Date(at))] ?? longDay(new Date(at));
  const times = HALF_HOURS.filter((t) => day === null || momentOf(day, t) > now);
  const fixed = going > 0;

  return (
    <>
      <OrganiserScreen
        testID="hangout-form"
        top={{
          onBack: onClose,
          close: true,
          title: change ? 'Change your hangout' : 'Start a hangout',
        }}
        bottom={
          <>
            {elsewhere ? <ErrorLine text={elsewhere} testID="form-error" /> : null}
            <Button
              label={
                change
                  ? sending
                    ? 'Saving'
                    : 'Save changes'
                  : sending
                    ? 'Posting'
                    : 'Post hangout'
              }
              disabled={!ready || sending}
              onPress={() =>
                onSend({
                  title: title.trim(),
                  startsAt: new Date(startsAt!).toISOString(),
                  people,
                  womenOnly,
                  place: place!.draft,
                })
              }
              testID="form-send"
            />
          </>
        }
      >
        <Field
          label="What"
          right={`${title.length} of ${HANGOUT_LIMITS.title}`}
          help="Everyone can read this. Leave out where it is."
          error={said('title')}
        >
          <Input
            value={title}
            onChange={(next) => set({ title: next })}
            label="What"
            placeholder="Coffee on Sunday"
            max={HANGOUT_LIMITS.title}
            invalid={said('title') !== null}
            testID="form-title"
          />
        </Field>

        <View style={styles.group}>
          <View style={large ? styles.stacked : styles.when}>
            <PickBox
              large={large}
              label="Day"
              value={day === null ? 'Pick a day' : dayName(day)}
              onPress={() => setPicking('day')}
              testID="form-day"
            />
            <PickBox
              large={large}
              label="Time"
              value={time === null ? 'Pick a time' : timeLabel(momentOf(day ?? now, time))}
              // The times to come depend on the day.
              onPress={() => setPicking(day === null ? 'day' : 'time')}
              testID="form-time"
            />
          </View>
          {past || said('when') ? (
            <Text variant="label" color="danger" accessibilityRole="alert" testID="form-past">
              {TO_COME}
            </Text>
          ) : null}
        </View>

        <Field
          label="Where"
          help="People see only the area until you say yes to them."
          error={said('place')}
        >
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={
              place ? `Where, ${place.name}, ${place.area}. Change it` : 'Where. Pick the place'
            }
            onPress={() => setPlacing(true)}
            style={styles.place}
            testID="form-place"
          >
            <Icon icon={MapPin} size="small" />
            <View style={styles.flex}>
              <Text>{place ? place.name : 'Pick the place'}</Text>
              {place ? (
                <Text variant="label" color="textMuted">
                  {place.area}
                </Text>
              ) : null}
            </View>
            <Icon icon={ChevronRight} size="inline" color="textMuted" />
          </PressableScale>
        </Field>

        <Field
          label="How many people"
          help={
            going > HANGOUT_LIMITS.least
              ? `Without you. ${going} are going already.`
              : 'Without you.'
          }
          error={said('people')}
        >
          <Stepper
            value={people}
            onChange={(next) => set({ people: next })}
            min={Math.max(HANGOUT_LIMITS.least, going)}
            max={HANGOUT_LIMITS.most}
            label="How many people"
            decreaseLabel="One fewer person"
            increaseLabel="One more person"
            testID="form-people"
          />
        </Field>

        {fixed && (women || womenOnly) ? (
          <Field
            label="Who can ask"
            help="Someone is going, so this stays as it is."
            error={said('who')}
          >
            <Text>{womenOnly ? 'Women only' : 'Everyone'}</Text>
          </Field>
        ) : women ? (
          <View style={styles.group}>
            <Segments
              label="Who can ask"
              options={[
                { value: 'everyone', label: 'Everyone' },
                { value: 'women', label: 'Women only' },
              ]}
              value={womenOnly ? 'women' : 'everyone'}
              onChange={(who) => set({ womenOnly: who === 'women' })}
              testID="form-who"
            />
            <Text variant="label" color={said('who') ? 'danger' : 'textMuted'}>
              {said('who') ??
                (womenOnly
                  ? 'Only verified women see it and can ask.'
                  : 'Everyone our team has checked.')}
            </Text>
          </View>
        ) : null}

        {change ? (
          <Notice icon={MapPin} testID="form-told">
            {fixed
              ? 'A new day, time or place is sent to everyone going. They keep their place and can leave.'
              : 'Nobody is going yet, so nobody is told.'}
          </Notice>
        ) : null}
      </OrganiserScreen>

      <AskSheet
        visible={picking !== null}
        title={picking === 'time' ? 'Time' : 'Day'}
        onClose={() => setPicking(null)}
        testID="pick-sheet"
      >
        {picking === 'time' && times.length === 0 ? (
          <Body small>There is no time left today. Pick another day.</Body>
        ) : null}
        <View style={styles.list} accessibilityRole="radiogroup">
          {picking === 'day'
            ? dayChoices(now, HANGOUT_LIMITS.daysAhead + 1).map((at, i) => (
                <Choice
                  key={at}
                  label={dayName(at)}
                  on={day === at}
                  divider={i > 0}
                  onPress={() => {
                    set({ day: at });
                    setPicking(null);
                  }}
                  testID={`choice-${i}`}
                />
              ))
            : times.map((t, i) => (
                <Choice
                  key={t}
                  label={timeLabel(momentOf(day ?? now, t))}
                  on={time === t}
                  divider={i > 0}
                  onPress={() => {
                    set({ time: t });
                    setPicking(null);
                  }}
                  testID={`choice-${i}`}
                />
              ))}
        </View>
      </AskSheet>
    </>
  );
}

/** Pick the place (21.4): a partner café, the nearest first, or somewhere else with its area. */
function PlaceView({
  cafes,
  start,
  onBack,
  onUse,
}: {
  cafes: Loaded<RankedCafes | null>;
  start: PlaceField | null;
  onBack: () => void;
  onUse: (place: PlaceField) => void;
}) {
  const kept = start?.draft;
  const [cafeId, setCafeId] = useState(kept?.kind === 'cafe' ? kept.cafeId : '');
  const [name, setName] = useState(kept?.kind === 'elsewhere' ? kept.name : '');
  const [area, setArea] = useState(kept?.kind === 'elsewhere' ? kept.area : '');
  const [areasOpen, setAreasOpen] = useState(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  useSwipeStep(onBack);

  const all = cafes.status === 'ready' ? cafes.data?.cafes : undefined;
  const near = useMemo(() => nearestFirst(all ?? []), [all]);
  const areas = useMemo(() => [...new Set(near.map((c) => c.area))], [near]);
  const cafe = near.find((c) => c.id === cafeId);
  const written = name.trim();
  // A spot in the area: the server names the area again from it. It is no place anybody is sent to.
  const spot = near.find((c) => c.area === area);
  const picked: PlaceField | null = cafe
    ? {
        draft: { kind: 'cafe', cafeId: cafe.id, name: cafe.name, area: cafe.area },
        name: cafe.name,
        area: cafe.area,
      }
    : written && spot
      ? {
          draft: {
            kind: 'elsewhere',
            name: written,
            area,
            near: { lat: spot.lat, lon: spot.lon },
          },
          name: written,
          area,
        }
      : null;

  return (
    <>
      <OrganiserScreen
        testID="hangout-place-step"
        top={{ onBack, title: 'Pick the place' }}
        bottom={
          <Button
            label="Use this place"
            disabled={!picked}
            onPress={() => picked && onUse(picked)}
            testID="place-use"
          />
        }
      >
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Somewhere else
          </Text>
          <Input
            value={name}
            onChange={(next) => {
              setName(next);
              setCafeId('');
            }}
            label="Name of the place"
            placeholder="A park, a home, another café"
            max={HANGOUT_LIMITS.place}
            testID="place-name"
          />
          {written ? (
            <>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={area ? `Area, ${area}. Change it` : 'Pick the area'}
                onPress={() => setAreasOpen(true)}
                style={styles.place}
                testID="place-area"
              >
                <Text style={styles.flex}>{area || 'Pick the area'}</Text>
                <Icon icon={ChevronRight} size="inline" color="textMuted" />
              </PressableScale>
              <Text variant="label" color="textMuted">
                Write it so that people find it: a street, a gate, a house number. Only people you
                say yes to can read it.
              </Text>
            </>
          ) : null}
        </View>
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Partner cafés
          </Text>
          {cafes.status === 'loading' ? <RankedListOutline /> : null}
          {cafes.status === 'error' ? <ReadFailed plain needs="The list of cafés needs" /> : null}
          {near.length > 0 ? (
            <CafeChoice
              cafes={near}
              label="Partner cafés"
              value={cafeId}
              onChange={(id) => {
                setCafeId(id);
                setName('');
              }}
            />
          ) : null}
        </View>
      </OrganiserScreen>
      <AskSheet
        visible={areasOpen}
        title="Area"
        onClose={() => setAreasOpen(false)}
        testID="area-sheet"
      >
        <View style={styles.list} accessibilityRole="radiogroup">
          {areas.map((one, i) => (
            <Choice
              key={one}
              label={one}
              on={one === area}
              divider={i > 0}
              onPress={() => {
                setArea(one);
                setAreasOpen(false);
              }}
              testID={`area-${i}`}
            />
          ))}
        </View>
      </AskSheet>
    </>
  );
}

/** By the walk; as they are ranked where that is not known (location off). */
export function nearestFirst(cafes: readonly MapCafe[]): MapCafe[] {
  const walk = (c: MapCafe) => c.walkMinutes ?? Infinity;
  return [...cafes].sort((a, b) => (walk(a) === walk(b) ? 0 : walk(a) - walk(b)));
}

/** The day of a moment, and its minutes, for the form. */
export const whenFields = (startsAt: string): Pick<HangoutFields, 'day' | 'time'> => {
  const at = new Date(startsAt);
  return { day: midnight(at.getTime()), time: at.getHours() * 60 + at.getMinutes() };
};

function Choice({
  label,
  on,
  divider,
  onPress,
  testID,
}: {
  label: string;
  on: boolean;
  divider: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.choice, divider ? styles.divider : null]}
      testID={testID}
    >
      <Text tabular style={styles.flex}>
        {label}
      </Text>
      <Radio on={on} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  group: { gap: space[2] },
  when: { flexDirection: 'row', gap: 10 },
  stacked: { gap: space[4] },
  place: {
    minHeight: buttonHeight.regular,
    paddingVertical: space[2],
    paddingHorizontal: space[4] - 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  list: { alignSelf: 'stretch' },
  choice: {
    minHeight: 52,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
