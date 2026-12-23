// Redeem a reward (canvas 8d): the code a barista scans, over the whole screen like the check-in
// pass. Close and "Not now, keep my reward" go back with the reward kept. Nothing on the phone
// redeems a reward: only the barista's scan does, on the simulated world until M5 (D51, D63).
// Once it is redeemed, the reward leaves the card and the screen goes back.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { AnotherPhoneView } from '../components/account/AnotherPhoneView';
import { FormScreen } from '../components/FormScreen';
import { RedeemOutline } from '../components/outlines/pass';
import { ReadFailed } from '../components/states';
import { RedeemView } from '../components/wallet/RedeemView';
import { dataNow, useRedeemPass, useRedeemScans } from '../data';
import { useAccountMoved } from '../lib/device';
import { haptics } from '../lib/haptics';
import { usePassWindow } from '../lib/usePassWindow';
import { colors } from '../theme';

export default function RedeemScreen() {
  const router = useRouter();
  const { cafe, reward } = useLocalSearchParams<{ cafe?: string; reward?: string }>();
  const loaded = useRedeemPass(cafe, reward);
  const moved = useAccountMoved();
  const clock = usePassWindow();
  const showing = loaded.status === 'ready' && loaded.data !== null;
  useRedeemScans(cafe, reward, showing);

  // Shown, then gone from the card: the barista redeemed it.
  const [shown, setShown] = useState(false);
  if (showing && !shown) setShown(true);
  const used = shown && !moved && loaded.status === 'ready' && !loaded.data;
  useEffect(() => {
    if (!used) return;
    if (router.canGoBack()) router.back();
    else router.replace('/wallet' as Href);
  }, [used, router]);

  // An expired code is a warning, as on the check-in pass (canvas Motion, "Haptics").
  useEffect(() => {
    if (!clock.expired || moved) return;
    haptics.warning();
    AccessibilityInfo.announceForAccessibility('This code has expired. Your reward is kept.');
  }, [clock.expired, moved]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/wallet' as Href));

  if (moved) {
    const next = `/redeem?cafe=${cafe ?? ''}&reward=${reward ?? ''}`;
    return <AnotherPhoneView next={next} onClose={leave} />;
  }
  if (loaded.status === 'loading') return <RedeemOutline onClose={leave} />;
  // The reward was just used: this page closes itself.
  if (used) return <View style={styles.loading} />;
  if (loaded.status === 'error') {
    return (
      <FormScreen testID="redeem-failed" onBack={leave}>
        <ReadFailed needs="Your reward needs" code={false} />
      </FormScreen>
    );
  }
  if (!loaded.data) return <Redirect href={'/wallet' as Href} />;

  return <RedeemView pass={loaded.data} clock={clock} now={dataNow()} onClose={leave} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
