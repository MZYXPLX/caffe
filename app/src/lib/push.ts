// This phone's side of pushes: its token on the server, Android's channels, the number on the icon
// and leaving all of it behind at sign-out. components/Pushes.tsx calls it; how a push is written and
// sent is in docs/contracts/pushes.md. Everything here does nothing until PUSHES_WORK, and a phone
// that refuses notifications never gives a token: the list in the app (7.8) fills all the same.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, type DevicePushToken } from 'expo-notifications';
import { Platform } from 'react-native';

import { devicePlatform, ensureDeviceRegistered, getStoredDevice } from './device';
import { inExpoGo } from './expoGo';
import { LEADERBOARD_SHOWN, PUSHES_WORK } from './firstVersion';
import { onReviewServer } from './reviewServer';
import type { TypedSupabaseClient } from './supabase';

/**
 * Android's groups, by the name the server sends (private.notice_kinds). A push to one the phone
 * does not have is never shown, so a new one needs an app update first.
 */
const ALL_CHANNELS = [
  { id: 'cards', name: 'Punch cards and rewards', importance: AndroidImportance.DEFAULT },
  { id: 'events', name: 'Communities and events', importance: AndroidImportance.HIGH },
  { id: 'xp', name: 'Challenges and season', importance: AndroidImportance.DEFAULT },
  { id: 'messages', name: 'Messages', importance: AndroidImportance.HIGH },
  { id: 'work', name: 'Waiting for your answer', importance: AndroidImportance.HIGH },
];
/** The server sends nothing to 'xp' while the leaderboard is hidden (private.leaderboard_shown). */
const CHANNELS = ALL_CHANNELS.filter(({ id }) => LEADERBOARD_SHOWN || id !== 'xp');

/** Longer than this and the next try, when the app comes to the front, does it. */
const WAIT_MS = 10_000;

/** What the server has from this launch, so that it hears a token once. */
let stored: { device: string; token: string } | null = null;
/** Who turned notifications on by hand. Only then does this register a phone. */
let turnedOnBy: string | null = null;
/** One thing at a time: signing out and in again must end with the new token. */
let queue: Promise<void> = Promise.resolve();

function next(step: () => Promise<void>): Promise<void> {
  queue = queue.then(step).catch((error: unknown) => {
    console.warn('Pushes', error instanceof Error ? error.message : error);
  });
  return queue;
}

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('took too long')), WAIT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Android 13 asks its question only once the app has a channel. */
export async function makeChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all(
    CHANNELS.map(({ id, ...channel }) => Notifications.setNotificationChannelAsync(id, channel)),
  );
}

/**
 * Gives the server this phone's token, if the phone allows notifications and is the one the person
 * is signed in on. Safe to call often: it does something once a launch, and when the token changes,
 * which `native` is then. It never fails: the next call tries again.
 */
export function syncPush(client: TypedSupabaseClient, native?: DevicePushToken): Promise<void> {
  // The review database sends none (docs/contracts/sign-in.md).
  if (!PUSHES_WORK || !devicePlatform() || onReviewServer() || inExpoGo()) {
    return Promise.resolve();
  }
  return next(async () => {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const userId = (await client.auth.getSession()).data.session?.user.id;
    if (!userId) return;

    let device = await getStoredDevice();
    if (device?.userId !== userId) {
      // Signing in registers the phone, but may have failed. Turning notifications on by hand says
      // that it is this person's own.
      if (turnedOnBy !== userId) return;
      await ensureDeviceRegistered(client, userId);
      device = await getStoredDevice();
    }
    if (!device || device.moved || (!native && stored?.device === device.id)) return;

    await makeChannels();
    const { data: token } = await inTime(
      Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId,
        // Without it this asks the phone for its token again, and the listener hears that.
        ...(native && { devicePushToken: native }),
      }),
    );
    if (stored?.device === device.id && stored.token === token) return;
    const { error } = await client.rpc('set_push_token', {
      p_device_id: device.id,
      p_token: token,
    });
    // P0002: the account has moved to another phone, and that one gets the pushes.
    if (error?.code === 'P0002') return;
    if (error) throw error;
    stored = { device: device.id, token };
  });
}

/** The person turned notifications on, on 18.3 or in Profile. */
export function pushesTurnedOnBy(userId: string): void {
  turnedOnBy = userId;
}

/**
 * The phone's own part of signing out. The server drops the token with the device; without internet
 * it cannot, so the phone gives the token up as well. Nothing of the person stays on the phone.
 */
export function stopPushes(): Promise<void> {
  if (!PUSHES_WORK || !devicePlatform() || inExpoGo()) return Promise.resolve();
  return next(async () => {
    stored = null;
    turnedOnBy = null;
    await Promise.allSettled([
      inTime(Notifications.unregisterForNotificationsAsync()),
      Notifications.dismissAllNotificationsAsync(),
      Notifications.setBadgeCountAsync(0),
    ]);
  });
}

/** The number on the iPhone's icon, as the server counts it for a push. */
export async function refreshBadge(client: TypedSupabaseClient): Promise<void> {
  if (!PUSHES_WORK || Platform.OS !== 'ios') return;
  const { data, error } = await client.rpc('my_badge_count');
  if (!error) await Notifications.setBadgeCountAsync(data);
}
