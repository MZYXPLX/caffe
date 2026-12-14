// Screen brightness while a code shows (canvas 7a, the check-in pass, and 8d, the redeem code):
// the screen turns up so the barista's camera reads the code, and goes back the moment the code
// stops showing: on leaving, on going to the background and when the screen closes.
//
// Only the app's own window gets brighter; the phone's brightness setting is never changed, so
// no permission is needed. If the phone will not let the app set it, nothing shows and nothing
// fails: the code works at any brightness.
import * as Brightness from 'expo-brightness';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

/** The line under the code, shown only while the screen really is brighter. */
export const BRIGHT_LINE = 'Screen brightness is turned up while this code is showing.';

/** Full brightness while the code shows. */
export const CODE_BRIGHTNESS = 1;

/**
 * Turns the screen up while `showing` is true and the app is in front. Returns whether it is up
 * now, for the line under the code.
 */
export function useBrightScreen(showing: boolean): boolean {
  const [bright, setBright] = useState(false);

  useEffect(() => {
    if (!showing) return;
    let alive = true;
    // iOS changes the whole screen, so the level before is kept to put back. Android brightens
    // only the app's window and hands control back to the phone's own setting.
    let before: number | null = null;
    let raised = false;
    // Raising and lowering run one after another, so a quick leave never lands before a raise.
    let queue: Promise<void> = Promise.resolve();
    const then = (step: () => Promise<void>) => {
      queue = queue.then(step).catch(() => {
        if (alive) setBright(false);
      });
    };

    const raise = () =>
      then(async () => {
        if (raised || !alive || AppState.currentState === 'background') return;
        if (!(await Brightness.isAvailableAsync())) return;
        if (Platform.OS !== 'android') before = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(CODE_BRIGHTNESS);
        raised = true;
        if (alive) setBright(true);
      });

    const lower = () =>
      then(async () => {
        if (!raised) return;
        raised = false;
        if (alive) setBright(false);
        if (Platform.OS === 'android') await Brightness.restoreSystemBrightnessAsync();
        else if (before !== null) await Brightness.setBrightnessAsync(before);
      });

    raise();
    const changes = AppState.addEventListener('change', (state) => {
      if (state === 'active') raise();
      else lower();
    });
    return () => {
      changes.remove();
      lower();
      alive = false;
    };
  }, [showing]);

  return showing && bright;
}
