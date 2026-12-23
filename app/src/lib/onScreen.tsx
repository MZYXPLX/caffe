// Whether a screen is the one showing. The tabs stay alive under each other and under what is opened
// over them, so coming back online reads only what shows; the others read when they show again.
// Every navigator's screens are wrapped in TrackScreen (components/states), which provides this.
import { createContext } from 'react';

export type ScreenFocus = {
  isFocused(): boolean;
  /** Calls when the screen shows again. Returns a stop function. */
  onFocus(call: () => void): () => void;
  /** A read on this screen shows something old, read at this moment. Returns the way to take it back. */
  markOld(at: number): () => void;
  /** The screen draws the "No internet" line itself (18.4). */
  drawsLine(): () => void;
};

/** Null outside a navigator: always showing. */
export const OnScreen = createContext<ScreenFocus | null>(null);
