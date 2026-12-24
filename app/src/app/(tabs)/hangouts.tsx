// The Hangouts tab (21.1, 21.2).
import { useRouter, type Href } from 'expo-router';

import { HangoutsTabView } from '../../components/hangouts/HangoutsTabView';
import { useHangoutAct } from '../../components/hangouts/useHangoutAct';
import { signInHref } from '../../components/SignInGate';
import { dataNow, useHangoutsTab } from '../../data';
import { startsAfresh } from '../../lib/afresh';
import { useAuthIfAny } from '../../lib/auth';
import { hangoutPath, HANGOUTS_PATH, START_PATH } from '../../lib/hangouts';

function HangoutsTab() {
  const router = useRouter();
  const loaded = useHangoutsTab();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { first, busy, error, sheets } = useHangoutAct();
  const own = loaded.status === 'ready' ? loaded.data?.own : null;

  return (
    <>
      <HangoutsTabView
        loaded={loaded}
        now={dataNow()}
        busy={busy}
        error={error}
        onHangout={(id) => router.push(hangoutPath(id) as Href)}
        onStart={() =>
          // One at a time: theirs opens, with a line that says so.
          own
            ? router.push(`${hangoutPath(own)}?one=1` as Href)
            : first(() => router.push(START_PATH as Href))
        }
        onNotifications={() => router.push('/notifications' as Href)}
        onSignIn={signedOut ? () => router.push(signInHref(HANGOUTS_PATH)) : undefined}
      />
      {sheets}
    </>
  );
}

export default startsAfresh(HangoutsTab);
