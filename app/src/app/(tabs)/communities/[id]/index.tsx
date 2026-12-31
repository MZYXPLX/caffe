// A community's page (12.3 to 12.5, 12.8, 13.1, 13.13) on its own path, over the Communities tab.
import { useLocalSearchParams } from 'expo-router';

import { CommunityPageScreen } from '../../../../components/communities/CommunityPageScreen';
import { startsAfresh } from '../../../../lib/afresh';

function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CommunityPageScreen id={id} />;
}

export default startsAfresh(CommunityScreen);
