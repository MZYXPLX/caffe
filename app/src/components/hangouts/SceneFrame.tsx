// A screen that is one scene (21.35 to 21.38, 21.42): the street behind it, the words under who stands
// there, and the buttons at the bottom. Where the words and the buttons need more room, the scene goes up
// and gets smaller; with the largest text the whole screen scrolls, the scene with it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, screenGutter, space, tapTarget } from '../../theme';
import { useSpaceAbove } from '../SampleDataFrame';
import { ScreenScroll } from '../ScreenScroll';
import { useTextScale } from '../ui/textScale';
import {
  HANGOUT_SCENE,
  HangoutScene,
  sceneGround,
  type HangoutSceneProps,
} from './now/HangoutScene';

/** From where the bubbles point to the first line of the words, on the boards without a café. */
const STREET_WORDS = 98;
/** The highest the café or the bubbles may stand: under the top row, drawn small. */
const HIGHEST = 112;
/** Standing higher than this they are drawn smaller (HangoutScene), and the words come up with them. */
const FULL_SIZE = 190;
/** A screen as tall as the boards has room for them as they are drawn. */
const BOARD_HEIGHT = 800;

export function SceneFrame({
  scene,
  top,
  note,
  children,
  foot,
  testID,
}: {
  /**
   * A hangout's picture, or another one (an event's, 13.16): what draws it with its café that far down, and
   * how far under the café the words begin. `ground`: how far down its board has the café, where it is not
   * where the hangouts' boards have it.
   */
  scene:
    | Omit<HangoutSceneProps, 'ground'>
    | { draw: (ground: number) => ReactNode; under: number; ground?: number };
  top: ReactNode;
  /** Under the top row: that this may be old. */
  note?: ReactNode;
  /** The words, in the middle of the screen. */
  children: ReactNode;
  foot: ReactNode;
  testID: string;
}) {
  const insets = useSafeAreaInsets();
  const { width, height: whole } = useWindowDimensions();
  const height = whole - useSpaceAbove();
  const [words, setWords] = useState(0);
  // Null until it is measured: a screen with nothing to tap has a foot of no height.
  const [feet, setFeet] = useState<number | null>(null);
  const [noted, setNoted] = useState(0);
  const apart = 'draw' in scene ? scene.under : scene.cafe ? HANGOUT_SCENE.words : STREET_WORDS;
  const under = Math.round((apart * width) / 390);
  const small = 1 + apart / FULL_SIZE;
  const end = Math.max(insets.bottom + space[4], space[8]);
  const measured = words > 0 && feet !== null;
  const stands =
    'draw' in scene && scene.ground !== undefined
      ? Math.round((scene.ground * width) / 390)
      : sceneGround(width);
  const drawn = stands + under;
  const least = Math.round(HIGHEST * small);
  const from = measured
    ? Math.max(least, Math.min(drawn, height - end - feet - space[4] - words))
    : drawn;
  const ground = Math.round(Math.max(from - under, from / small));
  // Only a screen that may have to move it waits, so that the scene never starts in one place and jumps.
  const roomy = useTextScale() <= 1 && height >= BOARD_HEIGHT;
  return (
    <View style={styles.screen} testID={testID}>
      <ScreenScroll contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        {!(measured || roomy) ? null : 'draw' in scene ? (
          scene.draw(ground)
        ) : (
          <HangoutScene {...scene} ground={ground} />
        )}
        {top}
        {note ? (
          <View
            style={{ paddingHorizontal: screenGutter(width) }}
            onLayout={({ nativeEvent }) => setNoted(Math.round(nativeEvent.layout.height))}
          >
            {note}
          </View>
        ) : null}
        <View
          pointerEvents="box-none"
          style={[styles.body, { paddingHorizontal: screenGutter(width), paddingBottom: end }]}
        >
          <View
            style={[
              styles.words,
              {
                marginTop: Math.max(
                  space[4],
                  from - insets.top - tapTarget.regular - (note ? noted : 0),
                ),
              },
            ]}
            onLayout={({ nativeEvent }) => setWords(Math.round(nativeEvent.layout.height))}
            testID={`${testID}-words`}
          >
            {children}
          </View>
          <View
            style={styles.foot}
            onLayout={({ nativeEvent }) => setFeet(Math.round(nativeEvent.layout.height))}
            testID={`${testID}-foot`}
          >
            {foot}
          </View>
        </View>
      </ScreenScroll>
    </View>
  );
}

/** A button with only a line around it hides the street behind its words. */
export const onStreet = { backgroundColor: colors.bg } as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
  body: { flexGrow: 1, justifyContent: 'space-between', gap: space[4] },
  words: { gap: 6, alignItems: 'center' },
  foot: { gap: space[1] },
});
