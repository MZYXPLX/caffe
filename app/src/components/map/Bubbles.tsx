// The bubbles of friends at a café (5.16), and the person's own (9.5, 9.6). They stand in the row of their
// café, so they move with the map and never redraw as it moves. A tap on one is a tap on the café.
import { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { DoorPeople } from '../../lib/beingHere';
import { BUBBLE, type BubblePlace } from '../../lib/map/bubbles';
import { asideAmount, rowGround } from '../../lib/map/scroll';
import { fadeTo } from '../../lib/motion';
import { colors } from '../../theme';
import { Text } from '../ui';
import { CountFace, FriendFace, Round } from './FriendFace';

/** A round with its point under it, in the bubble's own box. */
export const BUBBLE_SHAPE = 'M10 33.3A17.25 17.25 0 1 1 26 33.3L18 42.5Z';
/** The dark edge that keeps a bubble apart from the lights behind it. */
const EDGE = 2;
/** 9.5: what friends would see, before the answer. */
const ASKED = { fill: 0.55, line: 0.75, width: 1.5, words: 0.85 };

/** One object while they stay beside the door, so it is never resent. */
const STILL = [{ translateX: 0 }];

/** How many bubbles there are: the person's, then a friend or how many more. */
export const bubbleCount = ({ you, friend, more }: DoorPeople): 1 | 2 =>
  Number(you !== null) + Number(friend !== null) + Number(more > 0) > 1 ? 2 : 1;

export const Bubbles = memo(function Bubbles({
  people,
  place,
  boxGround,
  buttons,
  front,
  slot,
  pos,
  testID,
}: {
  people: DoorPeople;
  place: BubblePlace;
  /** How far down the row's box the café stands. */
  boxGround: number;
  /** The top of the two buttons on the map; the row's own place, and the map's. */
  buttons: number;
  front: SharedValue<number>;
  slot: SharedValue<number>;
  pos: SharedValue<number>;
  testID: string;
}) {
  const { you, friend, more } = people;
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(fadeTo(1));
  }, [shown]);
  const { aside } = place;
  const look = useAnimatedStyle(() => {
    if (aside === 0) return { opacity: shown.value, transform: STILL };
    const top = rowGround(front.value, slot.value, pos.value) + BUBBLE.top;
    const amount = asideAmount(top, BUBBLE.height, buttons);
    return { opacity: shown.value, transform: [{ translateX: aside * amount }] };
  });
  const faces = [
    you ? <You key="you" asking={you === 'asking'} /> : null,
    friend ? (
      <Bubble key="friend">
        <FriendFace friend={friend} size="map" />
      </Bubble>
    ) : null,
    more > 0 ? (
      <Bubble key="more">
        <CountFace more={more} size="map" />
      </Bubble>
    ) : null,
  ].filter((face) => face !== null);
  const two = faces.length > 1;
  const at = (i: number) => (two && (i === 1) !== place.mirrored ? BUBBLE.next : 0);
  return (
    <Animated.View
      testID={testID}
      // The café's own button says who is there.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        styles.box,
        { left: place.left, top: boxGround + BUBBLE.top - place.up, width: place.wide },
        look,
      ]}
    >
      {/* The first stands in front of the second. */}
      {faces
        .map((face, i) => (
          <View key={face.key} style={[styles.bubble, { left: at(i) }]}>
            {face}
          </View>
        ))
        .reverse()}
    </Animated.View>
  );
});

function You({ asking }: { asking: boolean }) {
  const word = (
    <Text
      variant="label"
      weight="semibold"
      color={asking ? 'text' : 'onNeon'}
      maxFontSizeMultiplier={1}
      style={asking ? styles.asked : undefined}
    >
      You
    </Text>
  );
  if (!asking) {
    return (
      <Bubble>
        <Round size="map">{word}</Round>
      </Bubble>
    );
  }
  return (
    <>
      <Shape>
        <Path
          d={BUBBLE_SHAPE}
          fill={colors.bg}
          fillOpacity={ASKED.fill}
          stroke={colors.text}
          strokeOpacity={ASKED.line}
          strokeWidth={ASKED.width}
          strokeLinejoin="round"
        />
      </Shape>
      <View style={styles.inside}>{word}</View>
    </>
  );
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <>
      <Shape>
        <Path
          d={BUBBLE_SHAPE}
          fill={colors.bg}
          stroke={colors.bg}
          strokeWidth={2 * EDGE}
          strokeLinejoin="round"
        />
        <Path d={BUBBLE_SHAPE} fill={colors.text} />
      </Shape>
      {children}
    </>
  );
}

const Shape = ({ children }: { children: ReactNode }) => (
  <Svg
    width={BUBBLE.width + 2 * EDGE}
    height={BUBBLE.height + 2 * EDGE}
    viewBox={`${-EDGE} ${-EDGE} ${BUBBLE.width + 2 * EDGE} ${BUBBLE.height + 2 * EDGE}`}
    style={styles.shape}
  >
    {children}
  </Svg>
);

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    height: BUBBLE.height,
  },
  bubble: {
    position: 'absolute',
    top: 0,
    width: BUBBLE.width,
    height: BUBBLE.height,
  },
  shape: {
    position: 'absolute',
    left: -EDGE,
    top: -EDGE,
  },
  inside: {
    width: BUBBLE.width,
    height: BUBBLE.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  asked: {
    opacity: ASKED.words,
  },
});
