// Scan a friend's code (D128): the camera, then what the code did.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { AddResult, useAddFriend } from '../../components/friends/AddResult';
import { FriendCamera } from '../../components/friends/FriendCamera';
import { PeopleScreen, PeopleTop } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { LoadingList } from '../../components/states';
import { friendsData } from '../../data';
import { useAuth } from '../../lib/auth';
import { FRIENDS_PATH, MY_FRIEND_CODE_PATH, SCAN_FRIEND_PATH } from '../../lib/friends';

const TITLE = "Scan a friend's code";

export default function ScanFriendScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { read, camera } = useLocalSearchParams<{
    /** Boards: a text, as if the camera had read it. */
    read?: string;
    /** Boards: the camera not allowed yet, or refused for good. */
    camera?: 'ask' | 'refused';
  }>();
  const { outcome, busy, add, clear } = useAddFriend();
  const last = useRef('');
  const scan = (text: string) => {
    last.current = text;
    add(text);
  };
  useEffect(() => {
    if (read && status === 'signedIn') add(read);
  }, [read, status, add]);

  const back = () => (router.canGoBack() ? router.back() : router.replace(FRIENDS_PATH as Href));
  const top = <PeopleTop title={TITLE} onBack={back} />;
  if (status !== 'signedIn') {
    return (
      <PeopleScreen top={top} testID="friend-scan-off">
        <SignInGate title="Sign in to add a friend" next={SCAN_FRIEND_PATH}>
          {null}
        </SignInGate>
      </PeopleScreen>
    );
  }
  if (outcome) {
    return (
      <AddResult
        key={outcome.status}
        outcome={outcome}
        top={top}
        onAgain={clear}
        onRetry={() => scan(last.current || (read ?? ''))}
      />
    );
  }
  if (busy) {
    return (
      <PeopleScreen top={top} testID="friend-adding">
        <LoadingList label="Adding your friend" rows={1} />
      </PeopleScreen>
    );
  }
  return (
    <FriendCamera
      onRead={scan}
      onBack={back}
      onMyCode={() => router.push(MY_FRIEND_CODE_PATH as Href)}
      off={camera ?? false}
      codes={friendsData().simulatedCodes}
    />
  );
}
