// Haptics, as the Motion board names them (D56, CLAUDE.md "Haptics"):
//
// light: the sheet opening to peek, a toggle, a stepper step, a banner, pull to refresh at 64px.
// medium: Undo in staff mode.
// success: punches landed, reward ready, check-in success, reward redeemed, staff Confirm.
// warning: a refused scan, a wrong code, an expired pass.
// None on scrolling, swiping, panning, tab switches or ordinary taps.
//
// Nothing plays when the phone's own haptics setting is off. iOS does that by itself. On Android
// the app asks the screen for system haptic feedback, which follows the "Touch feedback"
// setting, rather than running the vibration motor, which would not.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** The four haptics. Each one is a single short effect; none repeats. */
export type HapticKind = 'light' | 'medium' | 'success' | 'warning';

/** Android 11 (API 30) added the confirm and reject effects. */
const ANDROID_CONFIRM_API = 30;

/** The Android system effect for each haptic, on this version of Android. */
export function androidEffect(kind: HapticKind, apiLevel: number): Haptics.AndroidHaptics {
  const modern = apiLevel >= ANDROID_CONFIRM_API;
  switch (kind) {
    case 'light':
      return Haptics.AndroidHaptics.Context_Click;
    case 'medium':
      return Haptics.AndroidHaptics.Long_Press;
    case 'success':
      return modern ? Haptics.AndroidHaptics.Confirm : Haptics.AndroidHaptics.Virtual_Key;
    case 'warning':
      return modern ? Haptics.AndroidHaptics.Reject : Haptics.AndroidHaptics.Long_Press;
  }
}

function play(kind: HapticKind): void {
  let playing: Promise<void>;
  if (Platform.OS === 'android') {
    playing = Haptics.performAndroidHapticsAsync(androidEffect(kind, Number(Platform.Version)));
  } else if (kind === 'light' || kind === 'medium') {
    playing = Haptics.impactAsync(
      kind === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium,
    );
  } else {
    playing = Haptics.notificationAsync(
      kind === 'success'
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    );
  }
  // A phone without haptics simply stays still: never an error on screen.
  playing.catch(() => {});
}

export const haptics: Record<HapticKind, () => void> = {
  light: () => play('light'),
  medium: () => play('medium'),
  success: () => play('success'),
  warning: () => play('warning'),
};
