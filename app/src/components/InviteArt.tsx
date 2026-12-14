// The picture on the SMS landing screen (canvas 1a): the café's hut on a piece of the night map.
// The café floats over the still ground. Decorative: the headline under it says the same thing.
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { useReduceMotion } from '../lib/useReduceMotion';
import { colors, radii, screenGutter } from '../theme';
import { Hut } from './map/Hut';
import { Text } from './ui';

// The canvas draws the scene 390 wide and 290 tall.
const WIDTH = 390;
const HEIGHT = 290;
/** A grid cell is 96 by 48, so the diagonals are 48 apart and meet the sides at 24. */
const STEP = 48;
const OFFSET = 24;

/** Both families of diagonals, drawn as one path; the view box clips them. */
function gridPath(): string {
  const lines: string[] = [];
  // Falling to the right: y = c - x / 2.
  for (let c = OFFSET; c <= HEIGHT + WIDTH / 2; c += STEP) {
    lines.push(`M0 ${c}L${WIDTH} ${c - WIDTH / 2}`);
  }
  // Rising to the right: y = c + x / 2.
  for (let c = OFFSET - 4 * STEP; c <= HEIGHT; c += STEP) {
    lines.push(`M0 ${c}L${WIDTH} ${c + WIDTH / 2}`);
  }
  return lines.join('');
}

const GRID = gridPath();
const TILES = [
  '62,72 96,55 130,72 96,89',
  '254,216 288,199 322,216 288,233',
  '302,48 336,31 370,48 336,65',
];

/** The café rises this far and comes back down, once every FLOAT_MS. */
export const FLOAT_PX = 8;
export const FLOAT_MS = 3200;

// One smooth wave across a phase of 0 to 1, so the end of each loop meets the next start.
const WAVE_STEPS = 24;
const WAVE_IN = Array.from({ length: WAVE_STEPS + 1 }, (_, i) => i / WAVE_STEPS);
const WAVE_OUT = WAVE_IN.map((t) => (-FLOAT_PX * (1 - Math.cos(2 * Math.PI * t))) / 2);

/** The bob, run on the native side. Still when the phone asks for no animation. */
function useFloat() {
  const reduceMotion = useReduceMotion();
  const [phase] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => phase.interpolate({ inputRange: WAVE_IN, outputRange: WAVE_OUT }));

  useEffect(() => {
    if (reduceMotion !== false) return;
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: FLOAT_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      phase.setValue(0);
    };
  }, [reduceMotion, phase]);

  return lift;
}

export function InviteArt({ cafeName }: { cafeName: string }) {
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const lift = useFloat();

  return (
    <View
      // Bleeds past the screen's side gutters, as on the canvas.
      style={[styles.art, { marginHorizontal: -gutter }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="invite-art"
    >
      <Svg
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <Path d={GRID} stroke={colors.line} strokeOpacity={0.5} fill="none" />
        {TILES.map((points) => (
          <Polygon
            key={points}
            points={points}
            fill={colors.mapTile}
            stroke={colors.line}
            strokeOpacity={0.5}
          />
        ))}
      </Svg>
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: lift }] }]}
        testID="invite-float"
      >
        <View style={styles.label}>
          {/* Pink: the person holds a card here. */}
          <View style={styles.tag}>
            <Text variant="label" weight="semibold" color="onNeon" maxFontSizeMultiplier={1.5}>
              {cafeName}
            </Text>
          </View>
        </View>
        <View style={styles.hut}>
          <Hut name={cafeName} tone="pink" selected width={144} />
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
    top: 96,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
