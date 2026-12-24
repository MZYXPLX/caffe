// One chat, from the list, a friend's row or page, a hangout, or a tapped push. How to open it from
// somewhere else: docs/contracts/chat-screen.md.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ChatView } from '../../components/chats/ChatView';
import { ChatOutline } from '../../components/outlines/chats';
import { PeopleScreen, PeopleTop } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { useAuth } from '../../lib/auth';
import { chatPath, CHATS_PATH } from '../../lib/chats';

export default function ChatScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace(CHATS_PATH as Href));
  if (status === 'signedIn') return <ChatView id={id} onBack={back} />;
  return (
    <PeopleScreen top={<PeopleTop title="Chat" onBack={back} />} testID="chat-loading">
      <SignInGate
        title="Sign in to read your messages"
        next={chatPath(id)}
        outline={<ChatOutline />}
      >
        {null}
      </SignInGate>
    </PeopleScreen>
  );
}
