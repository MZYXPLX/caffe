import { createContext, useContext } from 'react';

/**
 * Gallery only: a stand-in for the phone's font size setting on the web, where there is none.
 * 1 leaves text alone; 2 draws every Commotion `Text` at 200%, capped by its
 * `maxFontSizeMultiplier` just as the phone caps it. Phones ignore this and use their own setting.
 */
export const TextScalePreviewContext = createContext(1);

export function useTextScalePreview(): number {
  return useContext(TextScalePreviewContext);
}
