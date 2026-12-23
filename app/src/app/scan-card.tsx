// The app's own scanner for a printed one-time card, opened from Wallet. The camera is asked for only
// here, and only when the person taps to allow it. A card's code goes to its own page (c/[code]).
import { useRouter, type Href } from 'expo-router';

import { CardScanner } from '../components/checkIn/CardScanner';
import { simulatedCards } from '../data';
import { cardLinkPath } from '../lib/printedCard';

export default function ScanCardScreen() {
  const router = useRouter();
  return (
    <CardScanner
      onCard={(code) => router.replace(cardLinkPath(code) as Href)}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
      simulated={simulatedCards()}
    />
  );
}
