// The top of the full page while the café's surface travels to it. The big picture of the café rides with the
// map, so that the café in it lies on the café on the map until both are in place; the bubbles of who is there
// go over it at their own size; and the bar with Back comes last.
import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { comes } from '../../../lib/cafeSurface/move';
import { bubbleAt, cameraAt, endsShort, groundAt } from '../../../lib/cafeSurface/parts';
import { cafeSurface as motion } from '../../../theme/motion';
import { useStage, type Stage } from './Part';

const { toPage } = motion;

/** The street and the café at the top of the page. `style` is its box, which cuts it. */
export function HeroPicture({
  style,
  height,
  children,
}: {
  style: StyleProp<ViewStyle>;
  height: number;
  children: ReactNode;
}) {
  const stage = useStage();
  if (!stage) return <View style={[style, { height }]}>{children}</View>;
  return (
    <RidingPicture stage={stage} style={style} height={height}>
      {children}
    </RidingPicture>
  );
}

function RidingPicture({
  stage,
  style,
  height,
  children,
}: {
  stage: Stage;
  style: StyleProp<ViewStyle>;
  height: number;
  children: ReactNode;
}) {
  const { place, map, grounds, camera } = stage;
  // On a short phone the sheet stands higher than the picture ends: the picture ends at the surface there.
  const window = useAnimatedStyle(() => {
    const cut = Math.min(0, groundAt(place.value, grounds.value).top - height);
    const short = endsShort(camera.value, grounds.value.width);
    return {
      opacity: comes(map.value - 1, short ? toPage.pictureSooner : toPage.pictureIn),
      transform: [{ translateY: place.value >= 2 ? 0 : cut }],
    };
  });
  const picture = useAnimatedStyle(() => {
    const cut =
      place.value >= 2 ? 0 : Math.min(0, groundAt(place.value, grounds.value).top - height);
    const { x, y, scale } = cameraAt(map.value, camera.value, 0, camera.value.zoom);
    return { transform: [{ translateX: x }, { translateY: y - cut }, { scale }] };
  });
  return (
    <Animated.View style={[style, { height }, window]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fromCorner, picture]}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

/** Who is there, beside the café: from its door on the map to its door in the picture. */
export function HeroPeople({
  left,
  top,
  children,
}: {
  left: number;
  top: number;
  children: ReactNode;
}) {
  const stage = useStage();
  const at = { position: 'absolute', left, top } as const;
  if (!stage) {
    return (
      <View style={at} testID="cafe-hero-people">
        {children}
      </View>
    );
  }
  return (
    <RidingPeople stage={stage} at={at}>
      {children}
    </RidingPeople>
  );
}

function RidingPeople({
  stage,
  at,
  children,
}: {
  stage: Stage;
  at: { position: 'absolute'; left: number; top: number };
  children: ReactNode;
}) {
  const { map, bubble, camera } = stage;
  const { left, top } = at;
  const look = useAnimatedStyle(() => {
    const on = map.value - 1;
    const from = bubble.value;
    if (on <= 0) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    // With no bubble on the map to come from, it comes with the picture.
    if (!from) {
      const shows = comes(on, toPage.pictureIn);
      return { opacity: shows, transform: [{ translateX: 0 }, { translateY: 0 }] };
    }
    const { x, y } = bubbleAt(map.value, from, camera.value, { left, top });
    return { opacity: 1, transform: [{ translateX: x }, { translateY: y }] };
  });
  return (
    <Animated.View style={[at, look]} testID="cafe-hero-people">
      {children}
    </Animated.View>
  );
}

/** Something of the page that comes by the surface's own way: its top bar, and what its buttons stand on. */
export function ComesLast({
  what,
  style,
  children,
}: {
  what: 'topBarIn' | 'footLineIn';
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const stage = useStage();
  if (!stage) return <View style={style}>{children}</View>;
  return (
    <Coming stage={stage} what={what} style={style}>
      {children}
    </Coming>
  );
}

function Coming({
  stage: { place },
  what,
  style,
  children,
}: {
  stage: Stage;
  what: 'topBarIn' | 'footLineIn';
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const share = toPage[what];
  const look = useAnimatedStyle(() => ({ opacity: comes(place.value - 1, share) }));
  return <Animated.View style={[style, look]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  fromCorner: {
    transformOrigin: 'top left',
  },
});
