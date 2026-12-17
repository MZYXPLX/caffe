// The card over the bottom of the map (canvas 3a to 3f, C1a to C1c): the café in focus, or what
// to do when nothing is open, or with Events on the events at the café in focus. Tapping the
// café's card raises its sheet to peek; swiping the card up goes straight to the full page.
import { CalendarDays, ChevronUp, Moon, SearchX, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import type { MapCafe, MapEvent } from '../../data';
import {
  eventDay,
  eventHours,
  focusMeta,
  focusNote,
  goingText,
  type Tone,
} from '../../lib/map/cafes';
import {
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
import { Button, CommunityMark, Cup, Heading, Icon, punchCounts, Text } from '../ui';

/** A swipe up this far on the café's card opens its full page. */
const SWIPE_OPEN = 40;

export type CardContent =
  | { kind: 'cafe'; cafe: MapCafe; now: number; place: number; count: number }
  | { kind: 'nothingOpen'; body: string }
  | { kind: 'empty' }
  | { kind: 'event'; cafe: MapCafe; event: MapEvent; today: Date }
  | { kind: 'events'; cafe: MapCafe; events: MapEvent[]; today: Date }
  | { kind: 'noEvents' };

export type MapCardProps = {
  content: CardContent;
  maxHeight: number;
  onLayout: (event: LayoutChangeEvent) => void;
  /** Tap on the café in focus: its sheet rises to peek. */
  onCafe: () => void;
  /** Swipe up on the café's card: its full page. */
  onCafePage: () => void;
  onShowClosed: () => void;
  onEvent: (event: MapEvent) => void;
  onAllEvents: () => void;
  onCommunities: () => void;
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
        contentContainerStyle={[styles.content, events ? styles.eventsGap : null]}
      >
        <Body {...props} />
      </ScrollView>
    </View>
  );
}

function Body({
  content,
  onCafe,
  onCafePage,
  onShowClosed,
  onEvent,
  onAllEvents,
  onCommunities,
}: MapCardProps) {
  switch (content.kind) {
    case 'cafe':
      return <CafeInFocus {...content} onCafe={onCafe} onCafePage={onCafePage} />;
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
    case 'noEvents':
      return (
        <Notice
          icon={CalendarDays}
          title="No events near you this week"
          body="Follow a community to hear first."
          action="Browse communities"
          onPress={onCommunities}
        />
      );
    case 'event':
      return <OneEvent {...content} onEvent={onEvent} />;
    case 'events':
      return <SeveralEvents {...content} onEvent={onEvent} onAll={onAllEvents} />;
  }
}

/** The café in focus: its name, walk, hours, place in the order and its line in its colour. */
function CafeInFocus({
  cafe,
  now,
  place,
  count,
  onCafe,
  onCafePage,
}: {
  cafe: MapCafe;
  now: number;
  place: number;
  count: number;
  onCafe: () => void;
  onCafePage: () => void;
}) {
  const meta = focusMeta(cafe, now, place, count);
  const note = focusNote(cafe);
  // The config is made once: Gesture Handler re-sends it to the phone whenever it changes, and
  // the card re-renders with each café that comes into focus.
  const page = useRef(onCafePage);
  useEffect(() => {
    page.current = onCafePage;
  });
  const swipeConfig = useMemo(() => {
    const open = () => page.current();
    return {
      testID: 'map-card-pan',
      activeOffsetY: [-8, 8] as [number, number],
      onDeactivate: (event: { translationY: number; velocityY: number }) => {
        'worklet';
        if (event.translationY < -SWIPE_OPEN || event.velocityY < -FLICK_SPEED) {
          scheduleOnRN(open);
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
        accessibilityLabel={`${cafe.name}, ${meta}, ${note.text}`}
        accessibilityHint="Shows the café. Swipe up for its full page."
        accessibilityActions={[
          { name: 'activate' },
          { name: 'openPage', label: 'Open the full page' },
        ]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'openPage') onCafePage();
          else onCafe();
        }}
        onPress={onCafe}
        style={styles.cafe}
      >
        <View style={styles.nameRow}>
          <Heading level="cafeName" style={styles.shrink} numberOfLines={2}>
            {cafe.name}
          </Heading>
          <Icon icon={ChevronUp} />
        </View>
        <Text variant="small" color="textMuted">
          {meta}
        </Text>
        <View style={styles.noteRow}>
          {cafe.punches !== null ? <Cups punches={cafe.punches} slots={cafe.slots} /> : null}
          <Text variant="label" weight="semibold" color={TONE[note.tone]} tabular>
            {note.text}
          </Text>
        </View>
      </Pressable>
    </GestureDetector>
  );
}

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
  cafe.walkMinutes === null ? cafe.name : `${cafe.name} · ${cafe.walkMinutes} min walk`;

/** One event at the café in focus (C1a): who, when, how full, and Going. */
function OneEvent({
  cafe,
  event,
  today,
  onEvent,
}: {
  cafe: MapCafe;
  event: MapEvent;
  today: Date;
  onEvent: (event: MapEvent) => void;
}) {
  const title = `${event.community.name} at ${cafe.shortName}`;
  const when = `${event.community.kind} · ${eventDay(event, today)} ${eventHours(event)}`;
  const share = Math.min(1, event.going / event.capacity);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${when}`}
        onPress={() => onEvent(event)}
        style={styles.eventHead}
      >
        <CommunityMark name={event.community.name} size="list" />
        <View style={styles.shrink}>
          <Heading level="section">{title}</Heading>
          <Text variant="small" color="textMuted" tabular>
            {when}
          </Text>
        </View>
      </Pressable>
      <View style={styles.spread}>
        <Text variant="small" tabular>{`${event.going} of ${event.capacity} going`}</Text>
        <Text variant="small" color="white" style={styles.right}>
          {where(cafe)}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${event.going} of ${event.capacity} places taken`}
        style={styles.bar}
      >
        <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      <Button label="Going" onPress={() => onEvent(event)} />
    </>
  );
}

/** Several events at the café in focus (C1b): the first two, then all of them. */
function SeveralEvents({
  cafe,
  events,
  today,
  onEvent,
  onAll,
}: {
  cafe: MapCafe;
  events: MapEvent[];
  today: Date;
  onEvent: (event: MapEvent) => void;
  onAll: () => void;
}) {
  const days = new Set(events.map((event) => eventDay(event, today)));
  const when = days.size === 1 ? [...days][0] : 'this week';
  return (
    <>
      <View>
        <Heading level="section">{`${events.length} events at ${cafe.name} ${when}`}</Heading>
        <Text variant="small" color="white">
          {where(cafe)}
        </Text>
      </View>
      {events.slice(0, 2).map((event) => (
        <Pressable
          key={event.id}
          accessibilityRole="button"
          accessibilityLabel={`${event.community.name}, ${event.community.kind}, ${eventHours(event)}, ${goingText(event)}`}
          onPress={() => onEvent(event)}
          style={styles.eventRow}
        >
          <CommunityMark name={event.community.name} size="list" />
          <View style={styles.shrink}>
            <Text weight="semibold">{event.community.name}</Text>
            <Text variant="small" color="textMuted" tabular>
              {`${event.community.kind} · ${eventHours(event)}`}
            </Text>
          </View>
          <Text variant="small" tabular>
            {goingText(event)}
          </Text>
        </Pressable>
      ))}
      {events.length > 2 ? (
        <Button
          label={`Show all ${events.length} events`}
          onPress={onAll}
          variant="secondary"
          size="compact"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.cardGap,
    paddingTop: 10,
    paddingHorizontal: space[5],
    paddingBottom: 18,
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
  content: {
    gap: 6,
  },
  eventsGap: {
    gap: space[3],
    paddingTop: space[3],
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

/** The card never takes more than this share of the map. */
export const cardMaxHeight = (mapHeight: number) => Math.round(mapHeight * explore.cardMaxShare);
