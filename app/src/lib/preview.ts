// Dev and staging only: how the preview page (/preview) opens a screen in one of its own states,
// such as a filter on or a sheet raised. What the screen shows comes from the simulated world,
// which each board sets first (D63). A production build ignores these params.
import { getAppEnv } from './appEnv';

/** "You can ask for a new code in 0:42", as the canvas draws it. */
export const PREVIEW_WAIT_SECONDS = 42;

/** A test number from supabase/config.toml, so nothing sent from a preview reaches a person. */
export const PREVIEW_PHONE = '+923000000002';

/** Whether a route asks to open with the server's "not yet" already showing. */
export function previewTooSoon(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'tooSoon';
}

/**
 * How Explore opens from the preview page: the map as it is (canvas 3a), with a café in focus
 * (3b), 360 wide (3f), a filter on (My cards, Events on in C1a to C1c, Open now in 3d), Grove's
 * sheet raised (4a to 4d and 4f), or Grove's full page opened over its sheet (4e).
 */
export type ExplorePreview =
  'default' | 'focus' | 'narrow' | 'myCards' | 'events' | 'openNow' | 'selected' | 'page';

const EXPLORE_PREVIEWS: readonly ExplorePreview[] = [
  'focus',
  'narrow',
  'myCards',
  'events',
  'openNow',
  'selected',
  'page',
];

export function previewExplore(param: string | undefined): ExplorePreview {
  if (getAppEnv() === 'prod') return 'default';
  return EXPLORE_PREVIEWS.find((state) => state === param) ?? 'default';
}

/** Whether the check-in pass opens with its code already expired (canvas 7c). */
export function previewExpired(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'expired';
}

/** Whether a route asks the ranked list to open with Open now on, as board 5a draws it. */
export function previewOpenNow(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === '1';
}
