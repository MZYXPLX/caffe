// 11.6 opens by itself once: on the first open of the app after a season ends, if the customer
// earned XP in it. It then lives in Past seasons (11.5). Rendered once from the root layout. It
// waits on the counter phone, the preview page, sign-in and the result itself.
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { seasonData, useResultToOpen } from '../../data';
import { useCounterMode } from '../../lib/counterMode';
import { useFirstVersion } from '../../lib/firstVersion';

/** Screens the result never opens over. */
const WAIT_ON = ['/preview', '/counter', '/sign-in', '/gallery', '/leaderboard/result'];

export const resultMayOpenOver = (pathname: string): boolean =>
  !WAIT_ON.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}-`),
  );

export function SeasonResultOpener() {
  const router = useRouter();
  const pathname = usePathname();
  const mode = useCounterMode();
  // The first version has no leaderboard: the result stays unshown for later.
  const firstVersion = useFirstVersion();
  const loaded = useResultToOpen(!firstVersion);
  const id = loaded.status === 'ready' ? loaded.data : null;
  const opened = useRef<string | null>(null);

  useEffect(() => {
    if (
      firstVersion ||
      !id ||
      opened.current === id ||
      mode !== 'off' ||
      !resultMayOpenOver(pathname)
    )
      return;
    opened.current = id;
    void seasonData().markResultShown(id);
    router.push(`/leaderboard/result/${id}` as Href);
  }, [firstVersion, id, mode, pathname, router]);

  return null;
}
