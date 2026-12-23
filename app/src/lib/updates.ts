// Preview updates (D52): new JavaScript sent to the installed test build. See docs/PREVIEWS.md.
import { reloadAppAsync } from 'expo';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, DevSettings, Platform } from 'react-native';

import type { AppEnv } from './appEnv';

/** Dev and staging builds with updates switched on. Never production. */
export function previewUpdatesOn(appEnv: AppEnv): boolean {
  return appEnv !== 'prod' && Updates.isEnabled;
}

/** Starts the app's JavaScript again: the running update, the dev server's bundle, or the page. */
export async function reloadApp(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.location.reload();
    return;
  }
  if (Updates.isEnabled) {
    await Updates.reloadAsync();
    return;
  }
  // A production build has updates off, and the dev menu's reload does nothing there.
  if (__DEV__) DevSettings.reload();
  else await reloadAppAsync();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "14 Dec, 3:05 pm", in the phone's time zone. */
export function formatUpdateTime(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const half = hours < 12 ? 'am' : 'pm';
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${hours % 12 || 12}:${minutes} ${half}`;
}

/** What code is running: a downloaded update's message and date, or the code in the build. */
export function runningUpdate(): string {
  // No update id: the web, or code served by the dev server.
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return 'Built-in code';
  // Set by scripts/publish-preview.mjs and built into the update's own JavaScript. Keep it as a
  // literal `process.env.NAME` read, or Expo does not inline it.
  const message = process.env.EXPO_PUBLIC_UPDATE_MESSAGE || 'Update';
  return Updates.createdAt ? `${message} · ${formatUpdateTime(Updates.createdAt)}` : message;
}

// Launch and coming back to the front can overlap: one check at a time.
let checking = false;

async function checkForUpdate(): Promise<void> {
  if (checking) return;
  checking = true;
  try {
    const result = await Updates.checkForUpdateAsync();
    if (result.isAvailable || result.isRollBackToEmbedded) await Updates.fetchUpdateAsync();
  } catch {
    // Offline, or running from the dev server. The next return to the app tries again.
  } finally {
    checking = false;
  }
}

/** While `on`, looks for an update now and each time the app comes back to the front. */
export function useUpdateChecks(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    checkForUpdate();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkForUpdate();
    });
    return () => subscription.remove();
  }, [on]);
}
