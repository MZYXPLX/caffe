import Svg, { Path } from 'react-native-svg';

import { colors, ICON_STROKE } from '../../theme';

/**
 * The four-point sparkle on a reward (canvas 7b and 8c). Pink: rewards only, or `bg` on a pink
 * bar (canvas 13). Decorative.
 */
export function Sparkle({ size = 20, color = 'pink' }: { size?: number; color?: 'pink' | 'bg' }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors[color]}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" />
    </Svg>
  );
}
