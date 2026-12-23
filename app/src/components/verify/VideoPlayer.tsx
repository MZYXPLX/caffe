// The person's own video, once, before it is sent: from the file on this phone, mirrored as they saw
// themselves. The file itself stays as the camera made it.
import { Canvas, Fill, fitbox, ImageShader, rect, useVideo } from '@shopify/react-native-skia';
import { Pause, Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutRectangle } from 'react-native';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import type { Recording } from '../../data';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, radii } from '../../theme';
import { Button, Text } from '../ui';
import { SimFace } from './camera/SimFace';

/** Nothing to show by now: the phone cannot play it here. */
const GIVE_UP_MS = 4000;

export function VideoPlayer({ video, height }: { video: Recording; height: number }) {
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
  return <Player uri={video.uri} words={words} height={height} />;
}

function Player({ uri, words, height }: { uri: string; words: string; height: number }) {
  const still = useReduceMotion() ?? false;
  const [playing, setPlaying] = useState(true);
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const [late, setLate] = useState(false);
  const paused = useSharedValue(false);
  const { currentFrame, rotation, size } = useVideo(uri, { looping: true, paused, volume: 0 });
  const loaded = size.width > 0;

  useEffect(() => {
    const timer = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);
  // With reduced motion it shows its first picture, and plays when asked.
  useEffect(() => {
    if (!still || !loaded) return;
    paused.value = true;
    setPlaying(false);
  }, [still, loaded, paused]);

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
    paused.value = playing;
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
        {!loaded && late ? (
          <View style={styles.none}>
            <Text style={styles.centred}>
              This phone cannot show the video here. You can still send it.
            </Text>
          </View>
        ) : null}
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
