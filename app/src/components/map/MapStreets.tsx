// The night streets under the cafés on the Explore map (5.1, 5.13): one drawing that moves with
// the cafés. It is cut into bands of four rows, each its own Skia picture recorded once; the
// whole layer moves on the UI thread with the map, and only the bands near the screen are
// mounted, so a drag never redraws a street. Decorative: never read out.
import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { ROW } from '../../lib/map/scroll';
import { bandsInView, streetMap, type StreetBand } from '../../lib/map/streets';
import { colors } from '../../theme';
import { StreetCanvasLoader } from './StreetCanvasLoader';

/** The top of the map fades into the night: fully by 30px above it, not at all 70px down it. */
const FADE = { height: 70, strength: 0.7 };

export type MapStreetsProps = {
  width: number;
  height: number;
  /** Cafés on the map: their cells hold no building. */
  cafes: number;
  /** The map's place, in rows, and where the front row's ground stands. */
  pos: SharedValue<number>;
  front: SharedValue<number>;
};

/** The street layer, and the soft fade at the top of the map over it. */
export const MapStreets = memo(function MapStreets({
  width,
  height,
  cafes,
  pos,
  front,
}: MapStreetsProps) {
  const streets = useMemo(() => streetMap(width, cafes, height), [width, cafes, height]);
  const [range, setRange] = useState<[number, number]>(() =>
    bandsInView(front.value + pos.value * ROW, height),
  );

  useAnimatedReaction(
    () => bandsInView(front.value + pos.value * ROW, height),
    (now, before) => {
      if (before && now[0] === before[0] && now[1] === before[1]) return;
      scheduleOnRN(setRange, now);
    },
  );

  const layer = useAnimatedStyle(() => ({
    transform: [{ translateY: front.value + pos.value * ROW }],
  }));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[styles.layer, { width }, layer]}>
        {streets.bands
          .filter((band) => band.index >= range[0] && band.index <= range[1])
          .map((band) => (
            <Band key={band.index} band={band} />
          ))}
      </Animated.View>
      <Svg width={width} height={FADE.height} style={styles.fade}>
        <Defs>
          <LinearGradient id="mapTopFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={FADE.strength} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={FADE.height} fill="url(#mapTopFade)" />
      </Svg>
    </View>
  );
});

/** One band of street, standing where its picture's view says, in map units. */
const Band = memo(function Band({ band }: { band: StreetBand }) {
  const [, top, w, h] = band.scene.view;
  return (
    <View style={[styles.band, { top, width: w, height: h }]}>
      <StreetCanvasLoader scene={band.scene} width={w} height={h} />
    </View>
  );
});

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 0,
    overflow: 'visible',
  },
  band: {
    position: 'absolute',
    left: 0,
  },
  fade: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
