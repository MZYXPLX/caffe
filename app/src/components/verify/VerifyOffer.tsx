// "Verify it's you" once after signing up: over whatever the person came to, with the way back to it.
// Draw it after the navigator. It also deletes any video a closed app left behind.
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { verificationData } from '../../data';
import { useAuth } from '../../lib/auth';
import { useCounterMode } from '../../lib/counterMode';
import { VERIFY } from '../../lib/verify/gate';
import { offerIsDone, offerIsDue } from '../../lib/verify/offered';
import { clearRecordings } from '../../lib/verify/recordings';
import { resultMayOpenOver } from '../season/SeasonResultOpener';

const isSignIn = (path: string) => path === '/sign-in' || path.startsWith('/sign-in/');
/** Not over sign-in, the counter, the preview page, a question about the phone, or a link on its way. */
const mayOfferOver = (path: string): boolean =>
  resultMayOpenOver(path) && !path.startsWith('/ask-') && !path.startsWith('/c/');

export function VerifyOffer() {
  const { status, userId } = useAuth();
  const counter = useCounterMode();
  const pathname = usePathname();
  const router = useRouter();
  const was = useRef(status);
  const justSignedIn = useRef<string | null>(null);
  /** Asked about once a launch, for each person. */
  const asked = useRef<string | null>(null);
  const path = useRef(pathname);

  useEffect(() => clearRecordings(), []);

  useEffect(() => {
    // The move away from sign-in can come together with the news that they are signed in.
    const signingIn = isSignIn(path.current) || isSignIn(pathname);
    path.current = pathname;
    if (status === 'signedIn' && was.current === 'signedOut' && signingIn) {
      justSignedIn.current = userId;
    }
    was.current = status;
    if (status === 'signedOut') asked.current = null;
    if (status !== 'signedIn' || !userId || counter !== 'off') return;
    if (asked.current === userId || !mayOfferOver(pathname)) return;
    asked.current = userId;
    const offer = async () => {
      if (!(await offerIsDue(userId, justSignedIn.current === userId))) return;
      const mine = await verificationData().mine();
      if (!mine) return;
      const wanted = mine.state === 'not_started' && mine.canStart;
      // They moved on to a screen it must not cover: the next start asks again.
      if (wanted && !mayOfferOver(path.current)) return;
      await offerIsDone(userId);
      if (wanted) router.push(VERIFY);
    };
    // With no answer it stays due, for the next start.
    offer().catch(() => {});
  }, [status, userId, counter, pathname, router]);

  return null;
}
