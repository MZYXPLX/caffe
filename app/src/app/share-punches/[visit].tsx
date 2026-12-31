// Share an order's punches with friends (10.8 to 10.10), from the end of a check-in (9.3) and from the card
// (10.3). The order, the friends who can get punches and what is left are read when it opens and again when
// anything moves, and never from a copy on the phone.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { BackTo, AddAFriend } from '../../components/friends/parts';
import { ShareDoneView } from '../../components/friends/ShareDone';
import { SceneWords, ShareScene, styles } from '../../components/friends/ShareScene';
import { ShareFoot, ShareView } from '../../components/friends/ShareView';
import { useShare } from '../../components/friends/useShare';
import type { SceneCafe } from '../../components/home/HomeScene';
import { ShareOutline } from '../../components/outlines/friends';
import { PeopleScreen } from '../../components/people/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { SignInGate } from '../../components/SignInGate';
import { ReadFailed } from '../../components/states';
import { Button } from '../../components/ui';
import { dataNow, useFriends, useWalletCard } from '../../data';
import { useAuth } from '../../lib/auth';
import { usePageUnder } from '../../lib/backName';
import { useOnline } from '../../lib/connection';
import {
  closedWords,
  dayAndTime,
  MY_FRIEND_CODE_PATH,
  sharePath,
  wishesOf,
} from '../../lib/friends';
import { cardHref } from '../../lib/wallet';
import { space } from '../../theme';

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
  const { status } = useAuth();
  const { visit } = useLocalSearchParams<{ visit: string }>();
  const back = useBack(undefined);
  if (status === 'signedIn') return <Sharing key={visit} visit={visit} />;
  return (
    <PeopleScreen
      top={<BackTo page={undefined} onBack={back} />}
      streets={false}
      gap={space[6]}
      testID="share-off"
    >
      <SignInGate
        title="Sign in to share punches"
        next={sharePath(visit)}
        outline={<ShareOutline />}
      >
        {null}
      </SignInGate>
    </PeopleScreen>
  );
}

/** To where it was opened from; after a link there is nothing under it, and it is the card. */
function useBack(cafeId: string | undefined) {
  const router = useRouter();
  return () =>
    router.canGoBack()
      ? router.back()
      : router.replace((cafeId ? cardHref(cafeId) : '/wallet') as Href);
}

function Sharing({ visit }: { visit: string }) {
  const router = useRouter();
  const { picked, send } = useLocalSearchParams<{
    /** Boards: friends already picked, and how many each. */
    picked?: string;
    /** Boards: shares what is picked at once, for what follows. */
    send?: string;
  }>();
  const share = useShare(visit, pickedOf(picked));
  const online = useOnline();
  const { done, order, late } = share;
  const cafe = (done?.order ?? order)?.cafe;
  const card = useWalletCard(cafe?.id);
  const look: SceneCafe | null =
    (card.status === 'ready' && card.data?.brand.cafes.find((one) => one.id === cafe?.id)) || null;
  // As the server has it now, never a kept copy of before the scan.
  const held =
    card.status === 'ready' && !card.updating && card.asOf === undefined ? card.data : null;
  const back = useBack(cafe?.id);
  const under = usePageUnder();
  const backTo =
    cafe && (!under || under.pathname === '/(tabs)/wallet/[cafe]')
      ? `${cafe.name} card`
      : undefined;

  const open = share.status === 'ready' && order !== null && order.canShare > 0 && !late && !done;
  // The order lists the friends who can get its punches, and an empty list says no more than that. Whether the person has
  // friends at all is read from their own list: until it is there, nothing is said.
  const friends = useFriends();
  const empty = open && order.friends.length === 0;
  const asking = empty && friends.status === 'loading';
  const nobody = empty && friends.status === 'ready' && friends.data?.length === 0;
  // No friends yet: it leads to adding one (7.43), and back here afterwards.
  const known = useRef(false);
  useEffect(() => {
    if (!open || asking || known.current) return;
    known.current = true;
    if (nobody) router.push(MY_FRIEND_CODE_PATH as Href);
  }, [open, asking, nobody, router]);

  const sent = useRef(false);
  useEffect(() => {
    if (!send || !open || sent.current) return;
    sent.current = true;
    const wishes = wishesOf(share.picked, order);
    const punches = wishes.reduce((sum, wish) => sum + wish.punches, 0);
    void share.send(wishes, order.after[punches - 1]?.loses ?? []);
  }, [send, open, order, share]);

  if (done) {
    return <ShareDoneView made={done.made} cafe={done.order.cafe.name} look={look} onDone={back} />;
  }
  if (share.status !== 'ready' || asking) {
    const loading = share.status === 'loading' || asking;
    return (
      <PeopleScreen
        top={<BackTo page={backTo} onBack={back} />}
        streets={false}
        gap={space[6]}
        bottom={loading ? <ShareFoot label="Share punches" disabled /> : null}
        testID="share-punches"
      >
        {loading ? (
          <ShareOutline />
        ) : (
          <>
            {/* It may have been shared: reading the order again failed as well. */}
            {share.error ? <ErrorLine text={share.error} testID="share-error" /> : null}
            <ReadFailed plain needs="Sharing punches needs" onRetry={share.retry} />
          </>
        )}
      </PeopleScreen>
    );
  }
  if (!order) {
    return (
      <ShareScene cafe={null} onClose={back} testID="share-not-found">
        <SceneWords
          title="There is no such order"
          line="Only your own orders of the last 24 hours can be shared."
        />
      </ShareScene>
    );
  }
  if (!open) {
    return (
      <ShareScene
        cafe={look}
        onClose={back}
        foot={
          <Button
            variant="secondary"
            label="See my card"
            onPress={() => router.dismissTo(cardHref(order.cafe.id) as Href)}
            style={styles.onStreet}
            testID="share-see-card"
          />
        }
        testID="share-closed"
      >
        <SceneWords {...closedWords(order, late, share.refused)} />
      </ShareScene>
    );
  }
  if (nobody) {
    return (
      <ShareScene cafe={look} onClose={back} foot={<AddAFriend />} testID="share-no-friends">
        <SceneWords
          title="No friends yet"
          line={`Add a friend, then share. You have until ${dayAndTime(order.until, dataNow())}.`}
        />
      </ShareScene>
    );
  }
  if (!order.friends.some((friend) => friend.canReceive)) {
    return (
      <ShareScene cafe={look} onClose={back} foot={<AddAFriend />} testID="share-nobody">
        <SceneWords
          title="Nobody to share with"
          line="None of your friends can get punches from this café."
        />
      </ShareScene>
    );
  }
  return (
    <ShareView
      order={order}
      held={held}
      now={dataNow()}
      backTo={backTo}
      onBack={back}
      picked={share.picked}
      onPick={share.pick}
      onShare={(wishes, loses) => void share.send(wishes, loses)}
      online={online}
      busy={share.busy}
      sending={share.sending}
      error={share.error}
    />
  );
}
