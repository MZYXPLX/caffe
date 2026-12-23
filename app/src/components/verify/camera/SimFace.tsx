// A drawn face for the simulated camera: a marked placeholder, never a picture of a person. It turns
// as a mirror shows it, so the person's own left is the left of the screen.
import { StyleSheet, View } from 'react-native';

import { colors, radii, space } from '../../../theme';
import { Text } from '../../ui';

const WIDE = 96;
const TALL = 124;
/** How far the eyes and the nose move across the head at a full turn. */
const ACROSS = 26;

export function SimFace({
  yaw,
  faces = 1,
  words = 'Simulated camera',
}: {
  /** Degrees towards the person's own left. */
  yaw: number;
  faces?: 0 | 1 | 2;
  words?: string;
}) {
  const shift = -Math.max(-1, Math.min(1, yaw / 45)) * ACROSS;
  return (
    <View style={styles.scene} testID="sim-face">
      <View style={styles.row}>
        {Array.from({ length: faces }, (_, i) => (
          <View key={i} style={styles.head}>
            <View style={[styles.eyes, { transform: [{ translateX: shift }] }]}>
              <View style={styles.eye} />
              <View style={styles.eye} />
            </View>
            <View style={[styles.nose, { transform: [{ translateX: shift * 1.3 }] }]} />
          </View>
        ))}
      </View>
      <View style={styles.words}>
        <Text variant="label" color="textMuted">
          {words}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  row: { flexDirection: 'row', gap: space[4] },
  head: {
    width: WIDE,
    height: TALL,
    borderRadius: radii.card,
    backgroundColor: colors.textMuted,
    alignItems: 'center',
    paddingTop: 44,
    overflow: 'hidden',
  },
  eyes: { flexDirection: 'row', gap: space[5] },
  eye: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bg },
  nose: { width: 8, height: 20, marginTop: 6, borderRadius: 4, backgroundColor: colors.bg },
  words: { position: 'absolute', bottom: space[2], alignSelf: 'center' },
});
