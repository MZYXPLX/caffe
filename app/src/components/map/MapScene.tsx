// The drawn map for one camera: the Skia scene, and over it the labels and a tap target on every
// hut. It runs past the view on every side, so a drag or a pinch shows map and not blank.
import { Pressable, StyleSheet, View } from 'react-native';

import type { Explore } from '../../data';
import { spokenCafe } from '../../lib/map/cafes';
import type { Camera, Point } from '../../lib/map/geo';
import { gridPaths } from '../../lib/map/grid';
import type { Scene, SceneHut, SceneLabel } from '../../lib/map/scene';
import {
  borderWidth,
  colors,
  explore as size,
  radii,
  space,
  tapTarget,
  type ColorToken,
} from '../../theme';
import { Text } from '../ui';
import { hutLook } from './hutLook';
import { hutPlace } from './hutView';
import { MapCanvasLoader } from './MapCanvasLoader';

/** Room for a label above its anchor at the largest text. */
const LABEL_ROOM = 80;
const LABEL_SPAN = 320;

export type MapSceneProps = {
  scene: Scene;
  explore: Explore;
  camera: Camera;
  anchor: Point;
  view: { width: number; height: number };
  routeProgress: number;
  onHut: (hut: SceneHut) => void;
};

export function MapScene({
  scene,
  explore,
  camera,
  anchor,
  view,
  routeProgress,
  onHut,
}: MapSceneProps) {
  const over = size.overdraw;
  const layer = { width: view.width + over * 2, height: view.height + over * 2 };
  const shift = (at: Point) => ({ x: at.x + over, y: at.y + over });
  const huts = scene.huts
    .map((hut) => ({ hut, ...hutPlace(shift(hut.at), hut.width) }))
    .filter(
      (h) =>
        h.left + h.width > 0 &&
        h.left < layer.width &&
        h.top + h.height > 0 &&
        h.top < layer.height,
    );
  const byId = new Map(scene.huts.map((hut) => [hut.id, hut]));
  const you = scene.you ? shift(scene.you) : null;

  return (
    <View style={[styles.layer, { left: -over, top: -over }, layer]}>
      <MapCanvasLoader
        grid={gridPaths(camera, shift(anchor), layer)}
        route={scene.route ? { points: scene.route.map(shift), progress: routeProgress } : null}
        you={you}
        huts={huts.map(({ hut, left, top, scale }) => ({
          id: hut.id,
          left,
          top,
          scale,
          look: hutLook({
            tone: hut.tone,
            closed: hut.closed,
            selected: hut.selected,
            rewardReady: hut.rewardReady,
            cluster: hut.cluster !== null,
          }),
        }))}
      />
      {scene.areas.map((area) => (
        <Centred key={area.name} at={shift(area.at)}>
          <Text variant="tab" color="textMuted" maxFontSizeMultiplier={size.maxLabelScale}>
            {area.name}
          </Text>
        </Centred>
      ))}
      {you ? (
        <View
          style={[
            styles.youLabel,
            { left: you.x - LABEL_SPAN / 2, top: you.y + size.youHeight / 2 },
          ]}
        >
          <Text variant="tab" color="textMuted" maxFontSizeMultiplier={size.maxLabelScale}>
            You are here
          </Text>
        </View>
      ) : null}
      {huts.map(({ hut, left, top, width, height }) => {
        const wide = Math.max(width, tapTarget.regular);
        return (
          <Pressable
            key={hut.id}
            testID={`hut-${hut.id}`}
            accessibilityRole="button"
            accessibilityLabel={
              hut.cluster
                ? `${hut.cluster.label}, zoom in`
                : spokenCafe(hut.cafe!, explore.clock, hut.selected)
            }
            accessibilityState={{ selected: hut.selected }}
            onPress={() => onHut(hut)}
            style={{
              position: 'absolute',
              left: left - (wide - width) / 2,
              top,
              width: wide,
              height: Math.max(height, tapTarget.regular),
            }}
          />
        );
      })}
      {scene.labels.map((label) => (
        <Label
          key={label.id}
          label={label}
          at={shift(label.at)}
          onPress={() => onHut(byId.get(label.id)!)}
        />
      ))}
    </View>
  );
}

/** Centres its child on a point across, with the child's bottom on it. */
function Centred({ at, children }: { at: Point; children: React.ReactNode }) {
  return (
    <View style={[styles.centred, { left: at.x - LABEL_SPAN / 2, top: at.y - LABEL_ROOM }]}>
      {children}
    </View>
  );
}

/** Outlined in the hut's colour; filled when selected; grey when closed (canvas map labels). */
function Label({ label, at, onPress }: { label: SceneLabel; at: Point; onPress: () => void }) {
  const { tone, filled, diamond } = label;
  const accent: ColorToken = tone === 'muted' ? 'line' : tone;
  return (
    <Centred at={at}>
      {/* The hut under it says all of this to a screen reader. */}
      <Pressable
        testID={`label-${label.id}`}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        onPress={onPress}
        style={[
          styles.label,
          { borderColor: colors[accent], backgroundColor: colors[filled ? accent : 'bg'] },
        ]}
      >
        {diamond ? <View style={[styles.diamond, filled ? styles.diamondFilled : null]} /> : null}
        <Text
          variant="label"
          weight={filled ? 'semibold' : 'regular'}
          color={filled ? 'onNeon' : tone === 'muted' ? 'textMuted' : tone}
          maxFontSizeMultiplier={size.maxLabelScale}
          numberOfLines={1}
        >
          {label.text}
        </Text>
      </Pressable>
    </Centred>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
  },
  centred: {
    position: 'absolute',
    width: LABEL_SPAN,
    height: LABEL_ROOM,
    alignItems: 'center',
    justifyContent: 'flex-end',
    pointerEvents: 'box-none',
  },
  youLabel: {
    position: 'absolute',
    width: LABEL_SPAN,
    alignItems: 'center',
    pointerEvents: 'none',
    paddingTop: space[1],
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.chip,
  },
  diamond: {
    width: 7,
    height: 7,
    marginRight: space[2],
    backgroundColor: colors.lime,
    transform: [{ rotate: '45deg' }],
  },
  diamondFilled: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.onNeon,
  },
});
