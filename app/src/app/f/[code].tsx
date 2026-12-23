// A friend's code opened as a link, https://thecommotion.app/f/<code> (D128): it adds the friend and
// says what happened. Someone signed out signs in first; the code may have run out by then, and the
// answer says so. How links reach the app is not decided here.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { AddResult, useAddFriend } from '../../components/friends/AddResult';
import { PeopleScreen, PeopleTop } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { LoadingList } from '../../components/states';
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

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  const top = <PeopleTop close title="Add a friend" onBack={leave} />;
  if (outcome) {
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
  return (
    <PeopleScreen top={top} testID="friend-adding">
      <SignInGate title="Sign in to add your friend" next={`/f/${encodeURIComponent(code)}`}>
        <LoadingList label="Adding your friend" rows={1} />
      </SignInGate>
    </PeopleScreen>
  );
}
