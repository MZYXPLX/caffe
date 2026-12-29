// The person's own video, once, before it is sent: from the file on this phone, mirrored as they saw
// themselves. The file itself stays as the camera made it.
//
// On Android it is one picture out of the video, never the player. Skia has its player only in an app
// made for Android 8 and up (minSdk 26), and ours is made for Android 7 (24): there `Skia.Video` throws,
// on a thread of its own where nothing catches it, and the app closes. A build with minSdk 26 would not
// be enough: on many phones the first frame closes the app too (github.com/wcandillon/react-native-skia
// issue 3936, closed unfixed). Playing it needs another player, and that needs a new build.
import { Canvas, Fill, fitbox, ImageShader, rect, useVideo } from '@shopify/react-native-skia';
import { Pause, Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import type { Recording } from '../../data';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { trace, traceFailure } from '../../lib/verify/trace';
import { colors, radii } from '../../theme';
import { Button, Text } from '../ui';
import { SimFace } from './camera/SimFace';

/** Nothing to show by now: the phone cannot play it here. */
const GIVE_UP_MS = 4000;
/** Whether this phone plays the video here, or shows one picture of it. */
export const playsVideo = (): boolean => Platform.OS !== 'android';

export function VideoPlayer({ video, height }: { video: Recording; height: number }) {
  // Null while the phone has not said: nothing may start to move by then.
  const still = useReduceMotion();
  const words = `Your video, ${Math.round(video.seconds)} seconds, no sound`;
  if (video.simulated) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={words}
        style={[styles.frame, { height }]}
        testID="verify-player"
      >
        <SimFace yaw={0} words="Simulated video" />
      </View>
    );
  }
  if (!playsVideo()) return <StillPicture uri={video.uri} height={height} />;
  if (still === null) return <View style={[styles.frame, { height }]} />;
  return <Player uri={video.uri} words={words} height={height} still={still} />;
}

/** Android reads one picture out of a video file by itself, wherever a picture goes. */
function StillPicture({ uri, height }: { uri: string; height: number }) {
  const [none, setNone] = useState(false);
  useEffect(() => trace('Picture of the video asked for'), []);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={none ? NOT_HERE : 'One picture from your video'}
      style={[styles.frame, { height }]}
      testID="verify-player"
    >
      {none ? (
        <NotHere />
      ) : (
        <Image
          source={{ uri }}
          resizeMode="cover"
          style={[StyleSheet.absoluteFill, styles.mirrored]}
          onLoad={() => trace('Picture of the video shown')}
          onError={({ nativeEvent }) => {
            traceFailure('No picture of the video', String(nativeEvent.error));
            setNone(true);
          }}
          testID="verify-still"
        />
      )}
    </View>
  );
}

const NOT_HERE = 'This phone cannot show the video here. You can still send it.';
const NotHere = () => (
  <View style={styles.none}>
    <Text style={styles.centred}>{NOT_HERE}</Text>
  </View>
);

function Player({
  uri,
  words,
  height,
  still,
}: {
  uri: string;
  words: string;
  height: number;
  /** Reduced motion: it plays when asked. */
  still: boolean;
}) {
  const [playing, setPlaying] = useState(!still);
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const [late, setLate] = useState(false);
  const paused = useSharedValue(still);
  const { currentFrame, rotation, size } = useVideo(uri, { looping: true, paused, volume: 0 });
  const loaded = size.width > 0;

  useEffect(() => {
    const timer = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);
  const transform = useDerivedValue(() => {
    if (!box || size.width === 0) return [];
    return fitbox(
      'cover',
      rect(0, 0, size.width, size.height),
      rect(0, 0, box.width, box.height),
      rotation,
    );
  });
  const toggle = () => {
    paused.set(playing);
    setPlaying(!playing);
  };
  return (
    <>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={words}
        onLayout={(e) => setBox(e.nativeEvent.layout)}
        style={[styles.frame, { height }]}
        testID="verify-player"
      >
        {box ? (
          <Canvas style={[StyleSheet.absoluteFill, styles.mirrored]}>
            <Fill>
              <ImageShader image={currentFrame} transform={transform} />
            </Fill>
          </Canvas>
        ) : null}
        {!loaded && late ? <NotHere /> : null}
      </View>
      {loaded ? (
        <Button
          variant="quiet"
          size="compact"
          icon={playing ? Pause : Play}
          label={playing ? 'Pause' : 'Play'}
          onPress={toggle}
          testID="verify-play"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  mirrored: { transform: [{ scaleX: -1 }] },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  centred: { textAlign: 'center' },
});
