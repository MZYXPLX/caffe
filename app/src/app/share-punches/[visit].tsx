// Share punches (D128), from the check-in success screen and from the card in Wallet. The order, the
// friends who can get punches and what is left are read when it opens and again when anything moves,
// and never from a copy on the phone.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check, Users } from 'lucide-react-native';
import { useState } from 'react';

import { ShareView } from '../../components/friends/ShareView';
import { ShareOutline } from '../../components/outlines/friends';
import { MessageScreen, Middle, PeopleScreen, PeopleTop } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { ReadFailed } from '../../components/states';
import { Button } from '../../components/ui';
import { dataNow, useShareOptions, type ShareDone } from '../../data';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { namesText, punchesText, sharePath } from '../../lib/friends';
import { cardHref } from '../../lib/wallet';

/** "hira:2,omar:1" on a board. */
const pickedOf = (text = '') =>
  Object.fromEntries(
    text
      .split(',')
      .filter(Boolean)
      .map((one) => {
        const at = one.lastIndexOf(':');
        return [one.slice(0, at), Number(one.slice(at + 1))];
      }),
  );

export default function SharePunchesScreen() {
  const router = useRouter();
  const { visit, picked } = useLocalSearchParams<{
    visit: string;
    /** Boards: friends already picked, and how many each. */
    picked?: string;
  }>();
  const { loaded, retry, refresh } = useShareOptions(visit);
  const [done, setDone] = useState<{ made: ShareDone; cafeId: string } | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/wallet' as Href));

  if (done) {
    const { made, cafeId } = done;
    const got = made.shares.map((s) => `${s.person?.name ?? 'A friend'} got ${s.punches}`);
    // The card, with whatever led here closed behind it: a success screen would show the old cups.
    const toCard = () => router.dismissTo(cardHref(cafeId) as Href);
    return (
      <MessageScreen
        testID="share-done"
        top={<PeopleTop close title="Share punches" onBack={toCard} />}
        bottom={<Button label="See my card" onPress={toCard} testID="share-see-card" />}
      >
        <Middle icon={Check} title={`${punchesText(made.punches)} shared`}>
          {`${namesText(got)}. Your card is at ${made.card.punches} of ${made.card.slots}.${LEADERBOARD_SHOWN ? ' Your XP stays with you.' : ''}`}
        </Middle>
      </MessageScreen>
    );
  }

  const options = loaded.status === 'ready' ? loaded.data : null;
  return (
    <PeopleScreen top={<PeopleTop title="Share punches" onBack={back} />} testID="share-punches">
      <SignInGate
        title="Sign in to share punches"
        next={sharePath(visit)}
        outline={<ShareOutline />}
      >
        {loaded.status === 'loading' ? (
          <ShareOutline />
        ) : loaded.status === 'error' ? (
          <ReadFailed plain needs="Sharing punches needs" onRetry={retry} />
        ) : options ? (
          <ShareView
            options={options}
            now={dataNow()}
            startWith={pickedOf(picked)}
            onShared={(made) => setDone({ made, cafeId: options.cafe.id })}
            onChanged={refresh}
          />
        ) : (
          <Middle icon={Users} title="There is no such order">
            Only your own orders of the last 24 hours can be shared.
          </Middle>
        )}
      </SignInGate>
    </PeopleScreen>
  );
}
