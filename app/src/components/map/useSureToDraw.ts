// A street is given to its canvas once and then stands still. Skia (2.14) can lose what it is given while its view is
// only just coming up: the café then stood in the dark until the page was left. So the canvas is asked to draw again,
// this long after the picture came. Asking once, straight away, is not enough: the phone may not have given the view
// its surface by then, and the page is laid out some time before anybody sees it.
import type { CanvasRef } from '@shopify/react-native-skia';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

const AGAIN_MS = [400, 1500] as const;

/** The ref for a canvas whose drawing seldom changes. `shows`: what it shows; a new one is made sure of again. */
export function useSureToDraw(shows: unknown) {
  const canvas = useRef<CanvasRef>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const again = AGAIN_MS.map((ms) => setTimeout(() => canvas.current?.redraw?.(), ms));
    return () => again.forEach(clearTimeout);
  }, [shows]);
  return canvas;
}
