// Your photos on Edit your page (7.23): six places in rows of three. Hold a photo and drag it to
// change the order; a screen reader moves it with two actions instead. The first is the main one.
import { ImageOff, Plus, X } from 'lucide-react-native';
import { useMemo, useRef, useState, useEffect } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PAGE_LIMITS, type PagePhoto } from '../../data';
import type { PhotoUpload } from '../../lib/pageChanges';
import { PHOTO_SHAPE } from '../../lib/photoCrop';
import { borderWidth, colors, photoBand, radii, space, tapTarget } from '../../theme';
import { Icon, PressableScale, Text } from '../ui';
import { PhotoFill } from './parts';

const COLUMNS = 3;
const GAP = 10;
/** Held this long, a photo comes off the page. */
const HOLD_MS = 300;

/** The place a photo is over after moving this far from `from`. Pure. */
export function placeAfter(
  from: number,
  x: number,
  y: number,
  tile: { width: number; height: number },
  count: number,
): number {
  const clamp = (n: number, most: number) => Math.min(Math.max(n, 0), most);
  const column = clamp((from % COLUMNS) + Math.round(x / (tile.width + GAP)), COLUMNS - 1);
  const row = clamp(
    Math.floor(from / COLUMNS) + Math.round(y / (tile.height + GAP)),
    Math.floor((count - 1) / COLUMNS),
  );
  return clamp(row * COLUMNS + column, count - 1);
}

export const moved = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const rest = list.filter((_, i) => i !== from);
  return [...rest.slice(0, to), list[from]!, ...rest.slice(to)];
};

export function PhotoGrid({
  photos,
  upload,
  onAdd,
  onRemove,
  onOrder,
  onRetry,
}: {
  photos: PagePhoto[];
  /** The one that is being added, or could not be. */
  upload: PhotoUpload | null;
  onAdd: () => void;
  onRemove: (photo: PagePhoto, at: number) => void;
  onOrder: (ids: string[]) => void;
  onRetry: () => void;
}) {
  const [width, setWidth] = useState(0);
  const tileWidth = Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS);
  const tile = { width: tileWidth, height: Math.round(tileWidth / PHOTO_SHAPE) };
  const taken = photos.length + (upload ? 1 : 0);
  const empty = Math.max(0, PAGE_LIMITS.photos - taken - 1);
  const move = (from: number, to: number) => {
    if (to !== from && to >= 0 && to < photos.length) {
      onOrder(moved(photos, from, to).map((p) => p.id));
    }
  };
  return (
    <View
      style={styles.grid}
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      testID="photo-grid"
    >
      {photos.map((photo, i) => (
        <PhotoTile
          key={photo.id}
          photo={photo}
          at={i}
          count={photos.length}
          tile={width ? tile : null}
          onMove={(to) => move(i, to)}
          onRemove={() => onRemove(photo, i)}
        />
      ))}
      {upload ? <UploadTile upload={upload} size={width ? tile : null} onRetry={onRetry} /> : null}
      {taken < PAGE_LIMITS.photos ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          onPress={onAdd}
          style={[styles.tile, width ? tile : styles.third, styles.add]}
          testID="photo-add"
        >
          <Icon icon={Plus} />
          <Text variant="label" weight="semibold">
            Add
          </Text>
        </PressableScale>
      ) : null}
      {Array.from({ length: empty }, (_, i) => (
        <View key={i} style={[styles.tile, width ? tile : styles.third, styles.empty]} />
      ))}
    </View>
  );
}

function PhotoTile({
  photo,
  at,
  count,
  tile,
  onMove,
  onRemove,
}: {
  photo: PagePhoto;
  at: number;
  count: number;
  tile: { width: number; height: number } | null;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const held = useSharedValue(0);
  // The gesture's config is made once: it is sent to the phone whenever it changes.
  const drop = useRef<(dx: number, dy: number) => void>(() => {});
  useEffect(() => {
    drop.current = (dx, dy) => {
      if (tile) onMove(placeAfter(at, dx, dy, tile, count));
    };
  });
  const config = useMemo(() => {
    const land = (dx: number, dy: number) => drop.current(dx, dy);
    return {
      activateAfterLongPress: HOLD_MS,
      onActivate: () => {
        'worklet';
        held.set(1);
      },
      onUpdate: (event: { translationX: number; translationY: number }) => {
        'worklet';
        x.set(event.translationX);
        y.set(event.translationY);
      },
      onDeactivate: (event: { translationX: number; translationY: number }) => {
        'worklet';
        scheduleOnRN(land, event.translationX, event.translationY);
      },
      onFinalize: () => {
        'worklet';
        held.set(0);
        x.set(0);
        y.set(0);
      },
    };
  }, [held, x, y]);
  const pan = usePanGesture(config);
  // The photo stays under the finger, on top of the others.
  const look = useAnimatedStyle(() => ({
    zIndex: held.get(),
    elevation: held.get(),
    opacity: held.get() ? 0.88 : 1,
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }));

  const actions = [
    ...(at > 0 ? [{ name: 'earlier', label: 'Move earlier' }] : []),
    ...(at < count - 1 ? [{ name: 'later', label: 'Move later' }] : []),
  ];
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.tile, styles.filled, tile ?? styles.third, look]}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Photo ${at + 1} of ${count}${at === 0 ? ', main photo' : ''}`}
          accessibilityActions={actions}
          onAccessibilityAction={(event: AccessibilityActionEvent) =>
            onMove(event.nativeEvent.actionName === 'earlier' ? at - 1 : at + 1)
          }
          style={styles.fill}
          testID={`edit-photo-${at + 1}`}
        >
          <PhotoFill photo={photo} size="regular" />
          {at === 0 ? (
            <View style={styles.mainMark}>
              <Text variant="tab" weight="semibold" style={styles.centred}>
                Main photo
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove photo ${at + 1}`}
          onPress={onRemove}
          style={styles.remove}
          testID={`remove-photo-${at + 1}`}
        >
          <View style={styles.cross}>
            <Icon icon={X} size="small" />
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function UploadTile({
  upload,
  size,
  onRetry,
}: {
  upload: PhotoUpload;
  size: { width: number; height: number } | null;
  onRetry: () => void;
}) {
  if (upload.status === 'adding') {
    return (
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel="Adding your photo"
        style={[styles.tile, styles.filled, size ?? styles.third]}
        testID="photo-adding"
      >
        <Text variant="label" color="textMuted">
          Adding
        </Text>
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Could not add. Try again"
      onPress={onRetry}
      style={[styles.tile, styles.filled, size ?? styles.third]}
      testID="photo-failed"
    >
      <Icon icon={ImageOff} color="danger" />
      <Text variant="label" color="danger" style={styles.centred}>
        Could not add. Try again
      </Text>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
  },
  // Until the grid knows its width.
  third: { width: '30%', aspectRatio: PHOTO_SHAPE },
  filled: { backgroundColor: colors.surfaceInner, overflow: 'hidden' },
  fill: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
  },
  empty: { borderWidth: borderWidth.hairline, borderStyle: 'dashed', borderColor: colors.line },
  remove: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'flex-end',
  },
  cross: {
    width: 28,
    height: 28,
    margin: 6,
    borderRadius: radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: photoBand,
  },
  mainMark: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: space[1],
    paddingHorizontal: space[2],
    backgroundColor: photoBand,
  },
  centred: { textAlign: 'center' },
});
