import { useState } from 'react';
import type { ViewStyle } from 'react-native';

import { colors, focusRing } from '../../theme';

/** Shown on a component while the gallery wants to show a state it cannot hold on its own. */
export type PreviewState = 'pressed' | 'focus';

/** Tracks keyboard focus (web, hardware keyboards, Android TV style navigation). */
export function useFocusRing() {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    focusHandlers: {
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
}

/** The 2px text-colour ring. */
export function focusRingStyle(offset: number = focusRing.offset): ViewStyle {
  return {
    outlineWidth: focusRing.width,
    outlineStyle: 'solid',
    outlineColor: colors[focusRing.color],
    outlineOffset: offset,
  };
}
