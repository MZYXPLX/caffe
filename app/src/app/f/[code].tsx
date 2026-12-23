// A friend's code opened as a link, https://thecommotion.app/f/<code> (D128): it adds the friend and
// says what happened. Signed out, the person signs in first and comes back here, as with a team link
// (l/[code].tsx). The code may have run out by then, and the answer says so.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { AddResult, useAddFriend } from '../../components/friends/AddResult';
import { AddingFriend } from '../../components/outlines/friends';
import { PeopleTop } from '../../components/people/parts';
import { signInHref } from '../../components/SignInGate';
import { useAuth } from '../../lib/auth';
import { SCAN_FRIEND_PATH } from '../../lib/friends';

export default function FriendLinkScreen() {
  const router = useRouter();
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { status } = useAuth();
  const { outcome, add } = useAddFriend();
  const done = useRef('');
  useEffect(() => {
    // Once for each code: a second look would say "friends already".
    if (status !== 'signedIn' || done.current === code) return;
    done.current = code;
    add(code);
  }, [status, code, add]);

  if (status === 'signedOut') {
    return <Redirect href={signInHref(`/f/${encodeURIComponent(code)}`, 'link')} />;
  }

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  const top = <PeopleTop close title="Add a friend" onBack={leave} />;
  if (!outcome) return <AddingFriend top={top} />;
  return (
    <AddResult
      key={outcome.status}
      outcome={outcome}
      top={top}
      onAgain={() => router.replace(SCAN_FRIEND_PATH as Href)}
      onRetry={() => add(code)}
    />
  );
}
