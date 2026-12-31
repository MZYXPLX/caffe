// The café of a shared order on its street, with the bubble of who got the punches: "Punches shared" (10.10),
// and the plain answers where an order cannot be shared. The places are those of 9.3, which it follows on.
import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { FriendTag } from '../../data';
import { letterOf } from '../../lib/beingHere';
import { BUBBLE } from '../../lib/map/bubbles';
import { colors, screenGutter, space } from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { LotStreets } from '../explore/EmptyLot';
import type { SceneCafe } from '../home/HomeScene';
import { BUBBLE_SHAPE } from '../map/Bubbles';
import { TopIcon } from '../people/parts';
import { ScreenScroll } from '../ScreenScroll';
import { Arrive, Heading, Picture, Text, useLargeText } from '../ui';

/** On the board, 390 wide. */
const BOARD = {
  width: 390,
  street: 1.9,
  icon: 192,
  /** How far down its icon a café stands. */
  ground: 88 / 112,
  /** From the middle of the screen to the café; with a second bubble it makes more room. */
  left: 20,
  leftOfTwo: 48,
  /** From the café to a bubble's side, and its point under the ground of the café. */
  bubble: { side: 55, wide: 84.6, tip: 16, next: 66 },
};
/** The café stands this far down the room over the words, which is at least so tall. */
const DOWN = 0.72;
const LEAST = 250;
/** With large text everything is smaller, so that the words stay in view. */
const UNDER_LARGE = 0.65;
/** The white edge round a picture, and the dark one round the bubble, of its width. */
const EDGE = 0.08;
const DARK = 1;

type Who = { name: string; photo: string | null };

export function ShareScene({
  cafe,
  people = [],
  onClose,
  foot,
  children,
  testID,
}: {
  /** Null until its look is known: the street alone. */
  cafe: SceneCafe | null;
  /** Who got punches: one bubble, or the first and how many more. */
  people?: readonly (FriendTag | null)[];
  onClose: () => void;
  foot?: ReactNode;
  children: ReactNode;
  testID: string;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const size = useLargeText() ? UNDER_LARGE : 1;
  const [stage, setStage] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <View style={styles.screen} testID={testID}>
      <ScreenScroll
        bounces={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
        onContentSizeChange={(_, height) => setPage(Math.round(height))}
      >
        {stage !== null && page > 0 ? (
          <Scene
            cafe={cafe}
            people={people}
            width={width}
            height={page}
            ground={Math.round(Math.max(insets.top, stage * DOWN))}
            by={(width / BOARD.width) * size}
          />
        ) : null}
        <View
          style={[styles.stage, { minHeight: insets.top + LEAST * size, paddingTop: insets.top }]}
          onLayout={({ nativeEvent }) => setStage(nativeEvent.layout.height)}
          testID="share-stage"
        >
          <TopIcon icon={X} label="Close" onPress={onClose} testID="share-close" />
        </View>
        <View style={[styles.words, pad]}>{children}</View>
        {foot ? <View style={[styles.foot, pad]}>{foot}</View> : null}
      </ScreenScroll>
    </View>
  );
}

/** One thing said in a few words, on the scene. */
export function SceneWords({ title, line }: { title: string; line: string }) {
  return (
    <View style={styles.status}>
      <Heading level="cafeName" style={styles.centred}>
        {title}
      </Heading>
      <Text variant="small" style={styles.centred}>
        {line}
      </Text>
    </View>
  );
}

/** Decorative: the words say it all. */
function Scene({
  cafe,
  people,
  width,
  height,
  ground,
  by,
}: {
  cafe: SceneCafe | null;
  people: readonly (FriendTag | null)[];
  width: number;
  height: number;
  ground: number;
  by: number;
}) {
  const [first = null] = people;
  const others = people.length - 1;
  const second = people[1];
  const { side, wide, tip, next } = BOARD.bubble;
  const x = width / 2 - (others > 0 ? BOARD.leftOfTwo : BOARD.left) * by;
  const icon = BOARD.icon * by;
  const tall = (wide * by * BUBBLE.height) / BUBBLE.width;
  const at = { left: x + side * by, top: ground + tip * by - tall, height: tall };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <LotStreets
        width={width}
        height={height}
        lotY={ground}
        scale={(BOARD.street * width) / BOARD.width}
        quiet
      />
      {cafe ? (
        <CafeOnGround
          cafe={cafe}
          tone="pink"
          closed={false}
          light
          icon={{ width: icon, left: x - icon / 2, top: ground - BOARD.ground * icon }}
        />
      ) : null}
      {/* The first stands in front of the second. */}
      {others > 0 ? (
        <Arrive order={2} style={[styles.bubble, at, { left: at.left + next * by }]}>
          {others === 1 && second ? (
            <Bubble who={second} wide={wide * by} />
          ) : (
            <Bubble more={others} wide={wide * by} />
          )}
        </Arrive>
      ) : null}
      {people.length > 0 ? (
        <Arrive order={1} style={[styles.bubble, at]} testID="share-bubble">
          <Bubble who={first ?? { name: '', photo: null }} wide={wide * by} />
        </Arrive>
      ) : null}
    </View>
  );
}

/** The map's bubble, grown: their picture, the first letter of the name, or how many more. */
function Bubble({ who, more = 0, wide }: { who?: Who; more?: number; wide: number }) {
  const [gone, setGone] = useState<string | null>(null);
  const px = wide / BUBBLE.width;
  const letter = more > 0 ? `+${more}` : letterOf(who?.name ?? '');
  const photo = who?.photo && gone !== who.photo ? who.photo : null;
  const size = Math.round(wide * (more > 0 ? 0.34 : 0.47));
  return (
    <View style={{ width: wide }}>
      <Svg
        width={wide + 2 * DARK * px}
        height={(BUBBLE.height + 2 * DARK) * px}
        viewBox={`${-DARK} ${-DARK} ${BUBBLE.width + 2 * DARK} ${BUBBLE.height + 2 * DARK}`}
        style={[styles.shape, { left: -DARK * px, top: -DARK * px }]}
      >
        <Path
          d={BUBBLE_SHAPE}
          fill={colors.bg}
          stroke={colors.bg}
          strokeWidth={2 * DARK}
          strokeLinejoin="round"
        />
        <Path d={BUBBLE_SHAPE} fill={colors.text} />
      </Svg>
      <View style={[styles.inside, { width: wide, height: wide }]}>
        {photo ? (
          <Picture uri={photo} face={wide * (1 - 2 * EDGE)} onGone={() => setGone(photo)} />
        ) : (
          <Text
            weight="semibold"
            color="onNeon"
            tabular
            // It belongs to the bubble, which keeps its size; the words under it grow.
            allowFontScaling={false}
            style={{ fontSize: size, lineHeight: Math.round(size * 1.2) }}
          >
            {letter}
          </Text>
        )}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, overflow: 'hidden' },
  stage: { flexGrow: 1, paddingHorizontal: space[2] },
  words: { gap: space[8] },
  status: { gap: 6 },
  centred: { textAlign: 'center' },
  foot: { marginTop: space[8], gap: space[1] },
  bubble: { position: 'absolute' },
  shape: { position: 'absolute' },
  inside: { alignItems: 'center', justifyContent: 'center' },
  // An outlined button with the street behind it keeps its words on the night.
  onStreet: { backgroundColor: colors.bg },
});
