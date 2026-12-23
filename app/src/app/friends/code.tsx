// My friend code (D128): what a friend scans.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { CodeWords, FriendCodeView } from '../../components/friends/FriendCodeView';
import { FriendCodeOutline } from '../../components/outlines/friends';
import { PeopleScreen, PeopleTop } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { useOwnPage } from '../../data';
import { useAuth } from '../../lib/auth';
import { FRIENDS_PATH, MY_FRIEND_CODE_PATH } from '../../lib/friends';
import { previewExpired } from '../../lib/preview';

export default function MyFriendCodeScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const back = () => (router.canGoBack() ? router.back() : router.replace(FRIENDS_PATH as Href));
  if (status === 'signedIn') return <Mine onBack={back} />;
  return (
    <PeopleScreen
      top={<PeopleTop title="My friend code" onBack={back} />}
      testID="friend-code-screen"
    >
      <SignInGate
        title="Sign in to show your friend code"
        next={MY_FRIEND_CODE_PATH}
        outline={
          <>
            <CodeWords />
            <FriendCodeOutline />
          </>
        }
      >
        {null}
      </SignInGate>
    </PeopleScreen>
  );
}

function Mine({ onBack }: { onBack: () => void }) {
  const page = useOwnPage();
  // Boards: the code as it is after a while away.
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  return (
    <FriendCodeView
      me={page.status === 'ready' ? page.data : null}
      onBack={onBack}
      startExpired={previewExpired(preview)}
    />
  );
}
