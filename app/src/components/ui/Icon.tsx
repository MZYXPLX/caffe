import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { colors, ICON_STROKE, iconSize, type ColorToken } from '../../theme';

export type IconProps = {
  /** A Lucide icon, for example `import { Coffee } from 'lucide-react-native'`. */
  icon: LucideIcon;
  color?: ColorToken;
  size?: keyof typeof iconSize;
  /** Fills the shape too, as the canvas does for the star on a review. */
  fill?: ColorToken;
  /**
   * Say what the icon means when it stands alone. Leave it out for icons next to words:
   * they are hidden from screen readers.
   */
  accessibilityLabel?: string;
  testID?: string;
};

/** A 1.5px outline icon whose colour comes from the tokens. */
export function Icon({
  icon: Glyph,
  color = 'text',
  size = 'regular',
  fill,
  accessibilityLabel,
  testID,
}: IconProps) {
  const glyph = (
    <Glyph
      testID={testID}
      size={iconSize[size]}
      color={colors[color]}
      fill={fill ? colors[fill] : 'none'}
      strokeWidth={ICON_STROKE}
      absoluteStrokeWidth
    />
  );
  // Accessibility props go on a View: react-native-svg passes them to the DOM on web.
  if (accessibilityLabel === undefined) {
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {glyph}
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {glyph}
    </View>
  );
}
