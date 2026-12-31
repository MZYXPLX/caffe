import { memo } from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  cafeIconHeight,
  cafeIconLabel,
  cafeIconShapes,
  cafeLook,
  ICON_VIEW,
  type CafeIconStatus,
  type CafeLook,
  type IconShape,
} from '../../lib/cafeIcon';
import { cafeImage } from '../map/cafeImageLoader';

export type CafeIconProps = CafeIconStatus & {
  /** The café: its id, and its look when the data has one. */
  cafe: { id: string; name: string; look?: CafeLook | null };
  /** Width in px; the height follows the board's 112 by 118. Default 96. */
  width?: number;
  /**
   * Read the café out as an image. Leave it off where the café's name is already written beside
   * the icon, as in lists and headers: the icon is then hidden from screen readers.
   */
  labelled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * A café as it looks on the map (board 3.9), at any size, for lists, cards and headers. The
 * building and paint are the café's own; the status shows on the cup sign, the ring and the
 * sparkle only (board 4.2). On a phone it is the map's own image of the café (`map/cafeImage`):
 * one view, where the SVG is some forty, for every café of a list. The SVG is for the web, and for
 * a phone that cannot make the image.
 */
export const CafeIcon = memo(function CafeIcon({
  cafe,
  width = 96,
  labelled = false,
  style,
  testID,
  ...status
}: CafeIconProps) {
  const look = cafeLook(cafe);
  const uri = cafeImage(width, look, status);
  const height = cafeIconHeight(width);
  const a11y = labelled
    ? {
        accessible: true,
        accessibilityRole: 'image' as const,
        accessibilityLabel: cafeIconLabel(cafe.name, status),
      }
    : {
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const,
      };
  return (
    <View testID={testID} style={[{ width, height }, style]} {...a11y}>
      {uri ? (
        <Image source={{ uri, width, height }} fadeDuration={0} style={{ width, height }} />
      ) : (
        <Svg
          width={width}
          height={height}
          viewBox={`${ICON_VIEW.x} ${ICON_VIEW.y} ${ICON_VIEW.width} ${ICON_VIEW.height}`}
        >
          {cafeIconShapes(look, status).map((shape, i) => (
            <ShapePath key={i} shape={shape} />
          ))}
        </Svg>
      )}
    </View>
  );
});

function ShapePath({ shape }: { shape: IconShape }) {
  return (
    <Path
      d={shape.d}
      fill={shape.fill ?? 'none'}
      stroke={shape.stroke}
      strokeWidth={shape.strokeWidth}
      strokeOpacity={shape.strokeOpacity}
      opacity={shape.opacity}
      strokeLinecap={shape.round ? 'round' : undefined}
      strokeLinejoin={shape.round ? 'round' : undefined}
      strokeDasharray={shape.dash ? [...shape.dash] : undefined}
    />
  );
}
