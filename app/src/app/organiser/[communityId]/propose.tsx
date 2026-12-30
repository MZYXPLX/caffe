// The form was called this before: whoever still comes this way goes on to it.
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

export default function OldPostEventScreen() {
  const params = useLocalSearchParams();
  return (
    <Redirect href={{ pathname: '/organiser/[communityId]/post', params } as unknown as Href} />
  );
}
