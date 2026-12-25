// The Commotion mark on its own (3.13): the free seat, a round table that is also a C, in white with
// no square behind it. The drawing is design/logo/mark-white.svg as it is: never redraw or turn it.
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors, logo } from '../../theme';

/** Says nothing by itself: the title beside it does. It stays this size at every text size. */
export const LogoMark = () => (
  <Svg testID="logo-mark" width={logo.mark} height={logo.mark} viewBox="0 0 701 650">
    <G transform="translate(-150 -175) scale(10)">
      <Path
        d="M64.23 31.42 A25 25 0 1 0 64.23 68.58"
        fill="none"
        stroke={colors.text}
        strokeWidth={15}
        strokeLinecap="round"
      />
      <Circle cx={76.5} cy={50} r={8.6} fill={colors.text} />
    </G>
  </Svg>
);
