// The bubbles of friends at a café (5.16), and the person's own (9.5, 9.6). They stand in the row of their
// café, so they move with the map and never redraw as it moves. A tap on one is a tap on the café.
import { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { DoorPeople } from '../../lib/beingHere';
import { BUBBLE, type BubblePlace } from '../../lib/map/bubbles';
import { asideAmount, rowGround } from '../../lib/map/scroll';
import { fadeTo } from '../../lib/motion';
import { colors } from '../../theme';
import { Text } from '../ui';
import { CountFace, FriendFace, Round, type FaceSize } from './FriendFace';

/** A round with its point under it, in the bubble's own box. */
export const BUBBLE_SHAPE = 'M10 33.3A17.25 17.25 0 1 1 26 33.3L18 42.5Z';
/** The second one has no point: only the first stands at the door. */
const ROUND_SHAPE = 'M0.75 18A17.25 17.25 0 1 1 35.25 18A17.25 17.25 0 1 1 0.75 18Z';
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
  map,
  testID,
}: {
  people: DoorPeople;
  place: BubblePlace;
  /** How far down the row's box the café stands. */
  boxGround: number;
  /** The top of the two buttons on the map; the row's own place, and the map's. */
  buttons: number;
  front: DerivedValue<number>;
  slot: SharedValue<number>;
  pos: SharedValue<number>;
  /** For the café in focus: past 1 its bubbles are the full page's, on their way there. */
  map?: DerivedValue<number>;
  testID: string;
}) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(fadeTo(1));
  }, [shown]);
  const { aside } = place;
  const look = useAnimatedStyle(() => {
    const opacity = map && map.value > 1 ? 0 : shown.value;
    if (aside === 0) return { opacity, transform: STILL };
    const top = rowGround(front.value, slot.value, pos.value) + BUBBLE.top;
    const amount = asideAmount(top, BUBBLE.height, buttons);
    return { opacity, transform: [{ translateX: aside * amount }] };
  });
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
      <DoorBubbles people={people} mirrored={place.mirrored} />
    </Animated.View>
  );
});

/** Home draws its café larger than the map does, and the bubbles with it. */
const LARGER: Record<BubbleSize, number> = { map: 1, scene: 1.25 };
type BubbleSize = Exclude<FaceSize, 'line'>;

/** One or two bubbles side by side, as on the map and beside the café on its page (8.22). */
export function DoorBubbles({
  people: { you, friend, more },
  mirrored = false,
  size = 'map',
}: {
  people: DoorPeople;
  mirrored?: boolean;
  size?: BubbleSize;
}) {
  const by = LARGER[size];
  const faces: ((point: boolean) => ReactNode)[] = [];
  if (you) faces.push(() => <You asking={you === 'asking'} size={size} />);
  if (friend) {
    faces.push((point) => (
      <Bubble point={point} size={size}>
        <FriendFace friend={friend} size={size} />
      </Bubble>
    ));
  }
  if (more > 0) {
    faces.push((point) => (
      <Bubble point={point} size={size}>
        <CountFace more={more} size={size} />
      </Bubble>
    ));
  }
  const at = (i: number) => (faces.length > 1 && (i === 1) !== mirrored ? BUBBLE.next * by : 0);
  // The first stands in front of the second.
  return faces
    .map((face, i) => (
      <View
        key={i}
        style={[
          styles.bubble,
          { left: at(i), width: BUBBLE.width * by, height: BUBBLE.height * by },
        ]}
      >
        {face(i === 0)}
      </View>
    ))
    .reverse();
}

function You({ asking, size }: { asking: boolean; size: BubbleSize }) {
  const word = (
    <Text
      variant={size === 'map' ? 'label' : 'body'}
      weight="semibold"
      color={asking ? 'text' : 'onNeon'}
      allowFontScaling={false}
      style={asking ? styles.asked : undefined}
    >
      You
    </Text>
  );
  const by = LARGER[size];
  if (!asking) {
    return (
      <Bubble size={size}>
        <Round size={size}>{word}</Round>
      </Bubble>
    );
  }
  return (
    <>
      <Shape size={size}>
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
      <View style={[styles.inside, { width: BUBBLE.width * by, height: BUBBLE.width * by }]}>
        {word}
      </View>
    </>
  );
}

function Bubble({
  point = true,
  size,
  children,
}: {
  point?: boolean;
  size: BubbleSize;
  children: ReactNode;
}) {
  const shape = point ? BUBBLE_SHAPE : ROUND_SHAPE;
  return (
    <>
      <Shape size={size}>
        <Path
          d={shape}
          fill={colors.bg}
          stroke={colors.bg}
          strokeWidth={2 * EDGE}
          strokeLinejoin="round"
        />
        <Path d={shape} fill={colors.text} />
      </Shape>
      {children}
    </>
  );
}

export const Shape = ({ size, children }: { size: BubbleSize; children: ReactNode }) => (
  <Svg
    width={(BUBBLE.width + 2 * EDGE) * LARGER[size]}
    height={(BUBBLE.height + 2 * EDGE) * LARGER[size]}
    viewBox={`${-EDGE} ${-EDGE} ${BUBBLE.width + 2 * EDGE} ${BUBBLE.height + 2 * EDGE}`}
    style={[styles.shape, { left: -EDGE * LARGER[size], top: -EDGE * LARGER[size] }]}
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
  },
  shape: {
    position: 'absolute',
  },
  inside: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  asked: {
    opacity: ASKED.words,
  },
});
