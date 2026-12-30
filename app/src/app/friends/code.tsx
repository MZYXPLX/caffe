// Your friend code (7.43): what a friend scans. It and the camera take each other's place, so that Back
// leads from both to where "Add a friend" was.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { CodeWords, FriendCodeView } from '../../components/friends/FriendCodeView';
import { FriendCodeOutline } from '../../components/outlines/friends';
import { BackTo } from '../../components/friends/parts';
import { PeopleScreen } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { useOwnPage } from '../../data';
import { useAuth } from '../../lib/auth';
import { FRIENDS_PATH, MY_FRIEND_CODE_PATH, SCAN_FRIEND_PATH } from '../../lib/friends';
import { previewExpired } from '../../lib/preview';

export default function MyFriendCodeScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const back = () => (router.canGoBack() ? router.back() : router.replace(FRIENDS_PATH as Href));
  if (status === 'signedIn') return <Mine onBack={back} />;
  return (
    <PeopleScreen
      top={<BackTo page="Friends" onBack={back} />}
      streets={false}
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
  const router = useRouter();
  const page = useOwnPage();
  // Boards: the code as it is after a while away.
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  return (
    <FriendCodeView
      me={page.status === 'ready' ? page.data : null}
      onBack={onBack}
      onScan={() => router.replace(SCAN_FRIEND_PATH as Href)}
      startExpired={previewExpired(preview)}
    />
  );
}
