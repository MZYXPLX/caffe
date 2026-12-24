// The first version real cafés use (D100, D101, D110): Home, Explore, Communities and Leaderboard, the
// wallet as the ticket in the top bar, Manage café and the organiser's tools for those who have the
// role, and nothing unfinished within reach. This file is the one switch and its settings. It is
// always on in a production build; dev and staging builds turn it on from the preview page, and it
// is remembered across restarts.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { getAppEnv } from './appEnv';
import { PHONE_CODES } from './phoneCodes';

/**
 * Home asks the phone for location once a launch. False: it is used only where already allowed, and
 * Explore asks, with our own screen before the phone's question (18.1).
 */
export const ASK_LOCATION_ON_HOME: boolean = false;

/**
 * Whether pushes reach a phone (D111). False, in every build: the push switches on Profile and the
 * alerts of a community are left out, with every sentence that promises a push, and the question about
 * notifications (18.3) never opens, so the phone is never asked. The list in the app (7.8) fills all
 * the same. True brings all of it back as it was built, gives the server this phone's token
 * (lib/push.ts) and lets a push open its screen. It becomes true once a real push has arrived on an
 * Android phone and an iPhone. Typed as a boolean, so both ways are checked.
 */
export const PUSHES_WORK: boolean = false;

/** Signing in with a number and a code, and what only leads there: out of reach while it is off. */
const PHONE_SCREENS = [
  'sign-in/phone',
  'sign-in/code',
  'sign-in/landing',
  'sign-in/welcome',
  'profile/delete/code',
];
export const switchedOff = (route: string): boolean =>
  !PHONE_CODES && PHONE_SCREENS.includes(route);

/**
 * The root screens the first version opens. Any other route goes to Home instead: hangouts, the
 * person page, community invites, reports of a community and Help. The owner's and the
 * organiser's screens refuse anyone without the role themselves.
 */
const ROOT_SCREENS = [
  '(tabs)',
  'check-in',
  // A printed one-time card: its link, and the app's own scanner for it.
  'c/[code]',
  'scan-card',
  'ask-location',
  'redeem',
  'profile',
  'profile/delete/index',
  'profile/delete/confirm',
  'profile/delete/done',
  'profile/sign-ins',
  'notifications',
  'verify',
  ...(PUSHES_WORK ? ['ask-notifications'] : []),
  'counter',
  'counter-setup',
  'sign-in/index',
  'sign-in/terms',
  'sign-in/name',
  'sign-in/email',
  ...(PHONE_CODES ? PHONE_SCREENS : []),
  // A community's invite link.
  'sign-in/invite',
  'i/[code]',
  // One-time links that give a role, and a field to type one.
  'l/index',
  'l/[code]',
  'communities/event/[id]',
  'communities/pay/[id]',
  'communities/[id]/settings',
  'communities/submit',
  'communities/submitted',
  'communities/request',
  'write-review/[id]',
  'report-review/[id]',
  'leaderboard/result/[id]',
  'owner/[cafeId]/index',
  'owner/[cafeId]/look',
  'owner/[cafeId]/counter',
  'owner/[cafeId]/request/[eventId]',
  'owner/[cafeId]/reviews/index',
  'owner/[cafeId]/reviews/[reviewId]/reply',
  'owner/[cafeId]/reviews/[reviewId]/report',
  // Every screen of the organiser's area, which has its own navigator.
  'organiser',
];
/** Dev and staging: the way to switch it off again. */
const PREVIEW_SCREENS = ['preview', 'gallery'];
/** The wallet is not a tab, but its pages live in the tab group. */
const TAB_GROUP_SCREENS = ['index', 'explore', 'communities', 'wallet', 'leaderboard'];

/** Whether the first version opens this screen of the root stack or the tab group. */
export function inFirstVersion(group: 'root' | 'tabs', route: string): boolean {
  if (group === 'tabs') return TAB_GROUP_SCREENS.includes(route);
  return (
    ROOT_SCREENS.includes(route) || (getAppEnv() !== 'prod' && PREVIEW_SCREENS.includes(route))
  );
}

const KEY = 'caffe.preview.firstVersion';

let cached: boolean | null = null;
const listeners = new Set<() => void>();

function readStored(): string | null {
  try {
    if (Platform.OS === 'web') {
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    }
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

export function firstVersionOn(): boolean {
  if (getAppEnv() === 'prod') return true;
  if (cached === null) cached = readStored() === 'on';
  return cached;
}

/** The preview page's choice. Every screen follows at once. */
export function setFirstVersion(on: boolean): void {
  const value = on ? 'on' : 'off';
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, value);
    } else {
      SecureStore.setItem(KEY, value);
    }
  } finally {
    cached = on;
    listeners.forEach((listener) => listener());
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useFirstVersion = (): boolean =>
  useSyncExternalStore(subscribe, firstVersionOn, firstVersionOn);

/** Tests: forget the kept answer, so the next read asks the store again. */
export function forgetFirstVersionForTests(): void {
  cached = null;
}
