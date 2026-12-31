// The red push pin that holds the big polaroid (7.12). Decoration: it is not read out and takes no touch.
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import { pushPin } from '../../theme';

const WIDTH = 76;
const HEIGHT = 84;
/** Where its point is in the drawing. */
const POINT = { x: 24, y: 70 };

/** Its shadow on the photo, needle and head. */
const SHADOW = [
  'M-1 0L-1 -14L1 -14L1 0Z',
  'M-14 -14C-14 -19 -7 -20 -6 -24L-6 -36C-8 -38 -12 -38 -12 -42C-12 -47 12 -47 12 -42C12 -38 8 -38 6 -36L6 -24C7 -20 14 -19 14 -14C14 -9 -14 -9 -14 -14Z',
].join('');
/** Lines around it, each wider and fainter: a soft edge without a filter, which not every phone draws. */
const SOFT: readonly (readonly [width: number, opacity: number])[] = [
  [2, 0.05],
  [4, 0.05],
  [6, 0.04],
  [8, 0.02],
];

/**
 * `at` is where its point goes in the print, which leans `tilt` degrees to the left. The pin itself stands
 * as drawn, so nothing of it is turned on the screen and its edges stay smooth.
 */
export const PushPin = memo(function PushPin({
  at,
  tilt,
}: {
  at: { x: number; y: number };
  tilt: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.pin,
        { left: at.x - POINT.x, top: at.y - POINT.y, transform: [{ rotate: `${tilt}deg` }] },
      ]}
      testID="page-pin"
    >
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <G transform={`translate(${POINT.x} ${POINT.y})`}>
          <G transform="rotate(62) scale(1 0.92)">
            <Path d={SHADOW} fill={pushPin.shadow} fillOpacity={0.26} />
            {SOFT.map(([width, opacity]) => (
              <Path
                key={width}
                d={SHADOW}
                fill="none"
                stroke={pushPin.shadow}
                strokeWidth={width}
                strokeOpacity={opacity}
                strokeLinejoin="round"
              />
            ))}
          </G>
          <G transform="rotate(27)">
            <Path d="M-1.1 -13L0 0.5L1.1 -13Z" fill={pushPin.needle} />
            <Path d="M0 -13L0 0.5L1.1 -13Z" fill={pushPin.needleDark} />
            {/* The foot of the head. */}
            <Path
              d="M-14.5 -16.5C-14.5 -21 -14.5 -13 -14.5 -14.5C-14.5 -9.6 14.5 -9.6 14.5 -14.5L14.5 -16.5Z"
              fill={pushPin.darkest}
            />
            <Ellipse cx={0} cy={-16.5} rx={14.5} ry={5} fill={pushPin.red} />
            <Path
              d="M2 -21.4C9.6 -21 14.5 -19 14.5 -16.5C14.5 -13.9 9 -11.8 2 -11.5Z"
              fill={pushPin.dark}
            />
            <Path
              d="M-12.6 -17.4C-11 -19.6 -8 -20.4 -6 -20.7"
              fill="none"
              stroke={pushPin.light}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            {/* Its grip. */}
            <Path
              d="M-8.4 -17C-6.6 -19 -6 -22 -6 -26L-6.8 -41L6.8 -41L6 -26C6 -22 6.6 -19 8.4 -17C5 -14.8 -5 -14.8 -8.4 -17Z"
              fill={pushPin.red}
            />
            <Path
              d="M1.6 -41L6.8 -41L6 -26C6 -22 6.6 -19 8.4 -17C6.4 -15.8 4 -15.4 1.6 -15.3Z"
              fill={pushPin.dark}
            />
            <Path
              d="M-4.4 -38L-3.8 -26C-3.8 -23 -4 -21 -4.8 -19"
              fill="none"
              stroke={pushPin.light}
              strokeWidth={2}
              strokeLinecap="round"
            />
            {/* Its top. */}
            <Path
              d="M-12.5 -46L-12.5 -42.6C-12.5 -38 12.5 -38 12.5 -42.6L12.5 -46Z"
              fill={pushPin.dark}
            />
            <Path
              d="M2 -46L12.5 -46L12.5 -42.6C12.5 -40.4 7.4 -39.3 2 -39.2Z"
              fill={pushPin.darkest}
            />
            <Ellipse cx={0} cy={-46} rx={12.5} ry={4.6} fill={pushPin.light} />
            <Ellipse cx={0.6} cy={-45.7} rx={9.6} ry={3.2} fill={pushPin.red} />
            <Path
              d="M-9.6 -47C-7.6 -48.6 -4 -49.4 -1 -49.5"
              fill="none"
              stroke={pushPin.glint}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          </G>
        </G>
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  pin: {
    position: 'absolute',
    width: WIDTH,
    height: HEIGHT,
    transformOrigin: [POINT.x, POINT.y, 0],
  },
});
