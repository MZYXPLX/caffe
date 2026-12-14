// Haptics, as the Motion board names them (D56). The build on the phone has no haptics package
// yet, so each one does nothing for now; the next build fills them in, and keeps them silent when
// the phone's own haptics setting is off. Call them where the board says, so the screens are ready.
//
// light: the sheet opening to peek, a toggle, a stepper step, a banner, pull to refresh at 64px.
// medium: Undo in staff mode.
// success: punches landed, reward ready, check-in success, reward redeemed, staff Confirm.
// warning: a refused scan, a wrong code, an expired pass.
// None on scrolling, swiping, panning, tab switches or ordinary taps.

export const haptics = {
  light(): void {},
  medium(): void {},
  success(): void {},
  warning(): void {},
};
