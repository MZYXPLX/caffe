// The frame a photo is placed in before it is added (7.26): drag to move it, pinch to make it
// bigger. The photo always fills the frame, and never grows so far that it looks blurred.
import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  CENTRED,
  coverSize,
  cropOf,
  keepFilled,
  maxScale,
  PHOTO_SHAPE,
  type Crop,
  type Placement,
} from '../../lib/photoCrop';
import type { PickedPhoto } from '../../lib/pickPhoto';
import { borderWidth, colors, radii } from '../../theme';
import { FramePhoto } from './Polaroid';

export function PhotoFrame({
  photo,
  shape = PHOTO_SHAPE,
  inPolaroid = false,
  onCrop,
}: {
  /** Null on the board: a marked placeholder. */
  photo: PickedPhoto | null;
  /** Width over height. */
  shape?: number;
  /** The polaroid around it is its edge, with square corners. */
  inPolaroid?: boolean;
  /** The part in the frame, each time a finger lets go. */
  onCrop: (crop: Crop) => void;
}) {
  const [width, setWidth] = useState(0);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        photo ? 'Your photo, inside the frame' : 'Your photo, placeholder, inside the frame'
      }
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.frame, { aspectRatio: shape }, inPolaroid ? styles.square : null]}
      testID="photo-frame"
    >
      {!photo ? (
        <FramePhoto photo={{ uri: null }} words="Your photo" />
      ) : width > 0 ? (
        <Movable key={photo.uri} photo={photo} shape={shape} width={width} onCrop={onCrop} />
      ) : null}
      {/* Thirds, to help place a face. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.line, styles.upright, { left: '33.33%' }]} />
        <View style={[styles.line, styles.upright, { left: '66.66%' }]} />
        <View style={[styles.line, styles.level, { top: '33.33%' }]} />
        <View style={[styles.line, styles.level, { top: '66.66%' }]} />
        {inPolaroid ? null : <View style={styles.edge} />}
      </View>
    </View>
  );
}

function Movable({
  photo,
  shape,
  width,
  onCrop,
}: {
  photo: PickedPhoto;
  shape: number;
  width: number;
  onCrop: (crop: Crop) => void;
}) {
  const frame = useMemo(() => ({ width, height: width / shape }), [width, shape]);
  const cover = useMemo(() => coverSize(photo, frame), [photo, frame]);
  const most = maxScale(photo, shape);
  const now = useSharedValue<Placement>(CENTRED);
  // Where it was as the fingers went down.
  const from = useSharedValue<Placement>(CENTRED);

  const report = (placement: Placement) => onCrop(cropOf(placement, cover, frame));
  const pan = usePanGesture({
    minDistance: 2,
    averageTouches: true,
    onUpdate: (event) => {
      'worklet';
      const { scale, x, y } = now.get();
      const next = { scale, x: x + event.changeX, y: y + event.changeY };
      now.set(keepFilled(next, cover, frame, most));
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(report, now.get());
    },
  });
  const pinch = usePinchGesture({
    onActivate: () => {
      'worklet';
      from.set(now.get());
    },
    onUpdate: (event) => {
      'worklet';
      const { x, y } = now.get();
      now.set(keepFilled({ scale: from.get().scale * event.scale, x, y }, cover, frame, most));
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(report, now.get());
    },
  });
  const both = useSimultaneousGestures(pan, pinch);
  const look = useAnimatedStyle(() => {
    const { scale, x, y } = now.get();
    return { transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });
  return (
    <GestureDetector gesture={both}>
      <View style={styles.hold}>
        <Animated.View style={[cover, look]}>
          <Image
            source={{ uri: photo.uri }}
            resizeMode="cover"
            style={cover}
            testID="photo-yours"
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: radii.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  square: { borderRadius: 0 },
  hold: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', backgroundColor: colors.line },
  upright: { top: 0, bottom: 0, width: borderWidth.hairline },
  level: { left: 0, right: 0, height: borderWidth.hairline },
  edge: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.card,
    borderWidth: borderWidth.strong,
    borderColor: colors.text,
  },
});
