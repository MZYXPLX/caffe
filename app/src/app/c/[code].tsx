// A community's invite link, https://commotion.app/c/<code> (N7's inviteLink), opened in the app:
// sign in from the invite (6.8), or join straight away when already signed in.
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

export default function CommunityInviteLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return (
    <Redirect
      href={{ pathname: '/sign-in/invite', params: code ? { code } : {} } as unknown as Href}
    />
  );
}
