// The name beside the arrow at the top of a page: of the screen that Back really leads to. The same page
// can be opened from more than one place (Settings from your page, from the area on Edit your page, and
// from Home with nobody signed in), so the name comes from what is under it, never from the page itself.
import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';

import { pageOf } from './openCafeOnMap';

const NAMES: Record<string, string> = {
  '/(tabs)/home': 'Home',
  '/(tabs)/explore': 'Explore',
  '/(tabs)/communities': 'Communities',
  '/(tabs)/hangouts': 'Hangouts',
  '/profile': 'Settings',
  '/profile/page': 'Your page',
  '/profile/page/edit': 'Edit your page',
  '/profile/delete': 'Delete account',
  '/friends': 'Friends',
  '/chats': 'Messages',
  '/notifications': 'Notifications',
  '/owner/[cafeId]': 'Manage café',
};

/**
 * `otherwise`: the screen Back goes to when nothing is under this one, as after a link. Nothing for a
 * screen without a name of its own, such as one café: the arrow then stands alone.
 */
export function useBackName(otherwise: string): string | undefined {
  const under = usePageUnder();
  return under ? NAMES[under.pathname] : otherwise;
}

/** The screen under this one, where Back leads; nothing when it is the first, as after a link. */
export function usePageUnder(): ReturnType<typeof pageOf> | undefined {
  const { key } = useRoute();
  // By its own place: pages put back together (goWayBack) are all there before the first one draws.
  const under = useNavigationState(
    ({ routes }) => routes[routes.findIndex((route) => route.key === key) - 1],
  );
  return under && pageOf(under);
}
