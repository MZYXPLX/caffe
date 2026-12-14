// Redeem a reward (canvas 8d): the code a barista scans, over the whole screen like the check-in
// pass. Close and "Not now, keep my reward" go back with the reward kept. The code is invented in
// S1, through src/data (D51); nothing on the phone redeems a reward (M5: the barista's scan).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { RedeemView } from '../components/wallet/RedeemView';
import { useRedeemPass } from '../data';
import { haptics } from '../lib/haptics';
import { previewWallet } from '../lib/preview';
import { usePassWindow } from '../lib/usePassWindow';
import { colors } from '../theme';

export default function RedeemScreen() {
  const router = useRouter();
  const { cafe, reward, preview } = useLocalSearchParams<{
    cafe?: string;
    reward?: string;
    preview?: string;
  }>();
  const loaded = useRedeemPass(cafe, reward, previewWallet(preview));
  const clock = usePassWindow();

  // An expired code is a warning, as on the check-in pass (canvas Motion, "Haptics").
  useEffect(() => {
    if (!clock.expired) return;
    haptics.warning();
    AccessibilityInfo.announceForAccessibility('This code has expired. Your reward is kept.');
  }, [clock.expired]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/wallet' as Href));

  if (loaded.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (loaded.status === 'error' || !loaded.data) return <Redirect href={'/wallet' as Href} />;

  return <RedeemView pass={loaded.data} clock={clock} now={new Date()} onClose={leave} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
