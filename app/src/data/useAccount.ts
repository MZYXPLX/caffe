// Profile, notifications and account reads for the screens (7.3 to 7.8 and 18.3).
import { useCallback, useState } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';
import type { AccountLosses, AccountSettings, AccountSource } from './types/account';
import type { SignInMethods } from '../lib/signInMethods';
import type { Notice } from './types/notifications';
import { useData, type Loaded } from './useData';

/** The writes: mark as read, the switches, the photo, deleting the account. */
export const accountData = (): AccountSource => dataSource().account;

/** A read that can be tried again after it failed. */
export type Retryable<T> = { loaded: Loaded<T>; retry: () => void };

function useRetryable<T>(read: () => Promise<T>, topics: readonly Topic[]): Retryable<T> {
  // A new function each time it is tried: useData then starts over.
  const [load, setLoad] = useState<() => Promise<T>>(() => () => read());
  const retry = useCallback(() => setLoad(() => () => read()), [read]);
  return { loaded: useData(load, topics), retry };
}

const readNotices = () => accountData().notices();
const readSettings = () => accountData().settings();
const noSettings = () => Promise.resolve(null);
const readLosses = () => accountData().losses();
const readSignIns = () => accountData().signIns();

/** The last 30 days, newest first; null where notifications are not connected yet. */
export const useNotices = (): Retryable<Notice[] | null> =>
  useRetryable(readNotices, ['account', 'inbox', 'notices', 'clock']);

/**
 * Photo, neighbourhood and notification switches; null where they are not connected yet, or while
 * `on` is false, which reads nothing.
 */
export const useAccountSettings = (on = true): Retryable<AccountSettings | null> =>
  useRetryable(on ? readSettings : noSettings, ['account', 'notices']);

/** The person's own Google and Apple sign-ins. */
export const useSignIns = (): Retryable<SignInMethods | null> =>
  useRetryable(readSignIns, ['account']);

/** One-time links that give a role. */
export const roleLinksData = () => dataSource().roleLinks;

/** What deleting the account takes; null where it cannot be deleted from the app yet. */
export const useAccountLosses = (): Retryable<AccountLosses | null> =>
  useRetryable(readLosses, ['account', 'cards', 'clock', 'events', 'reviews']);
