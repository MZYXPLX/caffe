// What the app does with a link before any screen sees it. Signing in with Apple on Android comes
// back from the browser through a link of the app's own. The sign-in that is waiting reads it
// (lib/providerSignIn), so no screen opens for it. When the app was closed in the meantime nobody
// is waiting, and the sign-in screen opens again.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!/(^|\/)sign-in\/return([?#]|$)/.test(path)) return path;
  return initial ? '/sign-in' : null;
}
