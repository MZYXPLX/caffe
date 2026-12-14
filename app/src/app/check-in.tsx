// Check in (canvas 7a to 7c): the pass a barista scans, its expired state, and the success a
// recorded scan brings. Opened from the café sheet or page (within 150 m) and from Home; Close and
// Done go back to where the customer came from. In S1 the code and the scan are invented, through
// src/data (D51); M5 swaps in the real pass and the server's scan result.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { PassView } from '../components/checkIn/PassView';
import { SuccessView } from '../components/checkIn/SuccessView';
import { useCheckInPass, useCheckInScans, type CheckInVisit } from '../data';
import { haptics } from '../lib/haptics';
import { previewCheckIn } from '../lib/preview';
import { usePassWindow } from '../lib/usePassWindow';
import { colors } from '../theme';

export default function CheckInScreen() {
  const router = useRouter();
  const { cafe, preview } = useLocalSearchParams<{ cafe?: string; preview?: string }>();
  // How this pass opened stays fixed for as long as it is showing.
  const [opened] = useState(() => previewCheckIn(preview));
  const pass = useCheckInPass(cafe);
  const [visit, setVisit] = useState<CheckInVisit | null>(null);
  const clock = usePassWindow({ startExpired: opened.expired, showing: visit === null });

  useCheckInScans(cafe, opened.scenario, pass.status === 'ready' && visit === null, setVisit);

  // An expired pass is a warning (canvas Motion, "Haptics"), and screen readers hear it.
  useEffect(() => {
    if (!clock.expired || visit) return;
    haptics.warning();
    AccessibilityInfo.announceForAccessibility(
      'This code has expired. Nothing was added to your card.',
    );
  }, [clock.expired, visit]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

  if (pass.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (pass.status === 'error' || !pass.data) return <Redirect href={'/' as Href} />;

  if (visit) {
    return (
      <SuccessView
        visit={visit}
        onDone={leave}
        // Wallet and rewards come in step 7; until then a marked stand-in.
        onSeeReward={() =>
          router.push({
            pathname: '/not-built',
            params: { title: `Your ${visit.cafe.shortName} reward` },
          } as unknown as Href)
        }
      />
    );
  }
  return <PassView pass={pass.data} clock={clock} onClose={leave} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
