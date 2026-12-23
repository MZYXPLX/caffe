// The hidden test login in a production build works on the review database only, never on production
// (docs/contracts/sign-in.md, "The hidden test login"). Once it has worked, the phone remembers
// "review" and the whole app starts again on that database until it signs out.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { getAppEnv } from './appEnv';

const KEY = 'caffe.review';

/** The host alone: a trailing slash or a capital letter does not make it another database. */
const hostOf = (url: string | undefined) =>
  (url ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[/:?#].*$/, '');

/** The review database, or null when this build does not know it. Public values, not secrets. */
export function reviewConfig(): { url: string; anonKey: string } | null {
  // Literal reads, or Expo does not inline them.
  const url = process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY;
  // Filled in with production's own address by mistake: then there is no test login at all.
  if (!url || !anonKey || hostOf(url) === hostOf(process.env.EXPO_PUBLIC_SUPABASE_URL)) return null;
  return { url, anonKey };
}

let on: boolean | null = null;

/** Whether this start of the app runs on the review database. Read once: a change restarts it. */
export function onReviewServer(): boolean {
  if (on === null) {
    on = false;
    if (Platform.OS !== 'web' && getAppEnv() === 'prod' && reviewConfig()) {
      try {
        on = SecureStore.getItem(KEY) === 'yes';
      } catch {
        // The keystore did not answer: production, where the test login is nobody.
      }
    }
  }
  return on;
}

/** For the next start of the app. */
export async function setReviewServer(next: boolean): Promise<void> {
  if (next) await SecureStore.setItemAsync(KEY, 'yes');
  else await SecureStore.deleteItemAsync(KEY);
}

/** Tests: read it again. */
export const forgetReviewServer = () => {
  on = null;
};
