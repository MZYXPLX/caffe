// Dev and staging only: the preview page (/preview) opens screens in states that otherwise need
// the server. A production build ignores these params.
import type { HomeScenario } from '../data/types';
import { getAppEnv } from './appEnv';

/** "You can ask for a new code in 0:42", as the canvas draws it. */
export const PREVIEW_WAIT_SECONDS = 42;

/** A test number from supabase/config.toml, so nothing sent from a preview reaches a person. */
export const PREVIEW_PHONE = '+923000000002';

/** Whether a route asks to open with the server's "not yet" already showing. */
export function previewTooSoon(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === 'tooSoon';
}

/** Which invented Home a route asks for. */
export function previewHome(param: string | undefined): HomeScenario {
  if (getAppEnv() === 'prod') return 'returning';
  return param === 'firstDay' || param === 'away' ? param : 'returning';
}

/** Which state of Explore a route asks for (canvas 3a to 3e). */
export type ExplorePreview = 'default' | 'selected' | 'clusters' | 'nothingOpen' | 'locationOff';

export function previewExplore(param: string | undefined): ExplorePreview {
  if (getAppEnv() === 'prod') return 'default';
  const states: ExplorePreview[] = ['selected', 'clusters', 'nothingOpen', 'locationOff'];
  return states.find((state) => state === param) ?? 'default';
}
