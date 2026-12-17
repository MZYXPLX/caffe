// The mini map above the ranked list (canvas 5a): a strip of the night map with the first café in
// the list highlighted and labelled, and the next few dimmed around it. It stays in view while the
// list scrolls. Tapping it goes back to the map with that café in front. A picture, not a map:
// the huts stand where the board draws them, not at their real places.
import { Maximize2 } from 'lucide-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { MapCafe } from '../../data';
import { hutTone, isOpen, labelName, rewardReady } from '../../lib/map/cafes';
import { borderWidth, colors, radii, space } from '../../theme';
import { CafeIcon } from '../ui/CafeIcon';
import { Icon, PressableScale, Text } from '../ui';

/** The strip's height, and the board's width the huts' places are drawn for. */
export const MINI_MAP_HEIGHT = 140;
const BOARD_WIDTH = 350;
/** One tile of the ground grid (canvas: 64 by 32). */
const TILE = { width: 64, height: 32 };
const SMALL_HUT = 34;
const FOCUS_HUT = 52;

/** Where the board puts the huts around the one in focus: left and top, on a 350 strip. */
const AROUND = [
  { left: 23, top: 37 },
  { left: 87, top: 97 },
  { left: 197, top: 31 },
  { left: 251, top: 93 },
  { left: 301, top: 43 },
] as const;
const FOCUS = { left: 142, top: 67 };

/** The diamond grid of the ground, tile by tile, across the strip. */
function gridPath(width: number): string {
  const parts: string[] = [];
  for (let y = 0; y < MINI_MAP_HEIGHT; y += TILE.height) {
    for (let x = 0; x < width; x += TILE.width) {
      const midY = y + TILE.height / 2;
      parts.push(
        `M${x} ${midY}L${x + TILE.width / 2} ${y}L${x + TILE.width} ${midY}L${x + TILE.width / 2} ${y + TILE.height}Z`,
      );
    }
  }
  return parts.join('');
}

/** What a screen reader says: "Open the map. Oakline, first in the list, is highlighted". */
export const miniMapLabel = (first: MapCafe | null) =>
  first ? `Open the map. ${first.name}, first in the list, is highlighted` : 'Open the map';

export const MiniMap = memo(function MiniMap({
  cafes,
  rank,
  now,
  onOpen,
}: {
  /** The list's cafés in order: the first is highlighted, the next five stand around it. */
  cafes: MapCafe[];
  /** The first café's rank as the list shows it: "1", or null when it is new. */
  rank: number | null;
  now: number;
  onOpen: () => void;
}) {
  const [width, setWidth] = useState(0);
  const first = cafes[0] ?? null;
  const x = (left: number) => Math.round((left / BOARD_WIDTH) * width);
  const label = first ? `${rank === null ? '' : `${rank} `}${labelName(first)}` : null;
  const tone = first ? hutTone(first) : 'white';

  return (
    <PressableScale
      testID="mini-map"
      accessibilityRole="button"
      accessibilityLabel={miniMapLabel(first)}
      onPress={onOpen}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
      style={styles.strip}
    >
      {width > 0 ? (
        <View
          style={StyleSheet.absoluteFill}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          pointerEvents="none"
        >
          <Svg width={width} height={MINI_MAP_HEIGHT}>
            <Path d={gridPath(width)} fill="none" stroke={colors.line} strokeOpacity={0.6} />
          </Svg>
          {cafes.slice(1, 1 + AROUND.length).map((cafe, k) => {
            const closed = !isOpen(cafe, now);
            return (
              <View
                key={cafe.id}
                style={[
                  styles.hut,
                  { left: x(AROUND[k]!.left), top: AROUND[k]!.top, opacity: closed ? 0.4 : 0.5 },
                ]}
              >
                <CafeIcon
                  cafe={cafe}
                  tone={hutTone(cafe)}
                  closed={closed}
                  rewardReady={rewardReady(cafe)}
                  width={SMALL_HUT}
                />
              </View>
            );
          })}
          {first ? (
            <>
              <View style={[styles.hut, { left: x(FOCUS.left), top: FOCUS.top }]}>
                <CafeIcon
                  cafe={first}
                  tone={tone}
                  closed={!isOpen(first, now)}
                  rewardReady={rewardReady(first)}
                  focused
                  width={FOCUS_HUT}
                />
              </View>
              <View
                style={[
                  styles.labelRow,
                  { left: x(FOCUS.left) + FOCUS_HUT / 2 - width, width: 2 * width },
                ]}
              >
                <Text
                  variant="label"
                  weight="semibold"
                  color="onNeon"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.5}
                  style={[styles.label, { backgroundColor: colors[tone] }]}
                >
                  {label}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      ) : null}
      <View style={styles.open} importantForAccessibility="no-hide-descendants">
        <Icon icon={Maximize2} size="small" />
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  strip: {
    height: MINI_MAP_HEIGHT,
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  hut: {
    position: 'absolute',
  },
  labelRow: {
    position: 'absolute',
    // The label's foot stands on the top of the hut in focus (canvas: 4 below it).
    bottom: MINI_MAP_HEIGHT - FOCUS.top - 4,
    alignItems: 'center',
  },
  label: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.chip,
    overflow: 'hidden',
  },
  open: {
    position: 'absolute',
    right: space[2],
    top: space[2],
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.iconTile,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
