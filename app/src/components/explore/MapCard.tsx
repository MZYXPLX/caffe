// The box over the bottom of the map (5.1 to 5.15): the café in focus, or what
// to do when nothing is open, or with Events on the events at the café in focus. Tapping the
// café's card raises its sheet to peek; swiping the card up goes straight to the full page.
import {
  CalendarDays,
  ChevronRight,
  ChevronUp,
  Moon,
  SearchX,
  WalletCards,
  type LucideIcon,
} from 'lucide-react-native';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { useCommunitiesTab, type MapCafe, type MapEvent } from '../../data';
import { hangoutOf, type AtCafe } from '../../lib/beingHere';
import {
  eventDay,
  eventHours,
  eventListWhen,
  focusMeta,
  focusNote,
  focusOffer,
  goingText,
  knownPunches,
  rewardReady,
  timeOfDay,
  walkText,
  type Tone,
} from '../../lib/map/cafes';
import { FRONT_HIGHEST, FRONT_HIGHEST_LARGE, FRONT_OVER_SHEET } from '../../lib/map/scroll';
import {
  borderWidth,
  colors,
  explore,
  punchCup,
  radii,
  sheet,
  sheetShadow,
  space,
  tapTarget,
} from '../../theme';
import { FLICK_SPEED } from '../../theme/motion';
import { HereNote, spokenHere } from '../cafe/BeingHere';
import { HANGOUT_FROM_MAP } from '../../lib/startingHangout';
import {
  Button,
  CommunityMark,
  Cup,
  Heading,
  Icon,
  NotYet,
  PartsText,
  punchCounts,
  Text,
} from '../ui';
import { EventAction, EventLine, type EventButtonState } from '../ui/EventButton';
import { useLargeText } from '../ui/textScale';

/** A swipe up this far on the café's card opens its full page. */
const SWIPE_OPEN = 40;

export type CardContent =
  | { kind: 'cafe'; cafe: MapCafe; now: number; place: number; count: number; at: AtCafe }
  | { kind: 'nothingOpen'; body: string }
  | { kind: 'empty' }
  | { kind: 'noCards' }
  | { kind: 'event'; cafe: MapCafe; event: MapEvent; today: Date }
  | { kind: 'events'; cafe: MapCafe; events: MapEvent[]; today: Date }
  /** `follow`: whether a community can be followed, to hear of its events. */
  | { kind: 'noEvents'; follow: boolean };

export type MapCardProps = {
  content: CardContent;
  maxHeight: number;
  onLayout: (event: LayoutChangeEvent) => void;
  /** Tap on the café in focus: its sheet rises to peek. */
  onCafe: () => void;
  /** Swipe up on the café's card: its full page. */
  /** Told how fast the swipe went, in points a second. */
  onCafePage: (speed?: number) => void;
  /** The next café (1) or the one before (-1), for a screen reader. */
  onStep: (by: 1 | -1) => void;
  onShowClosed: () => void;
  onEvent: (event: MapEvent) => void;
  onCommunities: () => void;
  /** No cards yet with My cards on: 10.2 in Wallet. */
  onNoCards: () => void;
};

const TONE: Record<Tone, 'pink' | 'cyan' | 'white'> = {
  pink: 'pink',
  cyan: 'cyan',
  white: 'white',
};

export function MapCard(props: MapCardProps) {
  const { content, maxHeight, onLayout } = props;
  const events =
    content.kind === 'event' || content.kind === 'events' || content.kind === 'noEvents';
  const label = content.kind === 'cafe' ? 'Café in focus' : events ? 'Events' : 'Nothing to show';
  // With large text the card scrolls instead (5.11).
  const tight = !useLargeText() && content.kind === 'event' && maxHeight < EVENT_CARD;
  return (
    <View
      testID="map-card"
      accessibilityLabel={label}
      style={[styles.card, { maxHeight }]}
      onLayout={onLayout}
    >
      <View style={[styles.handle, events ? null : styles.handleGap]} />
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          events ? styles.eventsGap : null,
          tight ? styles.tight : null,
        ]}
      >
        <Body {...props} tight={tight} />
      </ScrollView>
    </View>
  );
}

function Body({
  content,
  onCafe,
  onCafePage,
  onStep,
  onShowClosed,
  onEvent,
  onCommunities,
  onNoCards,
  tight,
}: MapCardProps & { tight: boolean }) {
  switch (content.kind) {
    case 'cafe':
      return <CafeInFocus {...content} onCafe={onCafe} onCafePage={onCafePage} onStep={onStep} />;
    case 'nothingOpen':
      return (
        <Notice
          icon={Moon}
          title="Nothing is open nearby"
          body={content.body}
          action="Show closed cafés too"
          onPress={onShowClosed}
        />
      );
    case 'empty':
      return (
        <Notice
          icon={SearchX}
          title="No cafés to show"
          body="No café here matches these filters. Turn one off to see more."
        />
      );
    case 'noCards':
      return (
        <Notice
          icon={WalletCards}
          title="No cards yet"
          body="A café gives you a punch card with your first drink. Your cards show here once you have one."
          action="See how cards work"
          onPress={onNoCards}
        />
      );
    case 'noEvents':
      return (
        <Notice
          icon={CalendarDays}
          title="No events this week"
          body={`Nothing is planned at a café near you. ${
            content.follow
              ? 'Follow a community and you hear when it plans one.'
              : 'New ones show here.'
          }`}
          action="See communities"
          onPress={onCommunities}
        />
      );
    case 'event':
      return <OneEvent {...content} tight={tight} onEvent={onEvent} />;
    case 'events':
      return <SeveralEvents {...content} onEvent={onEvent} />;
  }
}

const STEP_ACTIONS = [
  { name: 'activate' },
  { name: 'openPage', label: 'Open the full page' },
  { name: 'next', label: 'Next café' },
  { name: 'previous', label: 'Previous café' },
];

/**
 * The café in focus: its name, its walk, hours and place in the order, its line in its colour, and what
 * its punch card gives while the person has none (5.14). With large text it leaves out its place in the
 * order, which is still spoken, the arrow and the offer (5.11).
 */
function CafeInFocus({
  cafe,
  now,
  place,
  count,
  at,
  onCafe: onSheet,
  onCafePage,
  onStep,
}: {
  cafe: MapCafe;
  now: number;
  place: number;
  count: number;
  /** Who is there: a line of its own under the name (5.16, 9.10). */
  at: AtCafe;
  onCafe: () => void;
  /** Told how fast the swipe went, in points a second. */
  onCafePage: (speed?: number) => void;
  onStep: (by: 1 | -1) => void;
}) {
  const router = useRouter();
  const large = useLargeText();
  const here = at.mine !== null;
  // With their own hangout on, the box is the way to it (21.29); the café itself still raises its sheet.
  const hangout = hangoutOf(at) !== null;
  const onCafe = hangout ? () => router.push(HANGOUT_FROM_MAP as Href) : onSheet;
  const meta = focusMeta(cafe, now, place, count, large, here);
  const note = focusNote(cafe);
  const offer = focusOffer(cafe);
  const spoken = [
    cafe.name,
    spokenHere(at),
    ...focusMeta(cafe, now, place, count, false, here),
    note?.text,
    offer,
  ]
    .filter(Boolean)
    .join(', ');
  const punches = knownPunches(cafe);
  // The config is made once: Gesture Handler re-sends it to the phone whenever it changes, and
  // the card re-renders with each café that comes into focus.
  const page = useRef(onCafePage);
  useEffect(() => {
    page.current = onCafePage;
  });
  const swipeConfig = useMemo(() => {
    const open = (speed: number) => page.current(speed);
    return {
      testID: 'map-card-pan',
      activeOffsetY: [-8, 8] as [number, number],
      onDeactivate: (event: { translationY: number; velocityY: number }) => {
        'worklet';
        if (event.translationY < -SWIPE_OPEN || event.velocityY < -FLICK_SPEED) {
          scheduleOnRN(open, event.velocityY);
        }
      },
    };
  }, []);
  const swipe = usePanGesture(swipeConfig);
  return (
    <GestureDetector gesture={swipe}>
      <Pressable
        testID="map-card-cafe"
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={`${hangout ? 'Opens your hangout' : 'Shows the café'}. Swipe up for its full page.`}
        accessibilityActions={STEP_ACTIONS}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'openPage') onCafePage();
          else if (actionName === 'next') onStep(1);
          else if (actionName === 'previous') onStep(-1);
          else onCafe();
        }}
        onPress={onCafe}
        style={styles.cafe}
      >
        <View style={styles.nameRow}>
          <Heading level="cafeName" style={styles.shrink} numberOfLines={2}>
            {cafe.name}
          </Heading>
          {large ? null : <Icon icon={ChevronUp} />}
        </View>
        <HereNote at={at} />
        {meta.map((words) => (
          <Text key={words} variant="small" color="textMuted" tabular>
            {words}
          </Text>
        ))}
        {note ? (
          <View style={styles.noteRow}>
            {punches !== null && cafe.slots !== null && !rewardReady(cafe) ? (
              <Cups punches={punches} slots={cafe.slots} />
            ) : null}
            {/* Where they are, the line that says so is the strong one (9.10, 21.29). */}
            {at.mine && note.tone === 'white' ? (
              <Text variant="small" color="textMuted" tabular>
                {note.text}
              </Text>
            ) : (
              <Text variant="label" weight="semibold" color={TONE[note.tone]} tabular>
                {note.text}
              </Text>
            )}
          </View>
        ) : null}
        {offer && !large ? <Text variant="small">{offer}</Text> : null}
      </Pressable>
    </GestureDetector>
  );
}

const COUNT_WORDS = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];
/** "Three events", as the board writes it; figures past ten. */
const countWord = (n: number) => COUNT_WORDS[n] ?? String(n);

/** The customer's card here as 14px cups, before the line that says how close the reward is. */
function Cups({ punches, slots }: { punches: number; slots: number }) {
  const { have, total } = punchCounts(punches, slots);
  return (
    <View
      testID="map-card-cups"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.cups}
    >
      {Array.from({ length: total }, (_, i) => (
        <Cup
          key={i}
          size={punchCup.mini}
          color={i < have ? colors.pink : i === have ? colors.text : colors.textMuted}
          full={i >= have}
        />
      ))}
    </View>
  );
}

function Notice({
  icon,
  title,
  body,
  action,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <>
      <View style={styles.title}>
        <Icon icon={icon} color="textMuted" />
        <Heading level="section" style={styles.shrink}>
          {title}
        </Heading>
      </View>
      <Text variant="small" color="textMuted">
        {body}
      </Text>
      {action && onPress ? (
        <View style={styles.action}>
          <Button label={action} onPress={onPress} variant="secondary" size="compact" />
        </View>
      ) : null}
    </>
  );
}

const where = (cafe: MapCafe) =>
  [cafe.name, walkText(cafe.walkMinutes)].filter(Boolean).join(' · ');

/** Where the person stands with it already; null before that. */
function yourPlace({ mine }: MapEvent): EventButtonState | null {
  switch (mine?.status) {
    case 'going':
      return { kind: 'going' };
    case 'held':
      return { kind: 'pay', deadline: null };
    case 'waitlist':
      return { kind: 'waitlisted', position: mine.position };
    case 'pending':
      return { kind: 'requested' };
    case 'declined':
      return { kind: 'declined' };
    default:
      return null;
  }
}

/** What the card's button says before that; the event's page does it, where a price would be read first. */
function mapButton(event: MapEvent, going: number): EventButtonState {
  const { capacity, placesLeft = capacity - going } = event;
  if (event.walkInOpen && placesLeft) {
    return { kind: 'walkIn', placesLeft, until: timeOfDay(event.ends) };
  }
  if (event.approval) return { kind: 'approval' };
  return placesLeft === 0 ? { kind: 'full', capacity } : { kind: 'open' };
}

/** One event at the café in focus (C1a): who, when, how full, and Going. */
function OneEvent({
  cafe,
  event,
  today,
  tight,
  onEvent,
}: {
  cafe: MapCafe;
  event: MapEvent;
  today: Date;
  /** On a short map: closer, without the bar, and your place where the count stands. */
  tight: boolean;
  onEvent: (event: MapEvent) => void;
}) {
  const title = `${event.community.name} at ${cafe.shortName}`;
  const when = `${event.community.kind} · ${eventDay(event, today)} ${eventHours(event)}`;
  const { going, capacity } = event;
  const place = yourPlace(event);
  // With large text the café is in the title and the way there on the event's page. There, and on a
  // short map, who has a place reads that in place of this line, so that the button stays in view.
  const large = useLargeText();
  // Whoever runs it takes no place at it: they manage it from its page.
  const tab = useCommunitiesTab();
  const hosts =
    tab.status === 'ready' &&
    tab.data?.managed?.some(({ community }) => community.id === event.community.id) === true;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${when}`}
        onPress={() => onEvent(event)}
        hitSlop={space[1]}
        style={styles.eventHead}
      >
        <CommunityMark id={event.community.id} name={event.community.name} size="list" />
        <View style={styles.shrink}>
          <Heading level="section">{title}</Heading>
          <PartsText beside={110} variant="small" color="textMuted" tabular>
            {when}
          </PartsText>
        </View>
      </Pressable>
      {(large || tight) && place ? null : (
        <View style={styles.spread}>
          {going === null ? (
            <NotYet width={110} height={20} />
          ) : (
            <Text variant="small" tabular>{`${going} of ${capacity} going`}</Text>
          )}
          {large ? null : (
            <Text variant="small" color="white" style={styles.right}>
              {where(cafe)}
            </Text>
          )}
        </View>
      )}
      {going === null ? (
        // A kept copy cannot say whether there is room: no Going and no Join waitlist yet.
        <>
          <View style={styles.bar} />
          <NotYet width="100%" height={tapTarget.regular} style={styles.noButton} />
        </>
      ) : (
        <>
          {tight || (large && place) ? null : (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${going} of ${capacity} places taken`}
              style={styles.bar}
            >
              <View
                style={[
                  styles.barFill,
                  { width: `${Math.round(Math.min(1, going / capacity) * 100)}%` },
                ]}
              />
            </View>
          )}
          {/* Going, or Join the waitlist when it is full (12.7). */}
          {place ? <EventLine state={place} /> : null}
          {place || hosts ? (
            <Button
              variant="secondary"
              size="compact"
              label="See the event"
              onPress={() => onEvent(event)}
              testID="map-card-see-event"
            />
          ) : (
            <EventAction
              state={mapButton(event, going)}
              size={tight ? 'compact' : 'regular'}
              onPress={() => onEvent(event)}
            />
          )}
        </>
      )}
    </>
  );
}

/** Several events at the café in focus (C1b): the first two, then all of them. */
function SeveralEvents({
  cafe,
  events,
  today,
  onEvent,
}: {
  cafe: MapCafe;
  events: MapEvent[];
  today: Date;
  onEvent: (event: MapEvent) => void;
}) {
  const tonight = events.every((event) => event.day === 0);
  // With large text the going count joins the name and time, so the name keeps its width.
  const large = useLargeText();
  return (
    <>
      <View style={styles.severalHead}>
        <Heading level="section">{`${countWord(events.length)} events at ${cafe.name}`}</Heading>
        <Text variant="small" color="textMuted">
          {[walkText(cafe.walkMinutes), tonight ? 'tonight' : 'this week']
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {/* Soonest first; more than four scroll inside the card (5.7). */}
      <View>
        {events.map((event, k) => {
          const when = eventListWhen(event, today);
          const going = goingText(event);
          const count =
            going === null ? (
              <NotYet width={56} height={16} />
            ) : (
              <Text variant="small" tabular>
                {going}
              </Text>
            );
          return (
            <Pressable
              key={event.id}
              testID={`map-card-event-${event.id}`}
              accessibilityRole="button"
              accessibilityLabel={[event.community.name, when, going].filter(Boolean).join(', ')}
              accessibilityHint="Opens the event"
              onPress={() => onEvent(event)}
              style={[
                styles.listRow,
                large ? styles.listRowLarge : null,
                k > 0 ? styles.listRule : null,
              ]}
            >
              <CommunityMark id={event.community.id} name={event.community.name} size="list" />
              <View style={styles.shrink}>
                <Text weight="semibold">{event.community.name}</Text>
                <PartsText
                  beside={110}
                  variant="small"
                  color={event.day === 0 ? 'text' : 'textMuted'}
                  tabular
                >
                  {when}
                </PartsText>
                {large ? count : null}
              </View>
              {large ? null : count}
              <Icon icon={ChevronRight} size="detail" color="textMuted" />
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

export const styles = StyleSheet.create({
  noButton: {
    borderRadius: radii.button,
  },
  card: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.cardGap,
    paddingTop: 10,
    paddingHorizontal: space[5],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handle: {
    alignSelf: 'center',
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  handleGap: {
    marginBottom: space[2],
  },
  // The room under the words scrolls with them: a box at its tallest cuts nothing that would fit.
  content: {
    gap: 6,
    paddingBottom: 18,
  },
  eventsGap: {
    gap: space[3],
    paddingTop: space[3],
  },
  tight: {
    gap: 6,
    paddingTop: 2,
    paddingBottom: 14,
  },
  cafe: {
    gap: 6,
  },
  noteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: space[1],
  },
  cups: {
    flexDirection: 'row',
    gap: punchCup.miniGap,
  },
  nameRow: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  shrink: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  action: {
    marginTop: space[1],
  },
  eventHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  severalHead: {
    gap: 2,
  },
  listRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  listRowLarge: {
    alignItems: 'flex-start',
    paddingVertical: space[2],
  },
  listRule: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  eventRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space[3],
  },
  right: {
    flexShrink: 1,
    textAlign: 'right',
  },
  bar: {
    height: 4,
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.text,
  },
});

/** What an event's card needs as board 5.6 draws it, with a title of two lines or a place of your own. */
const EVENT_CARD = 236;

/**
 * With large text the card may take up to this much of the map: shorten the map, never the text
 * (5.11). It still leaves the front café and its label clear above it, the café just over it.
 */
export const LARGE_TEXT_CARD_SHARE = 0.72;

/** Under the banner on a short map, the card keeps this much with large text: the café's name. */
export const LARGE_TEXT_CARD_LEAST = 160;

/**
 * The card never takes more than this share of the map. `bannerEnd` is how far down the map
 * "Location is off" reaches (5.9): with large text the two share the height, and the card, which
 * scrolls, stays clear of the banner, which does not.
 */
export function cardMaxHeight(mapHeight: number, largeText = false, bannerEnd = 0): number {
  const under = Math.max(0, mapHeight - bannerEnd);
  const most = (height: number) => {
    const usual = Math.round(height * explore.cardMaxShare);
    // On a short map the box gives way first: the café in front stands clear above it.
    if (!largeText) return Math.min(usual, Math.max(0, height - FRONT_HIGHEST - explore.cardGap));
    const clear = height - FRONT_HIGHEST_LARGE - FRONT_OVER_SHEET;
    return Math.max(usual, Math.min(Math.round(height * LARGE_TEXT_CARD_SHARE), clear));
  };
  if (bannerEnd <= 0) return most(mapHeight);
  const wanted = largeText ? Math.max(most(under), LARGE_TEXT_CARD_LEAST) : most(mapHeight);
  return Math.max(0, Math.min(wanted, under - explore.cardGap - space[2]));
}
