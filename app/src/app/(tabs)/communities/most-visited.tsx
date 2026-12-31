// Most visited this month (12.24): every community that had guests, behind "See all" on the Communities tab.
import { useRouter, type Href } from 'expo-router';

import { MostVisitedView } from '../../../components/communities/MostVisited';
import { useMostVisited } from '../../../data';
import { useBackName } from '../../../lib/backName';

export default function MostVisitedScreen() {
  const router = useRouter();
  const visited = useMostVisited();
  return (
    <MostVisitedView
      loaded={visited}
      backTo={useBackName('Communities')}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/communities' as Href)
      }
      onCommunity={(id) =>
        router.push({ pathname: '/communities/[id]', params: { id } } as unknown as Href)
      }
    />
  );
}
