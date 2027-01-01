import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useState } from 'react';

/** Whether the screen is the one that shows: a camera does not run under another page. */
export function useInFront(): boolean {
  const navigation = useContext(NavigationContext);
  const [front, setFront] = useState(true);
  useEffect(() => {
    if (!navigation) return;
    const stops = [
      navigation.addListener('focus', () => setFront(true)),
      navigation.addListener('blur', () => setFront(false)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [navigation]);
  return front;
}
