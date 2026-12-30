// A reward's code (10.5), over the whole screen like Show my card. Close and "Not now, keep my reward" go back
// with the reward kept: nothing on the phone uses it up, only the barista's scan does. Once it is used, here or
// from another phone, the reward leaves the card and the screen says so.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { AnotherPhoneView } from '../components/account/AnotherPhoneView';
import { FormScreen } from '../components/FormScreen';
import { RedeemOutline } from '../components/outlines/pass';
import { ReadFailed } from '../components/states';
import { goneText, RewardUsed, type RewardGone } from '../components/wallet/RewardReady';
import { RedeemView } from '../components/wallet/RedeemView';
import {
  dataNow,
  useRedeemPass,
  useRewardDigits,
  useRedeemScans,
  useWalletCard,
  type RedeemPass,
  type WalletCard,
} from '../data';
import { useAccountMoved } from '../lib/device';
import { haptics } from '../lib/haptics';
import { usePassWindow } from '../lib/usePassWindow';
import { isExpired } from '../lib/wallet';

/**
 * Why the reward is gone. It ran out while its code showed, or the order that made it was undone; otherwise the
 * barista scanned it, or it was used from another phone.
 */
function whyGone({ reward }: RedeemPass, card: WalletCard | null, now: Date): RewardGone {
  if (isExpired(reward, now)) return 'ended';
  const undone = card?.history.some((visit) => visit.undone && visit.at === reward.earnedAt);
  return undone ? 'takenBack' : 'used';
}

export default function RedeemScreen() {
  const router = useRouter();
  const { cafe, reward } = useLocalSearchParams<{ cafe?: string; reward?: string }>();
  const loaded = useRedeemPass(cafe, reward);
  const moved = useAccountMoved();
  const clock = usePassWindow();
  const showing = loaded.status === 'ready' && loaded.data !== null;
  const digits = useRewardDigits(reward, showing && !clock.expired && !moved);
  useRedeemScans(cafe, reward, showing);

  // Shown, then gone from the card.
  const [shown, setShown] = useState<RedeemPass | null>(null);
  if (showing && loaded.data && shown?.reward.id !== loaded.data.reward.id) setShown(loaded.data);
  const gone = shown && !moved && loaded.status === 'ready' && !loaded.data ? shown : null;
  const card = useWalletCard(gone ? cafe : undefined);
  const asked = gone !== null && card.status !== 'loading';
  const [end, setEnd] = useState<{ how: RewardGone; at: Date } | null>(null);
  if (gone && asked && !end) {
    const at = dataNow();
    setEnd({ how: whyGone(gone, card.status === 'ready' ? card.data : null, at), at });
  }
  useEffect(() => {
    if (!end) return;
    if (end.how === 'used') haptics.success();
    AccessibilityInfo.announceForAccessibility(`${goneText(end.how, end.at)}.`);
  }, [end]);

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
  if (gone) {
    return end ? (
      <RewardUsed
        card={gone.card}
        item={gone.reward.item}
        how={end.how}
        now={end.at}
        onDone={leave}
      />
    ) : (
      <RedeemOutline onClose={leave} />
    );
  }
  if (loaded.status === 'error') {
    return (
      <FormScreen testID="redeem-failed" onBack={leave}>
        <ReadFailed needs="Your reward needs" code={false} />
      </FormScreen>
    );
  }
  if (!loaded.data) return <Redirect href={'/wallet' as Href} />;

  return <RedeemView pass={loaded.data} digits={digits} clock={clock} onClose={leave} />;
}
