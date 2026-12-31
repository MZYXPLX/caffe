// The host has scanned your ticket (11.2): the café at night with the community's mark over it, and you at its
// door. It takes the place of the code by itself. Only the scan is news: opened again, it stands there at once.
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import type { Ticket } from '../../data';
import { haptics } from '../../lib/haptics';
import { BUBBLE } from '../../lib/map/bubbles';
import { fadeTo, springTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { duration, moments } from '../../theme';
import { eventScene } from '../communities/EventStreet';
import { SceneFrame } from '../hangouts/SceneFrame';
import { DoorBubbles } from '../map/Bubbles';
import { PeopleTop } from '../people/parts';
import { Heading, Text } from '../ui';
import { untilLine } from './words';

/** The board has the café a little lower than the other scenes do, and the words under it. */
const SCENE = { ground: 400, under: 168 };
/** From where the café stands to the bubble at its door, and how wide that is. */
const DOOR = { side: 51, top: -44, size: 54 };
/** `DoorBubbles` draws one this wide. */
const DRAWN = BUBBLE.width * 1.25;

export function TicketInView({
  event,
  news = false,
  onClose,
}: {
  event: Extract<Ticket, { state: 'in' }>['event'];
  /** The ticket was on the screen until now: one buzz, and it is read out. */
  news?: boolean;
  onClose: () => void;
}) {
  const where = `${event.community.name} at ${event.cafe.name}`;
  const arrives = useArrival(news);
  const settle = useAnimatedStyle(() => ({ opacity: Math.min(1, arrives.value) }));
  const said = `You're in. ${where}`;
  useEffect(() => {
    if (!news) return;
    haptics.success();
    AccessibilityInfo.announceForAccessibility(said);
    // Once: what is news is so when it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { draw } = eventScene({
    cafe: event.cafe,
    community: event.community,
    atDoor: (scale) => <You scale={scale} news={news} />,
  });
  return (
    <Animated.View style={[styles.screen, settle]} testID="ticket-in">
      <SceneFrame
        testID="ticket-in-scene"
        scene={{ draw, ...SCENE }}
        top={<PeopleTop close onBack={onClose} />}
        foot={null}
      >
        <Heading level="headline" accessibilityRole="header" style={styles.middle}>
          {"You're in"}
        </Heading>
        <Text weight="semibold" style={styles.middle}>
          {where}
        </Text>
        <Text variant="small" color="textMuted" tabular style={styles.middle}>
          {untilLine(event)}
        </Text>
      </SceneFrame>
    </Animated.View>
  );
}

/** From 0 to 1 as it comes, or there from the start. */
function useArrival(news: boolean) {
  const value = useSharedValue(news ? 0 : 1);
  useEffect(() => {
    if (news) value.set(fadeTo(1));
  }, [news, value]);
  return value;
}

/** Your bubble comes to the door once the café is there; with less motion it only fades in. */
function You({ scale, news }: { scale: number; news: boolean }) {
  const reduced = useReduceMotion();
  const value = useSharedValue(news ? 0 : 1);
  useEffect(() => {
    if (!news || reduced === null) return;
    if (reduced) {
      value.set(fadeTo(1));
      return;
    }
    const later = setTimeout(() => value.set(springTo(1, 'snap')), duration.fast);
    return () => clearTimeout(later);
  }, [news, reduced, value]);
  const grows = reduced === false;
  const look = useAnimatedStyle(() => ({
    opacity: Math.min(1, value.value),
    transform: [
      { scale: grows ? interpolate(value.value, [0, 1], [moments.sparkleFromScale, 1]) : 1 },
    ],
  }));
  return (
    <View
      style={[
        styles.bubble,
        {
          left: DOOR.side * scale,
          top: DOOR.top * scale,
          transform: [{ scale: (DOOR.size / DRAWN) * scale }],
        },
      ]}
    >
      <Animated.View style={[styles.point, look]} testID="ticket-in-you">
        <DoorBubbles people={{ you: 'seen', friend: null, more: 0, spoken: null }} size="scene" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  middle: { textAlign: 'center' },
  bubble: { position: 'absolute', transformOrigin: 'left top' },
  // It grows from where it points.
  point: { transformOrigin: 'bottom' },
});
