// The Map and List switch on the ranked list (canvas 5a). Tapping Map slides the selected segment
// across on the snap spring while the screen cross-fades back to the map (canvas Motion, "Map and
// List"); with less motion it cuts. Both segments are as wide as the wider one, so the selected
// one only moves: nothing changes its width.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { settleTo } from '../../lib/motion';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { Text } from '../ui';

export type ExploreView = 'map' | 'list';

const SEGMENTS: { key: ExploreView; label: string }[] = [
  { key: 'map', label: 'Map' },
  { key: 'list', label: 'List' },
];

/** The padding inside the switch, around its segments (canvas: 3). */
const INSET = 3;
/** A segment's height: with the inset, the switch is a 48 tap target. */
const SEGMENT_HEIGHT = tapTarget.regular - 2 * INSET;

export function ViewSwitch({
  current,
  reduceMotion,
  onChange,
}: {
  current: ExploreView;
  reduceMotion: boolean;
  onChange: (view: ExploreView) => void;
}) {
  const [shown, setShown] = useState(current);
  const [widths, setWidths] = useState<Record<ExploreView, number>>({ map: 0, list: 0 });
  const width = Math.max(widths.map, widths.list);
  const place = useSharedValue(SEGMENTS.findIndex((s) => s.key === current));

  useEffect(() => {
    place.set(
      settleTo(
        SEGMENTS.findIndex((s) => s.key === shown),
        'snap',
        reduceMotion,
      ),
    );
  }, [place, shown, reduceMotion]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: place.value * width }] }));

  const measure = (key: ExploreView) => (event: LayoutChangeEvent) => {
    const w = Math.ceil(event.nativeEvent.layout.width);
    setWidths((before) => (before[key] >= w ? before : { ...before, [key]: w }));
  };

  return (
    <View accessibilityRole="tablist" accessibilityLabel="View" style={styles.switch}>
      {width > 0 ? (
        <Animated.View
          testID="view-switch-selected"
          pointerEvents="none"
          style={[styles.selected, { width }, slide]}
        />
      ) : null}
      {SEGMENTS.map(({ key, label }) => {
        const selected = key === shown;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (key === shown) return;
              setShown(key);
              onChange(key);
            }}
            onLayout={measure(key)}
            style={[styles.segment, width > 0 ? { minWidth: width } : null]}
          >
            <Text variant="label" weight={selected ? 'semibold' : 'regular'}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    padding: INSET,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  selected: {
    position: 'absolute',
    left: INSET,
    top: INSET,
    bottom: INSET,
    borderRadius: radii.switchSegment,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  segment: {
    minHeight: SEGMENT_HEIGHT,
    paddingHorizontal: space[3] + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
