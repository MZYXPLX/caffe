// 11.6 opens by itself once: on the first open of the app after a season ends, if the customer
// earned XP in it. It then lives in Past seasons (11.5). Rendered once from the root layout. It
// waits on the counter phone, the preview page, sign-in, a web link being opened and the result
// itself, and is not there at all while the leaderboard is hidden.
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { seasonData, useResultToOpen } from '../../data';
import { useCounterMode } from '../../lib/counterMode';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { isLinkPath } from '../../lib/signIn';

/** Screens the result never opens over. */
const WAIT_ON = ['/preview', '/counter', '/sign-in', '/gallery', '/leaderboard/result', '/verify'];

export const resultMayOpenOver = (pathname: string): boolean =>
  !isLinkPath(pathname) &&
  !WAIT_ON.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}-`),
  );

export const SeasonResultOpener = () => (LEADERBOARD_SHOWN ? <Opener /> : null);

function Opener() {
  const router = useRouter();
  const pathname = usePathname();
  const mode = useCounterMode();
  const loaded = useResultToOpen();
  const id = loaded.status === 'ready' ? loaded.data : null;
  const opened = useRef<string | null>(null);

  useEffect(() => {
    if (!id || opened.current === id || mode !== 'off' || !resultMayOpenOver(pathname)) return;
    opened.current = id;
    void seasonData().markResultShown(id);
    router.push(`/leaderboard/result/${id}` as Href);
  }, [id, mode, pathname, router]);

  return null;
}
