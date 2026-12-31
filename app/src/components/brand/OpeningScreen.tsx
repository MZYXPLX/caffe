// The opening screen (6.17): the night background and the logo in the middle, over everything from
// the first frame. It waits for nothing but the app itself, and never takes a touch.
import * as SplashScreen from 'expo-splash-screen';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { logoSize } from '../../lib/logo';
import { easing, fadeTo, timeTo } from '../../lib/motion';
import { setOpening, useLogoPlace, useOpening } from '../../lib/opening';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, duration } from '../../theme';
import { LogoPicture } from './LogoPicture';

const SIGN_IN = '/sign-in';

/** `ready`: the app can show its first screen, and draws it under this one. */
export function OpeningScreen({ ready }: { ready: boolean }) {
  return useOpening() === 'gone' ? null : <Opening ready={ready} />;
}

function Opening({ ready }: { ready: boolean }) {
  const { width } = useWindowDimensions();
  const path = usePathname();
  const reduceMotion = useReduceMotion();
  const phase = useOpening();
  const place = useLogoPlace();
  const [middle, setMiddle] = useState<{ x: number; y: number } | null>(null);
  const size = logoSize(width);

  const strength = useSharedValue(1);
  const way = useSharedValue(0);
  const to =
    place && middle
      ? { x: place.x - middle.x, y: place.y - middle.y, scale: place.size / size }
      : { x: 0, y: 0, scale: 1 };
  const fading = useAnimatedStyle(() => ({ opacity: strength.value }));
  const moving = useAnimatedStyle(() => ({
    transform: [
      { translateX: way.value * to.x },
      { translateY: way.value * to.y },
      { scale: 1 + way.value * (to.scale - 1) },
    ],
  }));

  useEffect(() => {
    if (!ready) return;
    // Also when the picture could not be drawn: the app never waits for the logo.
    console.log('LOGO hide', phase, path);
    SplashScreen.hide();
    if (phase !== 'up') return;
    setOpening(path === SIGN_IN && reduceMotion === false ? 'landing' : 'leaving');
  }, [ready, phase, path, reduceMotion]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    strength.set(fadeTo(0));
    const gone = setTimeout(() => {
      console.log('LOGO gone');
      setOpening('gone');
    }, duration.fast);
    return () => clearTimeout(gone);
  }, [phase, strength]);

  const landing = phase === 'landing';
  const known = place !== null && middle !== null;
  const left = landing && path !== SIGN_IN;
  useEffect(() => {
    if (!landing) return;
    if (left) {
      setOpening('gone');
      return;
    }
    if (known) way.set(timeTo(1, duration.slow, easing.out));
    // A place that is never told: the logo is simply there.
    const gone = setTimeout(() => setOpening('gone'), known ? duration.slow : duration.standard);
    return () => clearTimeout(gone);
  }, [landing, known, left, way]);

  return (
    <Animated.View
      testID="opening"
      pointerEvents="none"
      accessible={!ready}
      accessibilityRole="image"
      accessibilityLabel="Commotion"
      accessibilityElementsHidden={ready}
      importantForAccessibility={ready ? 'no-hide-descendants' : 'yes'}
      style={[styles.screen, fading]}
      onLayout={({ nativeEvent: { layout } }) =>
        setMiddle({ x: layout.width / 2, y: layout.height / 2 })
      }
    >
      {landing ? null : <View style={styles.night} />}
      <Animated.View style={moving}>
        <LogoPicture size={size} onDrawn={() => {
            console.log('LOGO drawn');
            SplashScreen.hide();
          }} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  night: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
