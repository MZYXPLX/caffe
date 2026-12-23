import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

/**
 * A tab's screen stays open under every other page, with what it has read. A board that shows it
 * from its first moment gives it a new `afresh`, and it starts again.
 */
export function startsAfresh(Screen: () => ReactElement | null): () => ReactElement {
  return function Afresh() {
    const { afresh } = useLocalSearchParams<{ afresh?: string }>();
    return <Screen key={afresh ?? ''} />;
  };
}
