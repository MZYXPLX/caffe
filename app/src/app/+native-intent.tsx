// What the app does with a link before any screen sees it. Signing in with Apple on Android comes
// back from the browser through a link of the app's own. The sign-in that is waiting reads it
// (lib/providerSignIn), so no screen opens for it. When the app was closed in the meantime nobody
// is waiting, and the sign-in screen opens again.
//
// In the app in the stores, everything after the ? is dropped. None of our links has any, some apps add
// their own when a link is shared, and on test builds the boards use it to draw a screen in one of its
// states ("a form filled in"), which nobody may call up from a web page.
import { getAppEnv } from '../lib/appEnv';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!/(^|\/)sign-in\/return([?#]|$)/.test(path)) {
    return getAppEnv() === 'prod' ? path.replace(/[?#].*$/, '') : path;
  }
  return initial ? '/sign-in' : null;
}
