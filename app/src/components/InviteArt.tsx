// The picture on the landing screen (6.1): the café's icon on a piece of the night map.
// The café floats over the still ground. Decorative: the headline under it says the same thing.
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '../lib/useReduceMotion';
import { borderWidth, colors, radii, screenGutter } from '../theme';
import type { Cafe } from '../data/types';
import { StreetCanvasLoader } from './map/StreetCanvasLoader';
import { landingStreet } from './map/streets/landingStreet';
import { Text } from './ui';
import { CafeIcon } from './ui/CafeIcon';

// The board draws the scene 390 by 426 from the top of the screen, behind the brand line, with
// the café 96 wide on a street drawn 1.7 times the map: 163 wide, its top 172 down, and its name
// ending 158 down. Everything scales with the screen's width.
const BOARD = { width: 390, height: 426 };
const HUT = { top: 172, width: 163 };
const LABEL_BOTTOM = 158;

/** The café rises this far and comes back down, once every FLOAT_MS. */
export const FLOAT_PX = 8;
export const FLOAT_MS = 3200;

/** How high the café is a share `phase` (0 to 1) into one bob: one smooth wave, so loops meet. */
export function floatLift(phase: number): number {
  'worklet';
  return (-FLOAT_PX * (1 - Math.cos(2 * Math.PI * phase))) / 2;
}

/** The bob, run on the UI thread. Still when the phone asks for no animation. */
function useFloat() {
  const reduceMotion = useReduceMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion !== false) return;
    // Time only, so linear: the wave gives the movement its ease.
    phase.set(
      withRepeat(
        withTiming(1, {
          duration: FLOAT_MS,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        }),
        -1,
        false,
        undefined,
        ReduceMotion.Never,
      ),
    );
    return () => {
      cancelAnimation(phase);
      phase.set(0);
    };
  }, [reduceMotion, phase]);

  return useAnimatedStyle(() => ({ transform: [{ translateY: floatLift(phase.value) }] }));
}

/**
 * `fromTop` is how far below the top of the screen the art's place in the page is: the art reaches
 * up by that much, so the street runs to the top of the screen behind what is drawn over it.
 */
export function InviteArt({
  cafe,
  fromTop,
}: {
  cafe: Pick<Cafe, 'id' | 'name' | 'look'>;
  fromTop: number;
}) {
  const cafeName = cafe.name;
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const float = useFloat();
  const scale = width / BOARD.width;
  const height = Math.round(BOARD.height * scale);

  return (
    <View
      // Bleeds past the screen's side gutters and up to the top of the screen, as on the board.
      style={[styles.art, { height, marginTop: -fromTop, marginHorizontal: -gutter }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="invite-art"
    >
      {/* The night street of board 6.1, fading into the background at its edges. */}
      <StreetCanvasLoader scene={landingStreet} width={width} height={height} />
      <Animated.View style={[StyleSheet.absoluteFill, float]} testID="invite-float">
        <View style={[styles.label, { bottom: height - LABEL_BOTTOM * scale }]}>
          {/* Pink: the person holds a card here. */}
          <View style={styles.tag}>
            <Text variant="label" weight="semibold" color="onNeon" maxFontSizeMultiplier={1.5}>
              {cafeName}
            </Text>
          </View>
        </View>
        <View style={[styles.hut, { top: HUT.top * scale }]}>
          <CafeIcon cafe={cafe} tone="pink" focused width={HUT.width * scale} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  tag: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
    borderRadius: radii.chip,
    backgroundColor: colors.pink,
  },
  hut: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
