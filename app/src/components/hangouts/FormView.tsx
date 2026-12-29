// Start or plan a hangout (21.3) and Change a hangout (21.16): the same fields, and over them the step that
// picks the place (21.4). What is typed stays here until it is posted, also when posting fails.
import type { LucideIcon } from 'lucide-react-native';
import { Calendar, ChevronRight, Clock, Info, MapPin } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  HANGOUT_LIMITS,
  type HangoutDraft,
  type HangoutRefusal,
  type Loaded,
  type MapCafe,
  type PlaceDraft,
  type RankedCafes,
} from '../../data';
import { daysBetween, longDay, shortDay } from '../../lib/dates';
import { namesText } from '../../lib/friends';
import { toldText } from '../../lib/hangouts';
import { borderWidth, buttonHeight, colors, radii, space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import {
  CafeChoice,
  Field,
  Input,
  OrganiserScreen,
  Radio,
  styles as fieldStyles,
} from '../organiser/parts';
import { dayChoices, midnight, timeLabel } from '../organiser/when';
import { RankedListOutline } from '../outlines/explore';
import { RowsCard, StandsBox } from '../people/parts';
import { ReadFailed } from '../states';
import { useSwipeStep } from '../SwipeBack';
import { Body, Button, Heading, Icon, PressableScale, Stepper, Text, useLargeText } from '../ui';

/** The place on the form. `draft` null: where it is now, which is not sent again. */
export type PlaceField = { draft: PlaceDraft | null; name: string; area: string };
/** A café as the place. */
export const atCafe = (cafe: Pick<MapCafe, 'id' | 'name' | 'area'>): PlaceField => ({
  draft: { kind: 'cafe', cafeId: cafe.id, name: cafe.name, area: cafe.area },
  name: cafe.name,
  area: cafe.area,
});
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

/** How many partner cafés show at first, the nearest ones (21.4). */
const NEAR = 4;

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
  heading = 'Start a hangout',
  start,
  cafes,
  women,
  going = 0,
  names = [],
  now,
  sending,
  refused,
  error,
  placeOpen = false,
  onClose,
  onSend,
}: {
  change?: boolean;
  /** Of a new one: the words of the button that led to the form. */
  heading?: string;
  start: HangoutFields;
  /** Every café in the city, by rank. */
  cafes: Loaded<RankedCafes | null>;
  /** A verified woman, who alone can ask women only. */
  women: boolean;
  /** How many are going already: no fewer people than that, and who can ask is fixed. */
  going?: number;
  /** Their first names. */
  names?: string[];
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

  const barTitle = change ? 'Change hangout' : heading;

  if (placing) {
    return (
      <PlaceView
        title={barTitle}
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
  const fixed = going > 0;
  const whoShows = women && !fixed;
  const said = (field: (typeof FIELD_OF)[HangoutRefusal]) =>
    refused && FIELD_OF[refused.reason] === field ? refused.text : null;
  // A no to something the form does not show stands over the button.
  const about = refused && FIELD_OF[refused.reason];
  const elsewhere = refused && (!about || (about === 'who' && !whoShows)) ? refused.text : error;
  const ready = title.trim() !== '' && startsAt !== null && !past && place !== null;
  const dayName = (at: number, say = longDay) =>
    ['Today', 'Tomorrow'][daysBetween(new Date(now), new Date(at))] ?? say(new Date(at));
  const times = HALF_HOURS.filter((t) => day === null || momentOf(day, t) > now);
  const moved = [
    day !== start.day ? 'day' : null,
    time !== start.time ? 'time' : null,
    place?.draft ? 'place' : null,
  ].filter((one) => one !== null);

  return (
    <>
      <OrganiserScreen
        testID="hangout-form"
        top={{
          onBack: onClose,
          close: true,
          title: barTitle,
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

        <Field
          label="When"
          help={`Up to ${HANGOUT_LIMITS.daysAhead} days ahead.`}
          error={past ? TO_COME : said('when')}
        >
          <View style={large ? styles.stacked : styles.when}>
            <WhenBox
              icon={Calendar}
              label="Day"
              value={day === null ? null : dayName(day, shortDay)}
              onPress={() => setPicking('day')}
              style={large ? null : styles.day}
              testID="form-day"
            />
            <WhenBox
              icon={Clock}
              label="Time"
              value={time === null ? null : timeLabel(momentOf(day ?? now, time))}
              // The times to come depend on the day.
              onPress={() => setPicking(day === null ? 'day' : 'time')}
              style={large ? null : styles.time}
              testID="form-time"
            />
          </View>
        </Field>

        <Field
          label="Where"
          help={change ? undefined : 'Only people you accept see the exact place.'}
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
            <Icon icon={MapPin} size="inline" color="textMuted" />
            <Text style={styles.flex} color={place ? 'text' : 'textMuted'}>
              {place ? `${place.name}, ${place.area}` : 'Pick the place'}
            </Text>
            <Icon icon={ChevronRight} size="inline" color="textMuted" />
          </PressableScale>
        </Field>

        <Field
          label="How many people"
          help={`${HANGOUT_LIMITS.least} to ${HANGOUT_LIMITS.most}, not counting you.${
            going > HANGOUT_LIMITS.least ? ` ${going} are going already.` : ''
          }`}
          error={said('people')}
        >
          <Stepper
            plain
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

        {whoShows ? (
          <Field label="Who can ask" error={said('who')}>
            <RowsCard
              style={styles.who}
              accessibilityRole="radiogroup"
              accessibilityLabel="Who can ask"
            >
              <Choice
                label="Everyone"
                on={!womenOnly}
                onPress={() => set({ womenOnly: false })}
                testID="form-who-everyone"
              />
              <Choice
                label="Women only"
                note="Only verified women see it. You still accept each person."
                on={womenOnly}
                divider
                onPress={() => set({ womenOnly: true })}
                testID="form-who-women"
              />
            </RowsCard>
          </Field>
        ) : null}

        {change && fixed && moved.length > 0 ? (
          <StandsBox
            icon={Info}
            title={toldText(names, going)}
            text={`You changed the ${namesText(moved)}. They keep their place, and can leave.`}
            testID="form-told"
          />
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

/** A box that opens the list of days or of times. */
function WhenBox({
  icon,
  label,
  value,
  onPress,
  style,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : `${label}, not picked yet`}
      accessibilityHint="Opens a list to pick from"
      onPress={onPress}
      style={[fieldStyles.pick, styles.whenBox, style]}
      testID={testID}
    >
      <Icon icon={icon} size="inline" color="textMuted" />
      <Text tabular style={styles.flex} color={value ? 'text' : 'textMuted'}>
        {value ?? label}
      </Text>
    </PressableScale>
  );
}

/** Pick the place (21.4): a partner café, the nearest first, or somewhere else with its area. */
function PlaceView({
  title,
  cafes,
  start,
  onBack,
  onUse,
}: {
  title: string;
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
  // One that is further away and picked already is not hidden.
  const [every, setEvery] = useState(false);
  const shown = every || near.indexOf(cafe!) >= NEAR ? near : near.slice(0, NEAR);
  const written = name.trim();
  // A spot in the area: the server names the area again from it. It is no place anybody is sent to.
  const spot = near.find((c) => c.area === area);
  const picked: PlaceField | null = cafe
    ? atCafe(cafe)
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
        top={{ onBack, title }}
        bottom={
          <Button
            label="Use this place"
            disabled={!picked}
            onPress={() => picked && onUse(picked)}
            testID="place-use"
          />
        }
      >
        <View style={styles.head}>
          <Heading accessibilityRole="header">Where?</Heading>
          <Text variant="small" color="textMuted">
            A café, or anywhere else
          </Text>
        </View>
        <View style={styles.section}>
          <Heading level="section">
            {near.length > 0 && near[0]!.walkMinutes === null ? 'Cafés' : 'Cafés near you'}
          </Heading>
          {cafes.status === 'loading' ? <RankedListOutline /> : null}
          {cafes.status === 'error' ? <ReadFailed plain needs="The list of cafés needs" /> : null}
          {near.length > 0 ? (
            <CafeChoice
              roomy
              cafes={shown}
              label="Cafés"
              value={cafeId}
              onChange={(id) => {
                setCafeId(id);
                setName('');
              }}
            />
          ) : null}
          {shown.length < near.length ? (
            <Button
              variant="secondary"
              size="compact"
              label={`Show all ${near.length} cafés`}
              onPress={() => setEvery(true)}
              testID="place-all"
            />
          ) : null}
        </View>
        <View style={styles.section}>
          <Heading level="section">Somewhere else</Heading>
          <Field label="Place name">
            <Input
              value={name}
              onChange={(next) => {
                setName(next);
                setCafeId('');
              }}
              label="Place name"
              placeholder="For example, Jilani Park, gate 2"
              max={HANGOUT_LIMITS.place}
              testID="place-name"
            />
          </Field>
          <Field
            label="Area"
            help="Everyone sees the area. Only people you accept see the place name."
          >
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={area ? `Area, ${area}. Change it` : 'Area, not picked yet'}
              accessibilityHint="Opens a list to pick from"
              onPress={() => setAreasOpen(true)}
              style={styles.place}
              testID="place-area"
            >
              <Text style={styles.flex} color={area ? 'text' : 'textMuted'}>
                {area || 'For example, Gulberg III'}
              </Text>
              <Icon icon={ChevronRight} size="inline" color="textMuted" />
            </PressableScale>
          </Field>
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
  note,
  on,
  divider = false,
  onPress,
  testID,
}: {
  label: string;
  note?: string;
  on: boolean;
  divider?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={note ? `${label}. ${note}` : label}
      onPress={onPress}
      style={[styles.choice, divider ? styles.divider : null]}
      testID={testID}
    >
      <View style={styles.flex}>
        <Text tabular>{label}</Text>
        {note ? (
          <Text variant="label" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
      <Radio on={on} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  section: { gap: space[3] },
  when: { flexDirection: 'row', gap: 10 },
  stacked: { gap: 10 },
  // Three parts of the row to two.
  day: { flexGrow: 3, flexBasis: 0 },
  time: { flexGrow: 2, flexBasis: 0 },
  whenBox: {
    paddingVertical: space[2],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 10,
  },
  who: { paddingVertical: 0 },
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
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
