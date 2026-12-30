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
  useRewardEnd,
  type RedeemPass,
  type RewardEnd,
} from '../data';
import { useAccountMoved } from '../lib/device';
import { haptics } from '../lib/haptics';
import { usePassWindow } from '../lib/usePassWindow';
import { isExpired } from '../lib/wallet';

/**
 * Why the reward is gone. Only the server says that it was used, here or from another phone, or went with the order
 * that filled the card, their own or a friend's. The phone knows by itself that it ran out.
 */
const whyGone = ({ reward }: RedeemPass, end: RewardEnd | null, now: Date): RewardGone =>
  end?.how ?? (isExpired(reward, now) ? 'ended' : 'gone');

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
  const asked = useRewardEnd(gone ? reward : undefined);
  const [end, setEnd] = useState<{ how: RewardGone; at: Date; usedAt?: Date } | null>(null);
  if (gone && asked.status !== 'loading') {
    const said = asked.status === 'ready' ? asked.data : null;
    const at = dataNow();
    const how = whyGone(gone, said, at);
    // Said once. Where the server could not be asked at first, its answer takes the place of what was said.
    if (!end || (end.how === 'gone' && how !== 'gone')) {
      setEnd({ how, at, usedAt: said?.how === 'used' ? new Date(said.at) : undefined });
    }
  }
  useEffect(() => {
    if (!end) return;
    if (end.how === 'used') haptics.success();
    AccessibilityInfo.announceForAccessibility(`${goneText(end.how, end.at, end.usedAt)}.`);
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
        usedAt={end.usedAt}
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
