// The route to a café on the map, with a small card over it (canvas 3b). "Route" on the café
// sheet or page leads here; swipe the card up, or tap it, to get the sheet back.
import { ChevronUp } from 'lucide-react-native';
import { useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { MapCafe } from '../../data';
import { afterSheetDrag, hoursLine, walkText } from '../../lib/cafe';
import { colors, explore, radii, sheet, sheetShadow, space, tapTarget } from '../../theme';
import { Heading, Icon, Text } from '../ui';

export function RouteCard({
  cafe,
  now,
  onOpen,
  onClose,
  onLayout,
}: {
  cafe: MapCafe;
  now: number;
  onOpen: () => void;
  onClose: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          const next = afterSheetDrag(g.dy, g.vy);
          if (next === 'open') onOpen();
          if (next === 'close') onClose();
        },
      }),
    [onOpen, onClose],
  );

  const facts = [walkText(cafe.walkMinutes), hoursLine(cafe, now), `${cafe.slots}-punch card`]
    .filter(Boolean)
    .join(' · ');

  return (
    <View testID="route-card" style={styles.card} onLayout={onLayout} {...pan.panHandlers}>
      <View style={styles.handle} />
      <View style={styles.nameRow}>
        <Heading level="cafeName" style={styles.name}>
          {cafe.name}
        </Heading>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${cafe.name}`}
          onPress={onOpen}
          style={styles.open}
        >
          <Icon icon={ChevronUp} color="pink" />
        </Pressable>
      </View>
      <Text variant="small" color="textMuted">
        {facts}
      </Text>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.link}>
        <Text variant="label" weight="semibold" color="pink">
          Swipe up to get to know this café
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.cardGap,
    paddingTop: 10,
    paddingHorizontal: space[5],
    paddingBottom: 6,
    gap: 6,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handle: {
    alignSelf: 'center',
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    marginBottom: space[2],
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  name: {
    flexShrink: 1,
  },
  open: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    marginRight: -space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  link: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
});
