import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Gallery only: a stand-in for the phone's font size setting on the web, where there is none.
 * 1 leaves text alone; 2 draws every Commotion `Text` at 200%, capped by its
 * `maxFontSizeMultiplier` just as the phone caps it. Phones ignore this and use their own setting.
 */
export const TextScalePreviewContext = createContext(1);

export function useTextScalePreview(): number {
  return useContext(TextScalePreviewContext);
}

/** Text at or above this scale is large: rows that hold words side by side stack them. */
export const LARGE_TEXT = 1.5;

/** Above this scale the longest lines over the map have no room for all their words on a narrow phone. */
const TIGHT_TEXT = 1.1;

/** Whether such a line leaves its last words out, rather than being cut (5.6, 5.7). */
export function useTightText(): boolean {
  return useTextScale() > TIGHT_TEXT;
}

/** Whether text is drawn large, by the phone's font size or the web's 200% preview. */
export function useLargeText(): boolean {
  return useTextScale() >= LARGE_TEXT;
}

/** How large text is drawn, by the phone's font size or the web's preview: 1 as designed. */
export function useTextScale(): number {
  const { fontScale } = useWindowDimensions();
  const preview = useTextScalePreview();
  return Math.max(fontScale, preview);
}
