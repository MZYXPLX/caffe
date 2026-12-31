import { isLinkPath } from './signIn';

/** Screens that nothing opens over by itself: not a season's result, and not "Verify it's you". */
const WAIT_ON = ['/preview', '/counter', '/sign-in', '/gallery', '/leaderboard/result', '/verify'];

export const mayOpenOver = (pathname: string): boolean =>
  !isLinkPath(pathname) &&
  !WAIT_ON.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}-`),
  );
