// The white rounds that stand for people at a café (5.16): a friend's picture inside a white edge, or the
// first letter of the name, or how many more there are. Never like a community's mark, which is dark.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { FriendTag } from '../../data';
import { letterOf } from '../../lib/beingHere';
import { circle, colors } from '../../theme';
import { Picture, Text } from '../ui';

/** On the map, in Home's scene, and in the line of a café's box, sheet and page. */
const SIZES = {
  map: { size: 36, edge: 3, letter: 'body', count: 'body' },
  scene: { size: 45, edge: 3.75, letter: 'stepper', count: 'topBar' },
  line: { size: 20, edge: 1.5, letter: 'tab', count: 'tab' },
} as const;

export type FaceSize = keyof typeof SIZES;

/**
 * The white round. It keeps its size with large text, and so does what is in it: the words beside it, or
 * the café's own, grow. (A most of 1 would still let its line grow, and the letter sink.)
 */
export function Round({ size, children }: { size: FaceSize; children: ReactNode }) {
  const px = SIZES[size].size;
  return (
    <View style={[styles.round, { width: px, height: px, borderRadius: circle(px) }]}>
      {children}
    </View>
  );
}

export function FriendFace({
  friend,
  size,
}: {
  friend: Pick<FriendTag, 'name' | 'photo'>;
  size: FaceSize;
}) {
  const [gone, setGone] = useState<string | null>(null);
  const look = SIZES[size];
  return (
    <Round size={size}>
      {friend.photo && gone !== friend.photo ? (
        <Picture
          uri={friend.photo}
          face={look.size - 2 * look.edge}
          onGone={() => setGone(friend.photo)}
        />
      ) : (
        <Text variant={look.letter} weight="semibold" color="onNeon" allowFontScaling={false}>
          {letterOf(friend.name)}
        </Text>
      )}
    </Round>
  );
}

export const CountFace = ({ more, size }: { more: number; size: FaceSize }) => (
  <Round size={size}>
    <Text
      variant={SIZES[size].count}
      weight="semibold"
      color="onNeon"
      tabular
      allowFontScaling={false}
    >
      {`+${more}`}
    </Text>
  </Round>
);

const styles = StyleSheet.create({
  round: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.text,
  },
});
