// What the store version leaves out (D110; opened for the launch by D119 and D130). Everything that
// works from end to end is in it. Only what has no working end yet stays hidden, each with its reason
// in HIDDEN_SCREENS or beside its setting. This file is the one switch: it is always on in a
// production build; dev and staging builds turn it on from the preview page, and it is remembered
// across restarts.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { getAppEnv } from './appEnv';
import { LEADERBOARD_SHOWN } from './leaderboardShown';
import { PHONE_CODES } from './phoneCodes';

/**
 * Home asks the phone for location once a launch. False: it is used only where already allowed, and
 * Explore asks, with our own screen before the phone's question (18.1).
 */
export const ASK_LOCATION_ON_HOME: boolean = false;

/**
 * Whether pushes reach a phone (D111). True only in the Android test app, to try the first real ones
 * (the owner, 25 Dec 2026). False in every other build: the push switches on Profile and the
 * alerts of a community are left out, with every sentence that promises a push, and the question about
 * notifications (18.3) never opens, so the phone is never asked. The list in the app (7.8) fills all
 * the same. True brings all of it back as it was built, gives the server this phone's token
 * (lib/push.ts) and lets a push open its screen. It becomes true everywhere once a real push has
 * arrived on an Android phone and an iPhone.
 */
export const PUSHES_WORK: boolean = getAppEnv() === 'staging' && Platform.OS === 'android';

/** The Leaderboard, challenges, season results and XP: hidden in every build (leaderboardShown.ts). */
export { LEADERBOARD_SHOWN };
/** The tab, with every page in it, and the result of a season. */
const LEADERBOARD_SCREENS = ['leaderboard', 'leaderboard/result/[id]'];

/** Signing in with a number and a code, and what only leads there: out of reach while it is off. */
const PHONE_SCREENS = [
  'sign-in/phone',
  'sign-in/code',
  'sign-in/landing',
  'sign-in/welcome',
  'profile/delete/code',
];
/** Out of reach in every build, whatever the preview page says. */
export const switchedOff = (route: string): boolean =>
  (!PHONE_CODES && PHONE_SCREENS.includes(route)) ||
  (!LEADERBOARD_SHOWN && LEADERBOARD_SCREENS.includes(route));

/**
 * What no link, typed route or tap opens in the first version, and why. Everything else is open. Parts
 * of a screen that wait for the same thing are left out with it.
 */
export const HIDDEN_SCREENS: Record<string, string> = {
  'profile/help': 'Help is answered on WhatsApp (D132), and there is no number yet.',
  ...(PUSHES_WORK ? {} : { 'ask-notifications': 'Pushes do not reach a phone yet (PUSHES_WORK).' }),
  ...(PHONE_CODES
    ? {}
    : Object.fromEntries(
        PHONE_SCREENS.map((route) => [
          route,
          'Signing in with a phone number is switched off (D120).',
        ]),
      )),
  ...(LEADERBOARD_SHOWN
    ? {}
    : Object.fromEntries(
        LEADERBOARD_SCREENS.map((route) => [
          route,
          'The leaderboard waits until after the launch (LEADERBOARD_SHOWN).',
        ]),
      )),
  'not-built': 'It stands for a screen that is not there yet.',
  gallery: 'For the people who build the app: hidden in production alone.',
  preview: 'For the people who build the app: hidden in production alone.',
};

/**
 * The root screens the first version opens. Any other route goes to Explore instead, so that a new screen
 * is hidden until it is put here. The owner's and the organiser's screens refuse anyone without the
 * role themselves.
 */
const ROOT_SCREENS = [
  '(tabs)',
  'check-in',
  'ask-location',
  'redeem',
  'profile',
  'profile/delete/index',
  'profile/delete/confirm',
  'profile/delete/done',
  'profile/sign-ins',
  'notifications',
  'verify',
  // Hangouts, and the people in them.
  'hangouts/start',
  'hangouts/now',
  'hangouts/[id]/index',
  'hangouts/[id]/requests',
  'hangouts/[id]/change',
  'hangouts/[id]/report',
  'person/[id]/index',
  'person/[id]/report',
  'profile/page/index',
  'profile/page/edit',
  'profile/page/prompt',
  'profile/page/answer',
  'profile/page/photo',
  'profile/blocked',
  // Friends, their codes, shared punches and chat.
  'friends/index',
  'friends/code',
  'friends/scan',
  'f/[code]',
  'share-punches/[visit]',
  'chats/index',
  'chats/[id]',
  'chats/report/[message]',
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
  'communities/report',
  'communities/[id]/settings',
  'communities/submit',
  'communities/submitted',
  'communities/request',
  'write-review/[id]',
  'report-review/[id]',
  ...(LEADERBOARD_SHOWN ? ['leaderboard/result/[id]'] : []),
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
const TAB_GROUP_SCREENS = [
  'index',
  'home',
  'explore',
  'communities',
  'hangouts',
  ...(LEADERBOARD_SHOWN ? ['leaderboard'] : []),
  'wallet',
];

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
