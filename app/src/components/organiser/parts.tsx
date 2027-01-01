// Pieces the organiser's screens share (page 13): the screen frame with the streets on top, a long
// text field with its count, a two- or three-way switch, the café picked and the rows that open, the date
// and times, a notice line, places taken, and the sheet that asks before closing with changes.
import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import {
  useContext,
  useEffect,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MapCafe } from '../../data';
import { walkText } from '../../lib/cafe';
import { hutTone } from '../../lib/map/cafes';
import { hoursOn, type CafeHours } from '../../lib/eventHours';
import { OnScreen } from '../../lib/onScreen';
import {
  borderWidth,
  buttonHeight,
  circle,
  colors,
  radii,
  screenGutter,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { AskSheet, ScreenTop } from '../communities/parts';
import { useFootLine } from '../FootLine';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { useSwipeStep } from '../SwipeBack';
import {
  Button,
  CafeIcon,
  Heading,
  Icon,
  PartsText,
  PressableScale,
  Text,
  useLargeText,
} from '../ui';
import {
  dayChoices,
  dayLabel,
  endChoices,
  midnight,
  startChoices,
  timeLabel,
  type TimeChoice,
} from './when';

/**
 * An organiser screen: the streets at the top, Back or Close with a title, the content in the
 * gutter, and what sits at the bottom (the main button) kept above the keyboard and home bar.
 */
export function OrganiserScreen({
  top,
  children,
  bottom,
  testID,
  scroll = true,
  streets = true,
  scrollRef,
}: {
  top: { onBack: () => void; close?: boolean; title?: string };
  children: ReactNode;
  bottom?: ReactNode;
  testID?: string;
  scroll?: boolean;
  /** Not where the page is one long list (11.7). */
  streets?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const { measure, line } = useFootLine();
  const body = <View style={[styles.body, pad]}>{children}</View>;
  return (
    <AboveKeyboard foot={Boolean(bottom)} style={styles.screen} testID={testID}>
      {scroll ? (
        <ScreenScroll
          ref={scrollRef}
          {...measure}
          contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
          keyboardShouldPersistTaps="handled"
        >
          {streets ? <BlockTop /> : null}
          <ScreenTop onBack={top.onBack} close={top.close} title={top.title} />
          {body}
        </ScreenScroll>
      ) : (
        <View style={[styles.fill, { paddingTop: insets.top }]}>
          {streets ? <BlockTop /> : null}
          <ScreenTop onBack={top.onBack} close={top.close} title={top.title} />
          {body}
        </View>
      )}
      {bottom ? (
        <View style={[styles.bottom, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {line}
          {bottom}
        </View>
      ) : null}
    </AboveKeyboard>
  );
}

/** A label above a field, with a count or note on its right and help below. */
export function Field({
  label,
  right,
  help,
  error,
  children,
}: {
  label: string;
  right?: string;
  help?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text variant="small" weight="semibold" style={styles.flex}>
          {label}
        </Text>
        {right ? (
          <Text variant="label" color="textMuted" tabular>
            {right}
          </Text>
        ) : null}
      </View>
      {children}
      {error ? (
        <Text variant="label" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : help ? (
        <Text variant="label" color="textMuted">
          {help}
        </Text>
      ) : null}
    </View>
  );
}

/** A text box in a field: one line, or several with `lines`. */
export function Input({
  value,
  onChange,
  label,
  placeholder,
  max,
  lines = 1,
  editable = true,
  tabular = false,
  keyboard,
  invalid = false,
  testID,
}: {
  value: string;
  onChange?: (text: string) => void;
  label: string;
  placeholder?: string;
  max?: number;
  lines?: number;
  editable?: boolean;
  tabular?: boolean;
  keyboard?: 'number-pad' | 'url';
  /** Drawn in red, with the reason in the field's `error`. */
  invalid?: boolean;
  testID?: string;
}) {
  const [focused, setFocused] = useState(false);
  // With large text one line would show only the end of a title: it goes on in the next one.
  const wraps = useLargeText() && lines === 1 && keyboard === undefined;
  const height = lines > 1 ? lines * typeScale.body.lineHeight + space[3] * 2 : undefined;
  return (
    <TextInput
      value={value}
      onChangeText={wraps ? (text) => onChange?.(text.replace(/\n/g, ' ')) : onChange}
      editable={editable}
      maxLength={max}
      multiline={lines > 1 || wraps}
      submitBehavior={wraps ? 'blurAndSubmit' : undefined}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !editable }}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.text}
      keyboardType={keyboard}
      autoCapitalize={keyboard === 'url' ? 'none' : 'sentences'}
      autoCorrect={keyboard !== 'url'}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.input,
        lines > 1 ? { minHeight: height } : styles.oneLine,
        tabular ? styles.tabular : null,
        focused ? styles.inputFocus : null,
        invalid ? styles.inputInvalid : null,
        editable ? null : styles.inputLocked,
      ]}
      testID={testID}
    />
  );
}

/** Two or three choices side by side (Who can come, Repeats). */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}) {
  // With large text they go under each other, so no word is broken.
  const large = useLargeText();
  return (
    <View style={styles.field}>
      <Text variant="small" weight="semibold">
        {label}
      </Text>
      <View
        style={[styles.segments, large ? styles.segmentsStacked : null]}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
              onPress={() => onChange(o.value)}
              style={[
                styles.segment,
                large ? styles.segmentStacked : null,
                on ? styles.segmentOn : null,
              ]}
              testID={testID ? `${testID}-${o.value}` : undefined}
            >
              <Text variant="small" weight={on ? 'semibold' : 'regular'} style={styles.centre}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A round radio mark, as on 12.11. */
export function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, on ? styles.radioOn : null]}>
      {on ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

/**
 * The phone's own Back and the iPhone's swipe do this in place of leaving the page: a step inside it goes
 * back, or what was typed is asked about. Null: they leave the page as always.
 */
export function useStepBack(back: (() => void) | null) {
  const shown = useContext(OnScreen);
  useSwipeStep(back);
  useEffect(() => {
    if (!back) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Another screen is over this one: Back is for that one.
      if (shown && !shown.isFocused()) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, shown]);
}

/** One of a few to choose, in a sheet or on a page: its name, what it means, and the ring. */
export function ChoiceRow({
  label,
  note,
  on,
  first = false,
  onPress,
  testID,
}: {
  label: string;
  note?: string;
  on: boolean;
  /** No line over it. */
  first?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={note ? `${label}. ${note}` : label}
      onPress={onPress}
      style={[styles.choiceRow, first ? null : styles.divider]}
      testID={testID}
    >
      <View style={styles.flex}>
        <Text>{label}</Text>
        {note ? (
          <Text variant="small" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
      <Radio on={on} />
    </Pressable>
  );
}

/** A row of the form that opens: what it is about, and what it says now. */
export function OpenRow({
  label,
  value,
  first = false,
  onPress,
  testID,
}: {
  label: string;
  value: string;
  first?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  // With large text the answer goes under the question, so that neither is cut.
  const large = useLargeText();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Change`}
      onPress={onPress}
      style={[styles.openRow, first ? null : styles.divider]}
      testID={testID}
    >
      <View style={large ? styles.flex : styles.openWords}>
        <Text numberOfLines={large ? undefined : 1} style={large ? null : styles.openLabel}>
          {label}
        </Text>
        <Text
          color="textMuted"
          numberOfLines={large ? 2 : 1}
          style={large ? null : styles.openValue}
          testID={testID ? `${testID}-value` : undefined}
        >
          {value}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

/** The café picked, as a row with no box; a tap opens the list of all of them. */
export function CafeField({
  cafe,
  note,
  locked = false,
  onPress,
  testID,
}: {
  cafe: Pick<
    MapCafe,
    'id' | 'name' | 'area' | 'look' | 'walkMinutes' | 'punches' | 'challenge'
  > | null;
  /** What the line under its name says, when not its walk. */
  note?: string | null;
  locked?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const line = cafe && [cafe.area, note ?? walkText(cafe.walkMinutes)].filter(Boolean).join(' · ');
  return (
    <View style={styles.cafeField}>
      <Text variant="small" weight="semibold" importantForAccessibility="no">
        Café
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={
          cafe ? `Café, ${cafe.name}, ${line}. Pick another café` : 'Café. Pick a café'
        }
        accessibilityState={{ disabled: locked }}
        accessibilityHint={locked ? 'Locked in the last 3 hours' : undefined}
        disabled={locked}
        onPress={onPress}
        style={cafe ? styles.cafePicked : styles.cafeNone}
        testID={testID}
      >
        {cafe ? (
          <>
            <CafeIcon cafe={cafe} tone={hutTone(cafe)} width={60} />
            <View style={styles.cafeWords}>
              <Heading level="section">{cafe.name}</Heading>
              <PartsText beside={80} variant="small" color="textMuted" tabular>
                {line ?? ''}
              </PartsText>
            </View>
          </>
        ) : (
          <Text style={styles.flex} color="textMuted">
            Pick a café
          </Text>
        )}
        {locked ? null : <Icon icon={ChevronRight} size="inline" color="textMuted" />}
      </PressableScale>
    </View>
  );
}

/** Cafés with their icon, area and walk, one picked. */
export function CafeChoice({
  cafes,
  value,
  onChange,
  note,
  label = 'Host café',
  roomy = false,
}: {
  cafes: (MapCafe & { note?: string })[];
  /** What the list is, for a screen reader. */
  label?: string;
  value: string;
  onChange: (cafeId: string) => void;
  /** What the line under a café says, when not its walk. */
  note?: (cafe: MapCafe) => string | null;
  /** Taller rows and a larger icon, where the list is the screen (21.4). */
  roomy?: boolean;
}) {
  return (
    <View
      style={[styles.cafes, roomy ? styles.cafesRoomy : null]}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {cafes.map((cafe, i) => {
        const on = cafe.id === value;
        const walk = walkText(cafe.walkMinutes);
        const line = [cafe.area, note?.(cafe) ?? walk].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={cafe.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${cafe.name}, ${line}`}
            onPress={() => onChange(cafe.id)}
            style={[styles.cafe, roomy ? styles.cafeRoomy : null, i > 0 ? styles.divider : null]}
            testID={`cafe-${cafe.id}`}
          >
            <CafeIcon
              cafe={cafe}
              tone={cafe.punches !== null ? 'pink' : 'white'}
              width={roomy ? 48 : 44}
            />
            <View style={styles.flex}>
              <Text weight="semibold">{cafe.name}</Text>
              <PartsText beside={80} variant={roomy ? 'small' : 'label'} color="textMuted">
                {line}
              </PartsText>
            </View>
            <Radio on={on} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** A box that opens a list to pick from: Date, Starts, Ends. */
export function PickBox({
  label,
  value,
  onPress,
  locked = false,
  large,
  wide = false,
  testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  locked?: boolean;
  large: boolean;
  /** A date is longer than a time. */
  wide?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.field, large ? null : styles.pickField, wide ? styles.pickWide : null]}>
      <Text variant="small" weight="semibold" importantForAccessibility="no">
        {label}
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ disabled: locked }}
        accessibilityHint={locked ? 'Locked in the last 3 hours' : 'Opens a list to pick from'}
        disabled={locked}
        onPress={onPress}
        style={[styles.pick, locked ? styles.inputLocked : null]}
        testID={testID}
      >
        <Text tabular color={locked ? 'textMuted' : 'text'}>
          {value}
        </Text>
      </PressableScale>
    </View>
  );
}

/** The café's hours on the day picked, over the list of times. */
function openLine(cafe: CafeHours & { name: string }, start: number): string {
  const hours = hoursOn(cafe, start);
  if (!hours) return `${cafe.name} has not given its hours. You can pick any time.`;
  if (hours.length === 0) return `${cafe.name} is closed that day. Pick another date.`;
  const day = midnight(start);
  const spans = hours.map(
    (h) => `${timeLabel(day + h.opens * 60_000)} to ${timeLabel(day + h.closes * 60_000)}`,
  );
  return `${cafe.name} is open ${spans.join(' and ')}. Times it is closed cannot be picked.`;
}

type Picking = 'day' | 'start' | 'end' | null;
/** Before a café is picked every time can be: nothing is closed. */
const ANY_TIME: CafeHours = { opens: 0, closes: 26 * 60 };
/** The hours to pick a time by. */
export const hoursOf = (cafe: CafeHours | null): CafeHours => cafe ?? ANY_TIME;

/**
 * Date, Starts and Ends. Each opens a list; times the café is closed are greyed and cannot be
 * picked (13.5). `locked` keeps all three as they are (13.8, the last 3 hours). `wrong` is why the
 * times cannot stay as they are, and `note` what became of them.
 */
export function WhenFields({
  cafe,
  start,
  end,
  now,
  onDay,
  onStart,
  onEnd,
  locked = false,
  wrong = null,
  note = null,
}: {
  /** Null: none is picked yet. */
  cafe: (CafeHours & { name: string }) | null;
  start: number;
  end: number;
  now: number;
  onDay: (day: number) => void;
  onStart: (at: number) => void;
  onEnd: (at: number) => void;
  locked?: boolean;
  wrong?: string | null;
  note?: string | null;
}) {
  const hours = hoursOf(cafe);
  const [picking, setPicking] = useState<Picking>(null);
  // With large text the three boxes stack, so a date is never cut.
  const large = useLargeText();
  const choices: TimeChoice[] =
    picking === 'day'
      ? dayChoices(now).map((at) => ({ at, label: dayLabel(at), open: true }))
      : picking === 'start'
        ? startChoices(midnight(start), hours, now)
        : picking === 'end'
          ? endChoices(start, hours)
          : [];
  const chosen = picking === 'day' ? midnight(start) : picking === 'start' ? start : end;
  const pick = (at: number) => {
    if (picking === 'day') onDay(at);
    else if (picking === 'start') onStart(at);
    else if (picking === 'end') onEnd(at);
    setPicking(null);
  };
  return (
    <View style={styles.field}>
      <View style={[styles.when, large ? styles.whenStacked : null]}>
        <PickBox
          large={large}
          wide={!large}
          label="Date"
          value={dayLabel(start)}
          locked={locked}
          onPress={() => setPicking('day')}
          testID="pick-day"
        />
        <PickBox
          large={large}
          label="Starts"
          value={timeLabel(start)}
          locked={locked}
          onPress={() => setPicking('start')}
          testID="pick-start"
        />
        <PickBox
          large={large}
          label="Ends"
          value={timeLabel(end)}
          locked={locked}
          onPress={() => setPicking('end')}
          testID="pick-end"
        />
      </View>
      {wrong ? (
        <Text variant="label" color="danger" accessibilityRole="alert" testID="when-wrong">
          {wrong}
        </Text>
      ) : note ? (
        <Text variant="label" color="textMuted" accessibilityLiveRegion="polite" testID="when-note">
          {note}
        </Text>
      ) : null}
      <AskSheet
        picks
        visible={picking !== null}
        title={picking === 'day' ? 'Date' : picking === 'start' ? 'Starts' : 'Ends'}
        onClose={() => setPicking(null)}
        testID="pick-sheet"
      >
        {picking !== 'day' && cafe ? (
          <Text variant="small" color="textMuted">
            {openLine(cafe, start)}
          </Text>
        ) : null}
        <View style={styles.list}>
          {choices.map((c, i) => {
            const on = c.at === chosen;
            return (
              <Pressable
                key={c.at}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: !c.open }}
                accessibilityLabel={c.open ? c.label : `${c.label}, closed`}
                disabled={!c.open}
                onPress={() => pick(c.at)}
                style={[styles.choice, i > 0 ? styles.divider : null]}
                testID={`choice-${i}`}
              >
                <Text tabular color={c.open ? 'text' : 'textMuted'} style={styles.flex}>
                  {c.label}
                </Text>
                {c.open ? (
                  <Radio on={on} />
                ) : (
                  <Text variant="label" color="textMuted">
                    Closed
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </AskSheet>
    </View>
  );
}

/** An icon and a line on an inner box: a warning, who it goes to, that it is full. */
export function Notice({
  icon,
  tone = 'text',
  children,
  style,
  testID,
}: {
  icon: LucideIcon;
  tone?: 'text' | 'caution';
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.notice, style]} accessible accessibilityRole="text" testID={testID}>
      <Icon icon={icon} size="small" color={tone} />
      <Text variant="small" style={styles.flex}>
        {children}
      </Text>
    </View>
  );
}

/** "14 of 20 going", with what sits on its right, and a bar of places taken. */
export function PlacesTaken({
  going,
  capacity,
  right,
}: {
  going: number;
  capacity: number;
  right?: ReactNode;
}) {
  const share = capacity > 0 ? Math.min(1, going / capacity) : 0;
  return (
    <View style={styles.places}>
      <View style={styles.placesRow}>
        <Text weight="semibold" tabular style={styles.grow}>{`${going} of ${capacity} going`}</Text>
        {right}
      </View>
      <View style={styles.track} importantForAccessibility="no-hide-descendants">
        <View style={[styles.fillBar, { width: `${share * 100}%` }]} />
      </View>
    </View>
  );
}

/** Asks before closing a screen with changes in it. */
export function LeaveSheet({
  visible,
  onKeep,
  onLeave,
  title = 'Leave without saving?',
  body = 'What you changed here will be lost.',
}: {
  visible: boolean;
  onKeep: () => void;
  onLeave: () => void;
  title?: string;
  body?: string;
}) {
  return (
    <AskSheet visible={visible} title={title} onClose={onKeep} testID="leave-sheet">
      <Text color="textMuted">{body}</Text>
      <Button label="Keep editing" variant="secondary" onPress={onKeep} testID="leave-keep" />
      <Button label="Leave" variant="destructive" onPress={onLeave} testID="leave-go" />
    </AskSheet>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  fill: {
    flex: 1,
  },
  content: {
    paddingBottom: space[8],
  },
  body: {
    paddingTop: space[3],
    gap: space[5],
  },
  bottom: {
    paddingTop: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  grow: {
    flexGrow: 1,
  },
  centre: {
    textAlign: 'center',
  },
  field: {
    gap: space[2],
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  input: {
    minHeight: buttonHeight.regular,
    paddingHorizontal: space[4] - 2,
    paddingVertical: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
    color: colors.text,
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    textAlignVertical: 'top',
    outlineWidth: 0,
  },
  oneLine: { textAlignVertical: 'center' },
  inputFocus: {
    borderColor: colors.text,
  },
  inputInvalid: {
    borderColor: colors.danger,
  },
  inputLocked: {
    opacity: 0.6,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  segments: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  segmentsStacked: {
    flexDirection: 'column',
  },
  segment: {
    flex: 1,
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.switchSegment,
    borderWidth: borderWidth.hairline,
    borderColor: 'transparent',
  },
  segmentStacked: {
    flex: 0,
    paddingVertical: space[1],
  },
  segmentOn: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: circle(22),
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: colors.text,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: circle(10),
    backgroundColor: colors.text,
  },
  cafes: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  cafe: {
    minHeight: buttonHeight.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  cafesRoomy: {
    paddingHorizontal: space[4],
  },
  cafeRoomy: {
    minHeight: 72,
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  when: {
    flexDirection: 'row',
    gap: space[2],
  },
  whenStacked: {
    flexDirection: 'column',
  },
  pickField: {
    flexGrow: 1,
    flexBasis: 0,
  },
  pickWide: {
    flexGrow: 1.25,
  },
  pick: {
    minHeight: buttonHeight.regular,
    paddingHorizontal: space[3],
    justifyContent: 'center',
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  list: {
    borderRadius: radii.inner,
  },
  choice: {
    minHeight: tapTarget.regular,
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  choiceRow: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  openRow: {
    minHeight: 52,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  openWords: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  openLabel: {
    flexShrink: 1,
    maxWidth: '62%',
  },
  openValue: {
    flex: 1,
    textAlign: 'right',
  },
  cafeField: {
    gap: space[1],
  },
  cafePicked: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cafeNone: {
    marginTop: space[1],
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
  cafeWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  notice: {
    paddingHorizontal: space[4] - 2,
    paddingVertical: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  places: {
    gap: space[3],
  },
  placesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  fillBar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.text,
  },
});
