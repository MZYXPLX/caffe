// One chat, from the list, a friend's row or page, or a tapped push.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ChatView } from '../../components/chats/ChatView';
import { SignInGate } from '../../components/SignInGate';
import { chatPath, CHATS_PATH } from '../../lib/chats';

export default function ChatScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace(CHATS_PATH as Href));
  return (
    <SignInGate title="Sign in to read your messages" next={chatPath(id)}>
      <ChatView id={id} onBack={back} />
    </SignInGate>
  );
}
