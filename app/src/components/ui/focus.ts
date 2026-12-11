import { useState } from 'react';
import type { ViewStyle } from 'react-native';

import { colors, focusRing, type ColorToken } from '../../theme';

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

/** The 2px focus ring. Pass `onBorder` for controls with a 1px border, so the ring covers it. */
export function focusRingStyle({
  onBorder = false,
  color = focusRing.color,
}: { onBorder?: boolean; color?: ColorToken } = {}): ViewStyle {
  return {
    outlineWidth: focusRing.width,
    outlineStyle: 'solid',
    outlineColor: colors[color],
    outlineOffset: onBorder ? focusRing.onBorderOffset : focusRing.offset,
  };
}
