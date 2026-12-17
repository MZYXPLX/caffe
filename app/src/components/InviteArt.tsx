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
import { colors, radii, screenGutter } from '../theme';
import type { Cafe } from '../data/types';
import { GROUND_SHARE, StreetUnder } from './home/CafeOnStreet';
import { Text } from './ui';
import { CafeIcon } from './ui/CafeIcon';

// The board draws the scene 290 tall, the café 144 wide with its top 96 down.
const HEIGHT = 290;
const HUT = { top: 96, width: 144 };
/** Where the café's ground is, and the street at the map's scale for a café that size. */
const GROUND_Y = HUT.top + HUT.width * GROUND_SHARE;
const STREET_SCALE = (HUT.width / 112) * 1.26;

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

export function InviteArt({ cafe }: { cafe: Pick<Cafe, 'id' | 'name' | 'look'> }) {
  const cafeName = cafe.name;
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const float = useFloat();

  return (
    <View
      // Bleeds past the screen's side gutters, as on the canvas.
      style={[styles.art, { marginHorizontal: -gutter }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="invite-art"
    >
      {/* The night street, its empty café ground under the café (board 3.11's street). */}
      <StreetUnder groundX={width / 2} groundY={GROUND_Y} scale={STREET_SCALE} />
      <Animated.View style={[StyleSheet.absoluteFill, float]} testID="invite-float">
        <View style={styles.label}>
          {/* Pink: the person holds a card here. */}
          <View style={styles.tag}>
            <Text variant="label" weight="semibold" color="onNeon" maxFontSizeMultiplier={1.5}>
              {cafeName}
            </Text>
          </View>
        </View>
        <View style={styles.hut}>
          <CafeIcon cafe={cafe} tone="pink" focused width={HUT.width} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: {
    height: HEIGHT,
    marginTop: 8,
    overflow: 'hidden',
  },
  label: {
    position: 'absolute',
    top: 64,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  tag: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: radii.chip,
    backgroundColor: colors.pink,
  },
  hut: {
    position: 'absolute',
    top: HUT.top,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
