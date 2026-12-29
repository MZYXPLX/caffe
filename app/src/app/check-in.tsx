// Show my card (9.1, 9.2, 18.5): the code a barista scans, the same once it ran out, and the success a
// recorded scan brings: 9.3, or 9.4 when the scan checked the customer in at an event. The path and the
// test ids keep their old name, /check-in: links and notifications have it. Opened from the café sheet
// or page (within 150 m) and from Home; Close and
// Done go back to where the customer came from. Until the server takes over (M5), the pass and
// the barista's scan run on the simulated world, through src/data (D51, D63).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { EventSuccessView } from '../components/checkIn/EventSuccessView';
import { AnotherPhoneView } from '../components/account/AnotherPhoneView';
import { PassView } from '../components/checkIn/PassView';
import { FormScreen } from '../components/FormScreen';
import { PassOutline } from '../components/outlines/pass';
import { signInHref } from '../components/SignInGate';
import { MY_CODE, ReadFailed } from '../components/states';
import { SuccessView } from '../components/checkIn/SuccessView';
import {
  dataNow,
  useCheckInPass,
  useCheckInScans,
  useEventCheckIn,
  useShareOrders,
  type CheckInVisit,
} from '../data';
import { useAskNotifications } from '../lib/askNotifications';
import { useAuthIfAny } from '../lib/auth';
import { useAccountMoved } from '../lib/device';
import { canShareNow, sharePath } from '../lib/friends';
import { OnScreen } from '../lib/onScreen';
import { haptics } from '../lib/haptics';
import { previewExpired } from '../lib/preview';
import { usePassWindow } from '../lib/usePassWindow';
import { cardHref, rewardHref } from '../lib/wallet';
import { colors } from '../theme';

export default function CheckInScreen() {
  const router = useRouter();
  const { cafe, preview, own } = useLocalSearchParams<{
    cafe?: string;
    preview?: string;
    /** The code with no café in mind ("Show my card" on a screen that did not load). */
    own?: string;
  }>();
  // How this pass opened stays fixed for as long as it is showing.
  const [startExpired] = useState(() => previewExpired(preview));
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const pass = useCheckInPass(cafe, Boolean(own));
  const moved = useAccountMoved();
  const [visit, setVisit] = useState<CheckInVisit | null>(null);
  const clock = usePassWindow({ startExpired, showing: visit === null });
  // What being there at an event added to the visit (9.4); null for an ordinary visit.
  const atEvent = useEventCheckIn(visit?.visitId);
  // Sharing this order's punches (D128), asked once it is recorded.
  const orders = useShareOrders(visit !== null);
  const order = orders.find((o) => o.visitId === visit?.visitId);
  const onShare =
    order && canShareNow(order, dataNow())
      ? () => router.push(sharePath(order.visitId) as Href)
      : undefined;
  // Back here after sharing: the cups that landed are no longer true, so the card shows instead.
  const sharedAt = order && order.shared > 0 ? order.cafe.id : null;
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!sharedAt) return;
    const toCard = () => router.dismissTo(cardHref(sharedAt) as Href);
    if (screen && !screen.isFocused()) return screen.onFocus(toCard);
    toCard();
  }, [sharedAt, screen, router]);

  useCheckInScans(
    cafe ?? (own ? '' : undefined),
    pass.status === 'ready' && visit === null,
    setVisit,
  );

  // An expired pass is a warning (canvas Motion, "Haptics"), and screen readers hear it.
  useEffect(() => {
    if (!clock.expired || visit || moved) return;
    haptics.warning();
    AccessibilityInfo.announceForAccessibility(
      'This code ran out. Nothing was added to your card.',
    );
  }, [clock.expired, visit, moved]);

  const askNotifications = useAskNotifications();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));

  if (moved && !visit) {
    return (
      <AnotherPhoneView next={own ? MY_CODE : `/check-in?cafe=${cafe ?? ''}`} onClose={leave} />
    );
  }
  if (pass.status === 'loading') {
    return <PassOutline onClose={leave} />;
  }
  if (pass.status === 'error') {
    return (
      <FormScreen testID="check-in-failed" onBack={leave}>
        <ReadFailed needs="Your code needs" code={false} />
      </FormScreen>
    );
  }
  if (!pass.data) {
    // Nobody signed in: sign-in, and then back here with the code.
    const here = cafe ? `/check-in?cafe=${encodeURIComponent(cafe)}` : MY_CODE;
    return <Redirect href={signedOut ? signInHref(here, 'card') : ('/explore' as Href)} />;
  }

  if (visit && atEvent.status === 'loading') return <View style={styles.loading} />;
  const check = atEvent.status === 'ready' ? atEvent.data : null;
  if (visit && check) {
    const eventId = check.event.id;
    return (
      <EventSuccessView
        visit={visit}
        check={check}
        // The card in Wallet (10.3), or its reward (10.4), the pass closed behind it.
        onSeeCard={() => router.dismissTo(cardHref(visit.cafe.id) as Href)}
        onSeeReward={() => router.dismissTo(rewardHref(visit.cafe.id) as Href)}
        onBackToEvent={() => router.dismissTo(`/communities/event/${eventId}` as Href)}
        onShare={onShare}
      />
    );
  }
  if (visit) {
    return (
      <SuccessView
        visit={visit}
        onDone={() => {
          leave();
          // The first punch, or a full card since: 18.3 asks now, never at launch.
          askNotifications();
        }}
        // The reward in Wallet (8c), the pass closed behind it.
        onSeeReward={() => router.dismissTo(rewardHref(visit.cafe.id) as Href)}
        onShare={onShare}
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
