// The picture of a hangout (21.27 to 21.31 and their neighbours): one café in its light on the night
// street, or the street alone where a person may not know the café, with the bubbles of one or two people.
// It is drawn behind the whole screen; the words and the buttons stand on it. Decorative: they say it all.
import { useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { Path } from 'react-native-svg';

import { letterOf } from '../../../lib/beingHere';
import { cafeIconHeight, type CafeTone } from '../../../lib/cafeIcon';
import { BUBBLE } from '../../../lib/map/bubbles';
import { settleTo } from '../../../lib/motion';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { colors } from '../../../theme';
import { CafeOnGround } from '../../cafe/CafeHero';
import { Appears, type SceneCafe } from '../../home/HomeScene';
import { BUBBLE_SHAPE, DoorBubbles, Shape } from '../../map/Bubbles';
import { StreetCanvasLoader } from '../../map/StreetCanvasLoader';
import { fadedAtTop } from '../../map/streets/fade';
import { sheetMap } from '../../map/streets/sheetMap';
import type { StreetScene } from '../../map/streets/types';
import { Picture, Text } from '../../ui';

/**
 * The boards, 390 wide: how much larger than on the map, how far down the café stands on a screen of 844,
 * and from there to the first line of the words.
 */
export const HANGOUT_SCENE = { zoom: 1.9, ground: 372, words: 144 } as const;
/** The street of board 3.11, where the café in focus stands. */
const GROUND = { x: 147, y: 242 };
const ICON = 96;
/** Over the point where the café stands, with room for its steam: a lower scene is drawn smaller. */
const TALL = 190;

/** From where the café stands to a bubble, and from one bubble to the next. */
const DOOR = { side: 51, top: -44, size: 54, next: 62 };
/** Without a café the bubbles are what there is to see. */
const STREET = { top: -72, size: 72, next: 80 };
/** `DoorBubbles` draws a bubble this wide. */
const DRAWN = BUBBLE.width * 1.25;

const LOOKS = {
  coming: { fill: 0.92, line: 1, width: 2, inside: 1 },
  asking: { fill: 0.75, line: 0.6, width: 1.5, inside: 0.85 },
} as const;

/** `here` is at the café; `coming` was accepted, or will be there on the day; `asking` waits for an answer. */
export type SceneBubble = {
  /** Null for the person who looks: "You". */
  name: string | null;
  photo?: string | null;
  look: 'here' | keyof typeof LOOKS;
  /** Stands for this many people: "+3" in place of a face. */
  count?: number;
};

export type HangoutSceneProps = {
  /** Null: the street alone. */
  cafe: SceneCafe | null;
  tone?: CafeTone;
  closed?: boolean;
  /** One or two; the first stands at the door. */
  people: readonly SceneBubble[];
  /** How far down the screen the café stands, or the points of the bubbles. The board's, when left out. */
  ground?: number;
  testID?: string;
};

/** What of the street is drawn: with room at the sides and over it, so that the scene can move. */
const PART = { x: 126, y: 12 };
let street: StreetScene | null = null;
const wholeStreet = () =>
  (street ??= fadedAtTop(
    {
      view: [GROUND.x - PART.x, PART.y, 2 * PART.x, sheetMap.view[3] - PART.y],
      shapes: sheetMap.shapes,
    },
    { from: 0.35, over: 96, below: 40 },
  ));

/** Where the café stands on a screen this wide: the words begin under it. */
export const sceneGround = (width: number) => Math.round((HANGOUT_SCENE.ground * width) / 390);

export function HangoutScene({
  cafe,
  tone = 'white',
  closed = false,
  people,
  ground: given,
  testID = 'hangout-scene',
}: HangoutSceneProps) {
  const { width } = useWindowDimensions();
  const ground = given ?? sceneGround(width);
  const scale = Math.min(width / 390, ground / TALL);
  const zoom = HANGOUT_SCENE.zoom * (width / 390);
  const two = people.length > 1;
  // Two bubbles at the door: the café makes room, so that both and it stand in the middle.
  const middle = width / 2 - (cafe && two ? 30 * scale : 0);

  const reduced = useReduceMotion() !== false;
  const x = useSharedValue(middle);
  const y = useSharedValue(ground);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    x.set(settleTo(middle, 'camera', reduced));
    y.set(settleTo(ground, 'camera', reduced));
  }, [x, y, middle, ground, reduced]);
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  const icon = ICON * HANGOUT_SCENE.zoom * scale;
  const at = cafe ? DOOR : STREET;
  const left = cafe ? DOOR.side : -(STREET.size + (two ? STREET.next : 0)) / 2;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.scene}
      testID={testID}
    >
      {/* Everything is placed from the point where the café stands. */}
      <Animated.View style={[styles.origin, place]}>
        <View style={[styles.street, { left: -PART.x * zoom, top: (PART.y - GROUND.y) * zoom }]}>
          <StreetCanvasLoader
            scene={wholeStreet()}
            width={2 * PART.x * zoom}
            height={(sheetMap.view[3] - PART.y) * zoom}
          />
        </View>
        {cafe ? (
          <Appears key={cafe.id}>
            <CafeOnGround
              cafe={cafe}
              tone={tone}
              closed={closed}
              light={!closed}
              icon={{ width: icon, left: -icon / 2, top: -(88 / 118) * cafeIconHeight(icon) }}
            />
          </Appears>
        ) : null}
        {people
          .slice(0, 2)
          .map((person, i) => (
            <View
              key={`${person.name}-${person.look}`}
              style={[
                styles.bubble,
                {
                  left: (left + i * at.next) * scale,
                  top: at.top * scale,
                  transform: [{ scale: (at.size / DRAWN) * scale }],
                },
              ]}
              testID={`hangout-scene-${person.look}`}
            >
              <Appears>
                <PersonBubble person={person} />
              </Appears>
            </View>
          ))
          .reverse()}
      </Animated.View>
    </View>
  );
}

function PersonBubble({ person: { name, photo = null, look, count } }: { person: SceneBubble }) {
  if (look === 'here') {
    return (
      <DoorBubbles
        people={{
          you: name === null ? 'seen' : null,
          friend: name === null ? null : { name, photo },
          more: 0,
          spoken: null,
        }}
        size="scene"
      />
    );
  }
  const { fill, line, width, inside } = LOOKS[look];
  return (
    <>
      <Shape size="scene">
        <Path
          d={BUBBLE_SHAPE}
          fill={colors.bg}
          fillOpacity={fill}
          stroke={colors.text}
          strokeOpacity={line}
          strokeWidth={width}
          strokeLinejoin="round"
        />
      </Shape>
      <View style={[styles.inside, { opacity: inside }]}>
        {name !== null && photo && !count ? (
          <Picture uri={photo} face={DRAWN - 8} />
        ) : (
          <Text
            variant={name === null ? 'body' : 'stepper'}
            weight="semibold"
            tabular
            allowFontScaling={false}
          >
            {name === null ? 'You' : count ? `+${count}` : letterOf(name)}
          </Text>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scene: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  origin: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  street: {
    position: 'absolute',
    opacity: 0.6,
  },
  bubble: {
    position: 'absolute',
    width: DRAWN,
    height: BUBBLE.height * 1.25,
    transformOrigin: 'left top',
  },
  inside: {
    width: DRAWN,
    height: DRAWN,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
