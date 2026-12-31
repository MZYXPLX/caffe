import { StyleSheet, View } from 'react-native';

import { colors, radii, sheet, space } from '../../theme';

/**
 * Says at the side of what lies over the map that there is more of it than fits: `room` px of `all` are in
 * view, from `offset` on, and they begin `top` px down. It is the app's own: Android draws its bar dark, and
 * there nobody would see it.
 */
export function MoreBar({
  room,
  all,
  offset,
  top,
  testID,
}: {
  room: number;
  all: number;
  offset: number;
  top: number;
  testID: string;
}) {
  const gone = Math.min(Math.max(offset, 0), all - room);
  return (
    <View
      pointerEvents="none"
      style={[styles.bar, { height: (room * room) / all, top: top + (gone * room) / all }]}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    right: space[2],
    width: sheet.handleHeight,
    borderRadius: radii.barThin,
    backgroundColor: colors.textMuted,
  },
});
