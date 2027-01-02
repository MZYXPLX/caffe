// The night streets under the cafés on the Explore map (5.1, 5.13): one drawing that moves with
// the cafés. It is cut into bands of four rows, each a Skia picture recorded once, all drawn in
// one canvas that moves on the UI thread with the map, so a drag never redraws a street and
// every band is there from the first frame. On the map's own night colour, so a gap is never
// white. Decorative: never read out.
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ROW } from '../../lib/map/scroll';
import { streetBand, streetMap } from '../../lib/map/streets';
import { colors } from '../../theme';
import { MapStreetsCanvasLoader } from './MapStreetsCanvasLoader';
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
  front: DerivedValue<number>;
  /** How far over its own top the map shows: the fade goes up with it. */
  roof?: DerivedValue<number>;
  /**
   * On a phone the bands stand in the map's world layer instead (StreetBands), so this draws only
   * the night and the fade.
   */
  bandsElsewhere?: boolean;
};

/** The street layer, and the soft fade at the top of the map over it. */
export const MapStreets = memo(function MapStreets({
  width,
  height,
  cafes,
  pos,
  front,
  roof,
  bandsElsewhere = false,
}: MapStreetsProps) {
  const streets = useMemo(
    () => (bandsElsewhere ? null : streetMap(width, cafes, height)),
    [bandsElsewhere, width, cafes, height],
  );
  const shift = useDerivedValue(() => front.value + pos.value * ROW);
  const top = useAnimatedStyle(() => ({ transform: [{ translateY: roof ? -roof.value : 0 }] }));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.night]}
    >
      {streets ? (
        <MapStreetsCanvasLoader bands={streets.bands} width={width} height={height} shift={shift} />
      ) : null}
      <Animated.View style={[styles.fade, top]}>
        <Svg width={width} height={FADE.height}>
          <Defs>
            <LinearGradient id="mapTopFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.bg} stopOpacity={FADE.strength} />
              <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={FADE.height} fill="url(#mapTopFade)" />
        </Svg>
      </Animated.View>
    </View>
  );
});

type StreetBandsProps = {
  width: number;
  height: number;
  cafes: number;
  world: number;
  spans: readonly (readonly [near: number, far: number])[];
};

const sameBands = (a: StreetBandsProps, b: StreetBandsProps) =>
  a.width === b.width &&
  a.height === b.height &&
  a.cafes === b.cafes &&
  a.world === b.world &&
  String(a.spans) === String(b.spans);

/**
 * The street bands on a phone: each band's picture in a canvas of its own, drawn once where it
 * stands in the map's world layer (`world` px down it is the map's y = 0). The layer moves them
 * with the cafés by one transform, so streets and cafés land in the same frame. A canvas redrawn
 * as the map moves gives the phone a new street picture a frame after the cafés have moved, and
 * the cafés seem to jitter on the streets. Each canvas keeps a picture as wide as the phone in
 * memory, so only the bands of `spans` are there, each from its nearest to its furthest: the ones on
 * screen and the next ones (streetWindow), and on a long move those at its end. The farther bands go
 * first, so the nearer ones' edges lie over them as in the one canvas.
 */
export const StreetBands = memo(function StreetBands({
  width,
  height,
  cafes,
  world,
  spans,
}: StreetBandsProps) {
  const bands = [];
  const wanted = spans.flatMap(([near, far]) =>
    Array.from({ length: Math.max(0, far - near + 1) }, (_, k) => near + k),
  );
  for (const index of wanted.sort((a, b) => b - a)) {
    const band = streetBand(width, cafes, height, index);
    if (!band) continue;
    const [, top, , tall] = band.scene.view;
    bands.push(
      <View
        key={index}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.band, { top: world + top, width, height: tall }]}
      >
        <StreetCanvasLoader scene={band.scene} width={width} height={tall} />
      </View>,
    );
  }
  return <>{bands}</>;
}, sameBands);

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    left: 0,
  },
  night: {
    backgroundColor: colors.bg,
  },
  fade: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
