// Pushes in the app: keeps this phone's token on the server, shows a push that arrives while the app
// is open as a banner, and opens the screen a push is about when it is tapped, also when that tap
// starts the app. Drawn once, after the navigator. It draws nothing until PUSHES_WORK, and never on a
// café's counter phone.
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';

import { accountData } from '../data';
import type { NoticeTarget } from '../data';
import { useAuth } from '../lib/auth';
import { useCounterMode } from '../lib/counterMode';
import { devicePlatform } from '../lib/device';
import { inExpoGo } from '../lib/expoGo';
import { PUSHES_WORK } from '../lib/firstVersion';
import { isAskedThere, useIsAskedThere } from '../lib/hangoutOnScreen';
import { haptics } from '../lib/haptics';
import { refreshBadge, stopPushes, syncPush } from '../lib/push';
import { noticePath, openNotice } from './account/openNotice';
import { signInHref } from './SignInGate';
import { TopBanner } from './TopBanner';

/** How long a push stays over the screen. */
export const PUSH_BANNER_MS = 6000;

type Arrived = {
  key: string;
  title: string | null;
  text: string;
  /** Its row in the list, or null when it has none. */
  notice: string | null;
  target: NoticeTarget | null;
  kind: string | null;
};

/** What the server put in the push (claim_pushes): {id, kind, target}. Anything else opens the list. */
function read({ request }: Notifications.Notification): Arrived {
  const { title, body, data } = request.content;
  const target = data?.target as NoticeTarget | null | undefined;
  return {
    key: request.identifier,
    title: title ?? null,
    text: body ?? '',
    notice: typeof data?.id === 'string' ? data.id : null,
    target: typeof target?.screen === 'string' ? target : null,
    kind: typeof data?.kind === 'string' ? data.kind : null,
  };
}

export function Pushes() {
  return PUSHES_WORK && devicePlatform() && !inExpoGo() ? <PushesOn /> : null;
}

function PushesOn() {
  const { client, status } = useAuth();
  const counter = useCounterMode();
  const router = useRouter();
  const [banner, setBanner] = useState<Arrived | null>(null);
  const known = status !== 'loading' && counter !== 'loading';
  const on = Boolean(client) && status === 'signedIn' && counter === 'off';
  const toSignIn = Boolean(client) && status === 'signedOut' && counter === 'off';

  // The app shows its own banner, so the phone shows none while the app is open.
  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
    });
  }, []);

  useEffect(() => {
    if (!client || !on) return;
    const refresh = () => {
      void syncPush(client);
      void refreshBadge(client).catch(() => {});
    };
    refresh();
    // Also after the phone's settings, where notifications may have been turned on.
    const front = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    const token = Notifications.addPushTokenListener((native) => void syncPush(client, native));
    const arrival = Notifications.addNotificationReceivedListener((notification) => {
      const push = read(notification);
      accountData().noticeArrived(push.target);
      if (isAskedThere(push.target)) return;
      setBanner(push);
      haptics.light();
      // Android reads the banner out itself (accessibilityLiveRegion).
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(
          [push.title, push.text].filter(Boolean).join('. '),
        );
      }
    });
    return () => {
      front.remove();
      token.remove();
      arrival.remove();
      setBanner(null);
    };
  }, [client, on]);

  // However the session ended: Sign out, a deleted account, or the server.
  const wasIn = useRef(false);
  useEffect(() => {
    if (status === 'signedOut' && wasIn.current) void stopPushes();
    if (status !== 'loading') wasIn.current = status === 'signedIn' && Boolean(client);
  }, [client, status]);

  const open = useCallback(
    ({ notice, ...about }: Arrived) => {
      if (notice) void accountData().markNoticeRead(notice);
      openNotice(router, about, '/notifications');
    },
    [router],
  );

  // A tap on the phone's own notification, also the one that started the app: that one waits until
  // it is known who is signed in. It is forgotten at once, so the next start does not open it again.
  // Somebody who is signed out by now signs in first, and then it opens.
  const tap = Notifications.useLastNotificationResponse();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!tap || !known) return;
    const push = read(tap.notification);
    if (opened.current === push.key) return;
    opened.current = push.key;
    Notifications.clearLastNotificationResponse();
    if (on) open(push);
    else if (toSignIn) router.navigate(signInHref(noticePath(push) ?? '/notifications'));
  }, [known, on, open, router, tap, toSignIn]);

  // They went to the hangout itself.
  const isThere = useIsAskedThere(banner?.target);
  if (banner && isThere) setBanner(null);

  const key = banner?.key;
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setBanner(null), PUSH_BANNER_MS);
    return () => clearTimeout(timer);
  }, [key]);

  if (!banner) return null;
  return (
    <TopBanner
      testID="push-banner"
      title={banner.title}
      text={banner.text}
      hint="Opens it"
      short
      onPress={() => {
        setBanner(null);
        open(banner);
      }}
    />
  );
}
