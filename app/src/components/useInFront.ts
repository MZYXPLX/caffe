// A sheet is a window of its own. Android takes it away with the page that opened it; an iPhone
// leaves it over whatever opens next, for example the page of a notification that is tapped while a
// question is open. So on an iPhone a sheet shows only while its own page is the one in front.
import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

export function useInFront(): boolean {
  const navigation = useContext(NavigationContext);
  const listen = useCallback(
    (changed: () => void) => {
      const off = [
        navigation?.addListener('focus', changed),
        navigation?.addListener('blur', changed),
      ];
      return () => off.forEach((stop) => stop?.());
    },
    [navigation],
  );
  const inFront = useSyncExternalStore(listen, () => navigation?.isFocused() ?? true);
  return Platform.OS !== 'ios' || inFront;
}
