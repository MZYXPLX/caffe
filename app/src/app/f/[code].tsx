// A friend's code opened as a link, https://thecommotion.app/f/<code> (D128): it shows whose code it is and
// asks, then says what happened. Signed out, the person signs in first and comes back here, as with a
// team link (l/[code].tsx). The code may have run out by then, and the answer says so.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { AddResult, useAddFriend } from '../../components/friends/AddResult';
import { AskFriend } from '../../components/friends/AskFriend';
import { AddingFriend } from '../../components/outlines/friends';
import { PeopleTop } from '../../components/people/parts';
import { signInHref } from '../../components/SignInGate';
import { useAuth } from '../../lib/auth';
import { SCAN_FRIEND_PATH } from '../../lib/friends';

export default function FriendLinkScreen() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { status } = useAuth();
  if (status === 'signedOut') {
    return <Redirect href={signInHref(`/f/${encodeURIComponent(code)}`, 'link')} />;
  }
  return <FriendLink key={code} code={code} signedIn={status === 'signedIn'} />;
}

function FriendLink({ code, signedIn }: { code: string; signedIn: boolean }) {
  const router = useRouter();
  const { outcome, person, busy, look, add, runOut } = useAddFriend();
  const looked = useRef(false);
  useEffect(() => {
    // Once: a code that does not work counts as a wrong try each time.
    if (!signedIn || looked.current) return;
    looked.current = true;
    look(code);
  }, [signedIn, code, look]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  const top = <PeopleTop close title="Add a friend" onBack={leave} />;
  if (outcome) {
    return (
      <AddResult
        key={outcome.status}
        outcome={outcome}
        top={top}
        onAgain={() => router.replace(SCAN_FRIEND_PATH as Href)}
        onClose={leave}
        onRetry={() => (person ? add(code) : look(code))}
      />
    );
  }
  if (!person) return <AddingFriend top={top} asks />;
  return (
    <AskFriend
      person={person}
      top={top}
      busy={busy}
      onAdd={() => add(code)}
      onLeave={leave}
      onRunOut={runOut}
    />
  );
}
