// What Home shows first, drawn as a small scene (7.1, 7.35 to 7.39): one café on the night street, lit, with
// whoever is there at its door, and the words that say it. The whole scene is one button.
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import type { DoorPeople } from '../../lib/beingHere';
import { cafeIconHeight, type CafeLook, type CafeTone } from '../../lib/cafeIcon';
import { fadeTo } from '../../lib/motion';
import {
  colors,
  communityMarkSize,
  HEADING_MAX_FONT_SCALE,
  screenGutter,
  space,
  tapTarget,
} from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { lotScene } from '../explore/EmptyLot';
import { DoorBubbles } from '../map/Bubbles';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { fadedAtTop } from '../map/streets/fade';
import { sheetMap } from '../map/streets/sheetMap';
import type { StreetScene } from '../map/streets/types';
import { CommunityMark, Icon, PressableScale, Text, useQuietDots, useWholeParts } from '../ui';
import { LARGE_TEXT, useTextScale } from '../ui/textScale';

/** The street of board 3.11, where the café in focus stands. */
const STREET = { width: 390, ground: { x: 147, y: 242 } };
const ICON = 96;
const DOOR = { side: 41, top: -40, size: 1 };
/** From where the café stands to the mark over it, with its pole. */
const MARK = { size: 'card', top: -146, pole: -80 } as const;

/** On the wallet it stands under a title. */
const WALLET = { height: 300, ground: 140, zoom: 1.5, words: 226, top: 0.13, door: DOOR };

/** For a short phone with large text: a small café close under the date. */
const LOW = {
  height: 234,
  ground: 84,
  zoom: 0.72,
  words: 104,
  top: 0.35,
  door: { side: 20, top: -38, size: 0.8 },
};

/**
 * The boards draw the scene 390 wide: how tall it is, where the café stands, how much larger than on the
 * map, where the words may begin, and how strong the street is at the top. `here` has the name alone, `first`
 * is the first day's (7.2). `door`: from where the café stands to the bubble at its door, and how large that is.
 * The short ones are for a short phone, where what stands under them has to show without scrolling: less street
 * over the café, and the café a little smaller. The low ones are for a short phone with large text: the words
 * take most of the screen, and the last of them is what a tap does (7.36), or the button under them (7.1, 7.2).
 */
const SCENES = {
  here: { height: 316, ground: 168, zoom: 1.5, words: 242, top: 0.4, door: DOOR },
  out: { height: 372, ground: 168, zoom: 1.5, words: 242, top: 0.4, door: DOOR },
  outLow: LOW,
  hereLow: { ...LOW, height: 176 },
  firstLow: { ...LOW, height: 120 },
  first: {
    height: 332,
    ground: 198,
    zoom: 1.8,
    words: 312,
    top: 1,
    door: { side: 49, top: -42, size: 1.16 },
  },
  // The first of the wallet (10.1): rows follow it.
  wallet: WALLET,
  // With no card yet (10.2): how a card works stands under it, and the button.
  empty: WALLET,
  hereShort: {
    height: 232,
    ground: 116,
    zoom: 1.3,
    words: 176,
    top: 0.4,
    door: { side: 36, top: -35, size: 0.9 },
  },
  emptyShort: { height: 212, ground: 96, zoom: 1.3, words: 156, top: 0.13, door: DOOR },
  firstShort: {
    height: 252,
    ground: 132,
    zoom: 1.5,
    words: 252,
    top: 1,
    door: DOOR,
  },
} as const;
type Drawn = keyof typeof SCENES;
export type SceneSize = 'here' | 'out' | 'first' | 'wallet' | 'empty';

/** A screen this tall has room for the boards' scenes with the buttons under them. */
const ROOM = 720;
/** Which of them is drawn on a screen this tall, with the usual text or with large text. */
export function sceneOn(height: number, size: SceneSize, large = false): Drawn {
  const short = height < ROOM;
  if (size === 'wallet') return size;
  if (size === 'empty') return short ? 'emptyShort' : size;
  if (short && large) return `${size}Low`;
  if (size === 'out') return size;
  // The first day has a long headline over its button: with large text also a tall screen needs the room.
  return short || (large && size === 'first') ? `${size}Short` : size;
}

/** From 130% the long headline of the first day needs the low scene on a short phone. */
const FIRST_MAX = 1.2;
export function useSceneOn(size: SceneSize): Drawn {
  const { height } = useWindowDimensions();
  const scale = useTextScale();
  const low = size === 'first' && height < ROOM && scale > FIRST_MAX;
  return sceneOn(height, size, scale >= LARGE_TEXT || low);
}

const isLow = (size: Drawn) => size.endsWith('Low');
const markOf = (size: Drawn) =>
  isLow(size) ? ({ size: 'near', top: -81, pole: -38 } as const) : MARK;
const POLE = 2;
/** Drawn this small the sheet's map does not reach the edges: it is the map's own street, this far down. */
const LOW_STREET = 720;

/** Where the piece of street in a scene begins on the map it is cut from. */
const topOf = ({ ground, zoom }: (typeof SCENES)[Drawn]) => STREET.ground.y - ground / zoom;

/** Where everything stands on a screen this wide: for the drawing and for its outline. */
export function sceneAt(width: number, size: Drawn) {
  const board = SCENES[size];
  const scale = width / 390;
  const zoom = board.zoom * scale;
  const icon = ICON * zoom;
  const ground = board.ground * scale;
  const mark = markOf(size);
  const markSize = communityMarkSize[mark.size];
  return {
    height: Math.round(board.height * scale),
    words: Math.round(board.words * scale),
    // As far down as it is drawn: what shows of it is as tall as the words need.
    street: Math.round(isLow(size) ? LOW_STREET * scale : (sheetMap.view[3] - topOf(board)) * zoom),
    icon: {
      width: icon,
      left: width / 2 - icon / 2,
      top: ground - (88 / 118) * cafeIconHeight(icon),
    },
    bubble: { left: width / 2 + board.door.side * scale, top: ground + board.door.top * scale },
    bubbleSize: board.door.size,
    mark: {
      size: mark.size,
      left: (width - markSize) / 2,
      top: ground + mark.top * scale,
      foot: ground + mark.top * scale + markSize,
      pole: ground + mark.pole * scale,
    },
  };
}

/** Each piece of street is made once: it is the same on every phone. */
const streets = new Map<Drawn, StreetScene>();
function streetOf(size: Drawn): StreetScene {
  const made = streets.get(size);
  if (made) return made;
  const board = SCENES[size];
  const across = STREET.width / board.zoom;
  const top = topOf(board);
  const street = isLow(size)
    ? lotScene({
        width: STREET.width,
        height: LOW_STREET,
        lotY: board.ground,
        scale: board.zoom,
      })
    : fadedAtTop(
        {
          view: [STREET.ground.x - across / 2, top, across, sheetMap.view[3] - top],
          shapes: sheetMap.shapes,
        },
        // Where it ends it goes down into the dark: only on a very tall phone, or with large text.
        { from: board.top, over: 60, below: 60 },
      );
  streets.set(size, street);
  return street;
}

export function StreetOf({ width, size }: { width: number; size: Drawn }) {
  return (
    <View style={styles.street}>
      <StreetCanvasLoader
        scene={streetOf(size)}
        width={width}
        height={sceneAt(width, size).street}
      />
    </View>
  );
}

/** Another café comes up in its place: a fade, also with reduced motion. */
export function Appears({ children }: { children: ReactNode }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(fadeTo(1));
  }, [shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View style={[styles.fill, look]}>{children}</Animated.View>;
}

export type SceneCafe = { id: string; name: string; look?: CafeLook };

export type HomeSceneProps = {
  /** Null while its picture is not known: the street, and what the words say. */
  cafe: SceneCafe | null;
  tone: CafeTone;
  closed?: boolean;
  rewardReady?: boolean;
  /** Whose bubbles are at the door. */
  people?: DoorPeople | null;
  /** In place of the bubbles: a pin that its page has placed itself (10.2). */
  pin?: ReactNode;
  /** The community whose event it is: its mark over the café (7.36). */
  community?: { id: string; name: string };
  size?: SceneSize;
  /** The street goes on under what follows the picture, down to the tabs (7.2). */
  runsOn?: boolean;
  title: string;
  /** Under the title. */
  children?: ReactNode;
};

/** The picture with its words, not a button: with nobody signed in, and on the first day. */
export function ScenePicture({
  cafe,
  tone,
  closed = false,
  rewardReady = false,
  people = null,
  pin = null,
  community,
  size = 'out',
  runsOn = false,
}: Omit<HomeSceneProps, 'title' | 'children'>) {
  const { width } = useWindowDimensions();
  const drawn = useSceneOn(size);
  const at = sceneAt(width, drawn);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.picture, runsOn ? { height: at.street } : styles.clipped]}
      testID="home-street"
    >
      <StreetOf width={width} size={drawn} />
      <Appears key={cafe?.id}>
        {cafe ? (
          <CafeOnGround
            cafe={cafe}
            tone={tone}
            closed={closed}
            rewardReady={rewardReady}
            light={!closed}
            icon={at.icon}
          />
        ) : null}
        {community ? (
          <>
            <View
              style={[
                styles.pole,
                {
                  left: (width - POLE) / 2,
                  top: at.mark.foot,
                  height: Math.max(0, at.mark.pole - at.mark.foot),
                },
              ]}
            />
            <View style={[styles.at, { left: at.mark.left, top: at.mark.top }]}>
              <CommunityMark id={community.id} name={community.name} size={at.mark.size} />
            </View>
          </>
        ) : null}
        {people ? (
          <View
            style={[styles.at, styles.bubble, at.bubble, { transform: [{ scale: at.bubbleSize }] }]}
            testID="home-people"
          >
            <DoorBubbles people={people} size="scene" />
          </View>
        ) : null}
        {pin}
      </Appears>
    </View>
  );
}

export function HomeScene({
  label,
  onPress,
  testID,
  title,
  children,
  size = 'out',
  ...picture
}: HomeSceneProps & {
  /** What a screen reader says: the words of the scene, and what a tap does. */
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const drawn = useSceneOn(size);
  const at = sceneAt(width, drawn);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      // To the screen's edges, past the gutters, and up to the date.
      style={[styles.scene, { minHeight: at.height, marginHorizontal: -gutter }]}
      testID={testID}
    >
      <ScenePicture {...picture} size={size} />
      <View style={[styles.words, { marginTop: at.words, marginHorizontal: gutter }]}>
        <Text
          variant="code"
          // As Android draws it at its largest. On an iPhone it would take the button's room.
          maxFontSizeMultiplier={isLow(drawn) ? HEADING_MAX_FONT_SCALE : undefined}
          style={styles.centre}
        >
          {title}
        </Text>
        {children}
      </View>
    </PressableScale>
  );
}

/** The small line under a scene's title; `pink` is said first, in the colour of rewards. */
export function SceneLine({ parts, pink }: { parts: (string | null)[]; pink?: string }) {
  const whole = useWholeParts('small');
  const { quiet, onTextLayout } = useQuietDots({ variant: 'small', tabular: true });
  const rest = whole(parts.filter(Boolean).join(' · '));
  return (
    <Text
      variant="small"
      tabular
      style={styles.centre}
      onTextLayout={onTextLayout}
      testID="home-scene-line"
    >
      {pink ? (
        <Text variant="small" color="pink">
          {pink}
        </Text>
      ) : null}
      {quiet(pink && rest ? ` · ${rest}` : rest)}
    </Text>
  );
}

/** What a tap does, said in the scene itself (7.36). */
export function SceneAction({ words }: { words: string }) {
  return (
    <View style={styles.action}>
      <Text weight="semibold">{words}</Text>
      <Icon icon={ChevronRight} size="inline" />
    </View>
  );
}

/** What is so, where nothing is left to do: "You're in". */
export function SceneState({ icon, words }: { icon: LucideIcon; words: string }) {
  return (
    <View style={styles.action} testID="home-scene-state">
      <Icon icon={icon} size="small" />
      <Text weight="semibold">{words}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  scene: {
    marginTop: -space[3],
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  picture: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
  },
  // As tall as the scene, which grows with its words.
  clipped: {
    bottom: 0,
  },
  bubble: {
    transformOrigin: 'left top',
  },
  // The boards draw Home's street quieter than the map's.
  street: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0.6,
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  at: {
    position: 'absolute',
  },
  pole: {
    position: 'absolute',
    width: POLE,
    backgroundColor: colors.text,
  },
  words: {
    paddingBottom: space[5],
    alignItems: 'center',
    gap: space[1],
  },
  centre: {
    textAlign: 'center',
  },
  action: {
    minHeight: tapTarget.regular,
    marginBottom: -14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
});
