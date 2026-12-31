// The map's bubble in the pink of a punch: with a cup, for a punch (9.3, 10.2), or a star, for a full card (9.4).
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BUBBLE } from '../../lib/map/bubbles';
import { colors } from '../../theme';
import { BUBBLE_SHAPE } from '../map/Bubbles';
import { Sparkle } from '../ui';
import { Cup } from '../ui/Cup';

/** How tall it is, down to its point. */
export const pinHeight = (wide: number) => (wide * BUBBLE.height) / BUBBLE.width;

export function PunchPin({ kind, wide }: { kind: 'cup' | 'star'; wide: number }) {
  const inside = Math.round(wide * 0.52);
  return (
    <View style={{ width: wide, height: pinHeight(wide) }}>
      <Svg width={wide} height={pinHeight(wide)} viewBox={`0 0 ${BUBBLE.width} ${BUBBLE.height}`}>
        <Path
          d={BUBBLE_SHAPE}
          fill={colors.bg}
          stroke={colors.pink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={[styles.inside, { height: wide }]}>
        {kind === 'star' ? (
          <Sparkle size={Math.round(inside * 0.86)} />
        ) : (
          <Cup size={inside} color={colors.pink} full={false} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inside: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
