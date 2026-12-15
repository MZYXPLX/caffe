// A marked stand-in for something a later step builds, named by the button that led here, such
// as "Call Grove" or "See all 128 reviews".
import { useLocalSearchParams } from 'expo-router';

import { StackPlaceholder } from '../components/Placeholder';

export default function NotBuiltScreen() {
  const { title } = useLocalSearchParams<{ title?: string }>();
  return <StackPlaceholder title={title || 'Not built yet'} />;
}
