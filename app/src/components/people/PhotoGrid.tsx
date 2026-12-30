// Your photos on Edit your page (7.23): two piles of three. Hold a photo and drag it to change the order,
// or to move it to the other pile while that has room; a screen reader does the same with actions. The
// first of a pile is the one on top.
import { ImageOff, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PAGE_LIMITS, type PagePhoto, type PhotoPile, type PhotoPiles } from '../../data';
import type { PhotoUpload } from '../../lib/pageChanges';
import { photoBand, radii, screenGutter, space, tapTarget } from '../../theme';
import { Icon, PressableScale, Text } from '../ui';
import { PILES } from './PersonPageView';
import { FramePhoto, FramePlus, Polaroid } from './Polaroid';

const COLUMNS = PAGE_LIMITS.pile;
const GAP = space[3];
/** Held this long, a photo comes off the page. */
const HOLD_MS = 300;

/** A place in one of the piles, from 0. */
export type Place = { pile: PhotoPile; at: number };
export type Counts = Record<PhotoPile, number>;

const otherPile = (pile: PhotoPile): PhotoPile => (pile === 'coffee' ? 'activities' : 'coffee');

/**
 * The place a photo is over after moving this far from `from`. `step` is from one photo to the next, and
 * `apart` from one pile down to the other. A full pile takes no more: the photo stays in its own. Pure.
 */
export function placeAfter(
  from: Place,
  x: number,
  y: number,
  { step, apart }: { step: number; apart: number },
  counts: Counts,
): Place {
  const other = otherPile(from.pile);
  const down = from.pile === 'coffee' ? y : -y;
  const across = down > apart / 2 && counts[other] < COLUMNS;
  // In the other pile it can also go last; in its own the last place is taken by one of them.
  const last = across ? counts[other] : counts[from.pile] - 1;
  const at = Math.min(Math.max(from.at + Math.round(x / step), 0), last);
  return { pile: across ? other : from.pile, at };
}

/** Every photo of the page once, with this one moved. Null: it stays where it is. Pure. */
export function moved(photos: readonly PagePhoto[], from: Place, to: Place): PhotoPiles | null {
  if (to.pile === from.pile && to.at === from.at) return null;
  const piles: PhotoPiles = { coffee: [], activities: [] };
  for (const photo of photos) piles[photo.pile].push(photo.id);
  const [id] = piles[from.pile].splice(from.at, 1);
  if (id === undefined) return null;
  piles[to.pile].splice(to.at, 0, id);
  return piles;
}

export function PhotoGrid({
  photos,
  upload,
  onAdd,
  onRemove,
  onArrange,
  onRetry,
}: {
  photos: PagePhoto[];
  /** The one that is being added, or could not be. */
  upload: PhotoUpload | null;
  onAdd: (pile: PhotoPile) => void;
  onRemove: (photo: PagePhoto) => void;
  onArrange: (piles: PhotoPiles) => void;
  onRetry: () => void;
}) {
  const screen = useWindowDimensions().width;
  // It fills the page; once it is laid out it says so itself.
  const [measured, setWidth] = useState<number | null>(null);
  const width = measured ?? screen - 2 * screenGutter(screen);
  const [tops, setTops] = useState<Counts>({ coffee: 0, activities: 0 });
  // The pile a photo is held from lies over the other one.
  const [held, setHeld] = useState<PhotoPile | null>(null);
  const tile = Math.max(0, Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS));
  const inPile = (pile: PhotoPile) => photos.filter((photo) => photo.pile === pile);
  const counts = { coffee: inPile('coffee').length, activities: inPile('activities').length };
  // One that is on its way takes a place already.
  const taken = {
    coffee: counts.coffee + (upload?.pile === 'coffee' ? 1 : 0),
    activities: counts.activities + (upload?.pile === 'activities' ? 1 : 0),
  };
  const grid = { step: tile + GAP, apart: Math.abs(tops.activities - tops.coffee) };
  const move = (from: Place, to: Place) => {
    const piles = moved(photos, from, to);
    if (piles) onArrange(piles);
  };
  return (
    <View
      style={styles.piles}
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      testID="photo-grid"
    >
      {PILES.map(({ key: pile, name }) => {
        const own = inPile(pile);
        const other = PILES.find((one) => one.key !== pile)!;
        return (
          <View
            key={pile}
            style={[styles.pile, held === pile ? styles.over : null]}
            onLayout={(e: LayoutChangeEvent) => {
              const { y } = e.nativeEvent.layout;
              setTops((now) => (now[pile] === y ? now : { ...now, [pile]: y }));
            }}
          >
            <View style={styles.head}>
              <Text weight="semibold" accessibilityRole="header" style={styles.shrink}>
                {name}
              </Text>
              <Text variant="label" color="textMuted" tabular testID={`pile-count-${pile}`}>
                {`${own.length} of ${COLUMNS}`}
              </Text>
            </View>
            <View style={styles.row}>
              {own.map((photo, i) => (
                <PhotoTile
                  key={photo.id}
                  photo={photo}
                  name={name}
                  place={{ pile, at: i }}
                  count={own.length}
                  other={taken[other.key] < COLUMNS ? other.name : null}
                  width={tile}
                  onHold={setHeld}
                  onDrop={(x, y) =>
                    move({ pile, at: i }, placeAfter({ pile, at: i }, x, y, grid, taken))
                  }
                  onMove={(to) => move({ pile, at: i }, to)}
                  otherLast={{ pile: other.key, at: counts[other.key] }}
                  onRemove={() => onRemove(photo)}
                />
              ))}
              {upload?.pile === pile ? (
                <UploadTile upload={upload} width={tile} onRetry={onRetry} />
              ) : null}
              {Array.from({ length: Math.max(0, COLUMNS - taken[pile]) }, (_, i) => (
                <PressableScale
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`Add a photo to ${name}`}
                  onPress={() => onAdd(pile)}
                  testID={i === 0 ? `photo-add-${pile}` : undefined}
                >
                  <Polaroid
                    width={tile}
                    dark
                    foot={
                      <Text
                        variant="label"
                        weight="semibold"
                        color="bg"
                        maxFontSizeMultiplier={1.2}
                      >
                        Add
                      </Text>
                    }
                  >
                    <FramePlus small />
                  </Polaroid>
                </PressableScale>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function PhotoTile({
  photo,
  name,
  place,
  count,
  other,
  otherLast,
  width,
  onHold,
  onDrop,
  onMove,
  onRemove,
}: {
  photo: PagePhoto;
  name: string;
  place: Place;
  /** In this pile. */
  count: number;
  /** The other pile while it has room, else null. */
  other: string | null;
  otherLast: Place;
  width: number;
  onHold: (pile: PhotoPile | null) => void;
  onDrop: (x: number, y: number) => void;
  onMove: (to: Place) => void;
  onRemove: () => void;
}) {
  const { pile, at } = place;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const held = useSharedValue(0);
  // The gesture's config is made once: it is sent to the phone whenever it changes.
  const latest = useRef({ onDrop, onHold, pile });
  useEffect(() => {
    latest.current = { onDrop, onHold, pile };
  });
  const config = useMemo(() => {
    const land = (dx: number, dy: number) => latest.current.onDrop(dx, dy);
    const hold = (on: boolean) => latest.current.onHold(on ? latest.current.pile : null);
    return {
      testID: `drag-${photo.id}`,
      activateAfterLongPress: HOLD_MS,
      onActivate: () => {
        'worklet';
        held.set(1);
        scheduleOnRN(hold, true);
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
        if (held.get()) scheduleOnRN(hold, false);
        held.set(0);
        x.set(0);
        y.set(0);
      },
    };
  }, [held, photo.id, x, y]);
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
    ...(other ? [{ name: 'other', label: `Move to ${other}` }] : []),
  ];
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={look}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${name} photo ${at + 1} of ${count}${at === 0 ? ', on top' : ''}`}
          accessibilityActions={actions}
          onAccessibilityAction={(event: AccessibilityActionEvent) => {
            const { actionName } = event.nativeEvent;
            if (actionName === 'other') onMove(otherLast);
            else onMove({ pile, at: actionName === 'earlier' ? at - 1 : at + 1 });
          }}
          testID={`edit-photo-${pile}-${at + 1}`}
        >
          <Polaroid width={width}>
            <FramePhoto photo={photo} small />
          </Polaroid>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name} photo ${at + 1}`}
          onPress={onRemove}
          style={styles.remove}
          testID={`remove-photo-${pile}-${at + 1}`}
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
  width,
  onRetry,
}: {
  upload: PhotoUpload;
  width: number;
  onRetry: () => void;
}) {
  if (upload.status === 'adding') {
    return (
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel="Adding your photo"
        testID="photo-adding"
      >
        <Polaroid width={width}>
          <Text variant="label" color="textMuted" maxFontSizeMultiplier={1.4}>
            Adding
          </Text>
        </Polaroid>
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Could not add. Try again"
      onPress={onRetry}
      testID="photo-failed"
    >
      <Polaroid width={width}>
        <Icon icon={ImageOff} color="danger" />
        <Text variant="label" color="danger" maxFontSizeMultiplier={1.2} style={styles.centred}>
          Could not add. Try again
        </Text>
      </Polaroid>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  piles: { gap: space[4] },
  pile: { gap: 10 },
  over: { zIndex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space[3],
  },
  row: { flexDirection: 'row', gap: GAP },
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
    margin: 11,
    borderRadius: radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: photoBand,
  },
  centred: { textAlign: 'center' },
});
