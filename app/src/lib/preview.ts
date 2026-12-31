// Dev and staging only: how the preview page (/preview) opens a screen in one of its own states,
// such as a filter on or a sheet raised. What the screen shows comes from the simulated world,
// which each board sets first (D63). A production build ignores these params.
import { getAppEnv } from './appEnv';
import type { LastVisit } from './staffCopy';

/** "You can ask for a new code in 0:42", as the canvas draws it. */
export const PREVIEW_WAIT_SECONDS = 42;

/** A test number from supabase/config.toml, so nothing sent from a preview reaches a person. */
export const PREVIEW_PHONE = '+923000000002';

/** Whether a route asks to open with the server's "not yet" already showing. */
export function previewTooSoon(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'tooSoon';
}

/** Whether "Make sure it is you" opens with a sign-in that did not work (7.33). */
export function previewFailed(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'failed';
}

/**
 * How Explore opens from the preview page: the map as it is (canvas 3a), with a café in focus
 * (3b), 360 wide (3f), a filter on (My cards, Events on in C1a to C1c, Open now in 3d), Grove's
 * sheet raised (4a to 4d and 4f), or Grove's full page opened over its sheet (4e). Two are what a tap on
 * the sheet leads to: `seen`, a moment after the yes (9.6), and `notIn`, without internet (9.11). `near` has
 * the list behind the line up (5.18), and `nearAll` the whole of it (5.20). `starting` has the start of a hangout
 * open on the sheet (21.27).
 */
export type ExplorePreview =
  | 'default'
  | 'focus'
  | 'narrow'
  | 'myCards'
  | 'events'
  | 'openNow'
  | 'selected'
  | 'page'
  | 'seen'
  | 'starting'
  | 'notIn'
  | 'near'
  | 'nearAll';

const EXPLORE_PREVIEWS: readonly ExplorePreview[] = [
  'focus',
  'narrow',
  'myCards',
  'events',
  'openNow',
  'selected',
  'page',
  'seen',
  'starting',
  'notIn',
  'near',
  'nearAll',
];

export function previewExplore(param: string | undefined): ExplorePreview {
  if (getAppEnv() === 'prod') return 'default';
  return EXPLORE_PREVIEWS.find((state) => state === param) ?? 'default';
}

/** Whether the check-in pass opens with its code already expired (canvas 7c). */
export function previewExpired(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'expired';
}

/**
 * How the counter opens from the preview page (canvas 19 and 20): on one person's PIN, with a PIN
 * tried as if it had been typed; with the line that says why the phone locked; or on "Turn off
 * counter mode". Who is blocked or has no PIN comes from the simulated world.
 */
export type CounterPreview = {
  staffId?: string;
  pin?: string;
  notice?: 'ended' | 'idle';
  turnOff?: boolean;
};

export function previewCounter(params: {
  staff?: string;
  pin?: string;
  preview?: string;
}): CounterPreview {
  if (getAppEnv() === 'prod') return {};
  const { staff, pin, preview } = params;
  return {
    staffId: staff,
    pin,
    notice: preview === 'ended' || preview === 'idle' ? preview : undefined,
    turnOff: preview === 'turnOff',
  };
}

/** A code on "Set up this phone" as if it had been typed and sent (15.12). */
export const previewSetUpCode = (param: string | undefined): string | undefined =>
  getAppEnv() === 'prod' ? undefined : param;

/**
 * How a shift opens from the preview page (canvas 12 to 15, 21 to 24), once its PIN is in. The
 * flow then makes the same calls a barista's taps would, so what it shows is the rules' answer.
 */
export type StaffPreview = {
  /** The text of a code to scan, with the drinks to start on. */
  scan?: string;
  drinks?: number;
  /** What to tap on the result. */
  then?: 'add' | 'redeem';
  /** Taps it a second time, with this many drinks, after a first try that got no answer. */
  again?: number;
  /** The screen for the digits of a reward, or these digits typed there. With `then`, Redeem after them. */
  typing?: boolean;
  digits?: string;
  /** Then leaves the result, or scans the same person's next code. */
  leave?: boolean;
  next?: string;
  /** As if the phone had refused the camera. */
  cameraOff?: boolean;
  /** The last visit this phone recorded, and what of it to show: nothing leaves the scanner. */
  last?: LastVisit;
  show?: 'last' | 'confirm' | 'undo';
  /** A number typed into Add a customer, and the request id to send it with. */
  add?: string;
  send?: string;
  /** An event request to open, for an owner on shift (17.1). */
  request?: string;
  /** Opens it at the reasons for declining. */
  declining?: boolean;
};

/** The whole of it travels as JSON in one param, which a production build ignores. */
export function previewStaff(param: string | undefined): StaffPreview {
  if (getAppEnv() === 'prod' || !param) return {};
  try {
    return JSON.parse(param) as StaffPreview;
  } catch {
    return {};
  }
}

/** Whether a route asks the ranked list to open with Open now on, as board 5a draws it. */
export function previewOpenNow(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === '1';
}
