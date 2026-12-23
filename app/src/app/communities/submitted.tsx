// Community sent (12.18): what happens next, then back to the tab, where the request now waits.
import { useRouter, type Href } from 'expo-router';

import { CommunitySentView } from '../../components/communities/CommunityRequestViews';
import { useCommunityPushes } from '../../data';

export default function CommunitySentScreen() {
  const router = useRouter();
  const pushes = useCommunityPushes();
  return (
    <CommunitySentView pushes={pushes} onDone={() => router.dismissTo('/communities' as Href)} />
  );
}
