// The Hangouts tab (21.1, 21.2, 21.40, 21.41).
import { useRouter, type Href } from 'expo-router';

import { HangoutsTabView } from '../../components/hangouts/HangoutsTabView';
import { useHangoutAct } from '../../components/hangouts/useHangoutAct';
import { signInHref } from '../../components/SignInGate';
import { dataNow, useHangoutsTab, useVerification } from '../../data';
import { startsAfresh } from '../../lib/afresh';
import { useAuthIfAny } from '../../lib/auth';
import { hangoutPath, HANGOUTS_PATH, START_PATH } from '../../lib/hangouts';
import { HANGOUT_NOW_PATH } from '../../lib/startingHangout';
import { VERIFY } from '../../lib/verify/gate';

function HangoutsTab() {
  const router = useRouter();
  const loaded = useHangoutsTab();
  const mine = useVerification();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { first, busy, error, sheets } = useHangoutAct();
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const check = mine.status === 'ready' ? mine.data : null;

  return (
    <>
      <HangoutsTabView
        loaded={loaded}
        now={dataNow()}
        women={check?.verified === true && check.saysWoman === true}
        checking={check?.state === 'waiting'}
        busy={busy}
        error={error}
        // Your own that is on has a screen of its own (21.28).
        onHangout={(id) =>
          router.push((id === tab?.ownNow ? HANGOUT_NOW_PATH : hangoutPath(id)) as Href)
        }
        onPlan={() =>
          // One planned at a time: theirs opens, with a line that says so. One that is on does not count.
          tab?.own
            ? router.push(`${hangoutPath(tab.own)}?one=1` as Href)
            : first(() => router.push(START_PATH as Href))
        }
        onVerify={() => router.push(VERIFY)}
        onNotifications={() => router.push('/notifications' as Href)}
        onSignIn={signedOut ? () => router.push(signInHref(HANGOUTS_PATH)) : undefined}
      />
      {sheets}
    </>
  );
}

export default startsAfresh(HangoutsTab);
