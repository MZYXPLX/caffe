// Skia's view can lose its only drawing (2.14): where a picture is handed over just as the view draws for the first
// time, with nothing in it yet, the request to draw is dropped and the canvas stays empty for good. That showed as a
// café's page whose streets were missing, when a quick finger opened it on a slow phone. So it is asked to draw once
// more, after the phone's own thread has had its turn: what draws from then on has the picture.
import type { CanvasRef } from '@shopify/react-native-skia';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

/** The ref for a canvas whose drawing seldom changes. `shows`: what it shows; a new one is made sure of again. */
export function useSureToDraw(shows: unknown) {
  const canvas = useRef<CanvasRef>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const again = () => canvas.current?.redraw?.();
    scheduleOnUI(() => {
      'worklet';
      scheduleOnRN(again);
    });
  }, [shows]);
  return canvas;
}
