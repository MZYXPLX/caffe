// The mini map above the ranked list (8.7): a strip of the board's night street with the first
// café in the list large, lit and labelled, and the next one dimmed up the street. It stays in view
// while the list scrolls. Tapping it goes back to the map with that café in front. A picture, not a map:
// the huts stand where the board draws them, not at their real places.
import { Maximize2 } from 'lucide-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { MapCafe } from '../../data';
import { cafeIconHeight } from '../../lib/cafeIcon';
import { hutTone, isOpen, labelName, rewardReady } from '../../lib/map/cafes';
import { borderWidth, colors, radii, space } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { miniMap } from '../map/streets/miniMap';
import { CafeIcon } from '../ui/CafeIcon';
import { Icon, PressableScale, Text } from '../ui';

/** The strip's height; the board draws it 350 wide. */
export const MINI_MAP_HEIGHT = 140;
/** A café in the scene is 96 wide (the map's size), its ground this far into its drawing. */
const HUT = { width: 96, groundX: 56 / 112, groundY: 88 / 118 };
/**
 * Where the board's scene stands its cafés on the ground, in the scene's own units: the first in
 * the list at the front, the next one up the street behind it (canvas ExploreList).
 */
const FOCUS_GROUND = { x: 402, y: 500 };
const NEXT_GROUND = { x: 498, y: 404 };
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
  const next = cafes[1] ?? null;
  const label = first ? `${rank === null ? '' : `${rank} `}${labelName(first)}` : null;
  const tone = first ? hutTone(first) : 'white';

  // The scene covers the strip and stays centred on it, at the board's size on a 350 strip.
  const [viewX, viewY, viewW, viewH] = miniMap.view;
  const scale = Math.max(width / viewW, MINI_MAP_HEIGHT / viewH);
  const sceneLeft = (width - viewW * scale) / 2;
  const sceneTop = (MINI_MAP_HEIGHT - viewH * scale) / 2;
  const hutWidth = HUT.width * scale;
  const hutHeight = cafeIconHeight(hutWidth);
  const at = (ground: { x: number; y: number }) => ({
    left: sceneLeft + (ground.x - viewX) * scale - HUT.groundX * hutWidth,
    top: sceneTop + (ground.y - viewY) * scale - HUT.groundY * hutHeight,
  });
  const focusAt = at(FOCUS_GROUND);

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
          <View
            style={{
              position: 'absolute',
              left: sceneLeft,
              top: sceneTop,
              width: viewW * scale,
              height: viewH * scale,
            }}
          >
            <StreetCanvasLoader scene={miniMap} width={viewW * scale} height={viewH * scale} />
          </View>
          {next ? (
            <View style={[styles.hut, at(NEXT_GROUND), { opacity: 0.5 }]}>
              <CafeIcon
                cafe={next}
                tone={hutTone(next)}
                closed={!isOpen(next, now)}
                rewardReady={rewardReady(next)}
                width={hutWidth}
              />
            </View>
          ) : null}
          {first ? (
            <>
              <View style={[styles.hut, focusAt]}>
                <CafeIcon
                  cafe={first}
                  tone={tone}
                  closed={!isOpen(first, now)}
                  rewardReady={rewardReady(first)}
                  focused
                  width={hutWidth}
                />
              </View>
              <View
                style={[
                  styles.labelRow,
                  {
                    left: focusAt.left + hutWidth / 2 - width,
                    width: 2 * width,
                    // The label's foot stands on the top of the café in focus (canvas).
                    bottom: MINI_MAP_HEIGHT - focusAt.top,
                  },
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
