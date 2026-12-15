// Dev and staging only: the preview page (/preview) opens screens in states that otherwise need
// the server. A production build ignores these params.
import {
  CHECK_IN_SCENARIOS,
  EXPLORE_SCENARIOS,
  WALLET_SCENARIOS,
  type CheckInScenario,
  type ExploreScenario,
  type HomeScenario,
  type WalletScenario,
} from '../data/types';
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

/**
 * Which state of Explore a route asks for: the map (canvas 3a, 3b, 3d to 3f, a filter on, and
 * Events on in C1a to C1c), Grove's sheet in each of its states (4a to 4d and 4f), and Grove's
 * full page opened over its sheet (4e). Route opens Google Maps (D57).
 */
export type ExplorePreview =
  | 'default'
  | 'focus'
  | 'narrow'
  | 'myCards'
  | 'events'
  | 'eventsTwo'
  | 'eventsNone'
  | 'nothingOpen'
  | 'locationOff'
  | 'selected'
  | 'page'
  | 'closingSoon'
  | 'closed'
  | 'newCafe'
  | 'here'
  | 'hereClosed';

const EXPLORE_PREVIEWS: readonly ExplorePreview[] = [
  'focus',
  'narrow',
  'myCards',
  'events',
  'eventsTwo',
  'eventsNone',
  'nothingOpen',
  'locationOff',
  'selected',
  'page',
  'closingSoon',
  'closed',
  'newCafe',
  'here',
  'hereClosed',
];

export function previewExplore(param: string | undefined): ExplorePreview {
  if (getAppEnv() === 'prod') return 'default';
  return EXPLORE_PREVIEWS.find((state) => state === param) ?? 'default';
}

/** Which invented moment a café page shows: the one the map was showing when it opened it. */
export function previewScenario(param: string | undefined): ExploreScenario {
  if (getAppEnv() === 'prod') return 'default';
  return EXPLORE_SCENARIOS.find((scenario) => scenario === param) ?? 'default';
}

/**
 * How the check-in pass opens from a route: what the invented barista does (canvas 7a, 7b), or
 * with the code already expired (7c). A production build opens the plain pass.
 */
export function previewCheckIn(param: string | undefined): {
  scenario: CheckInScenario;
  expired: boolean;
} {
  if (getAppEnv() === 'prod') return { scenario: 'none', expired: false };
  if (param === 'expired') return { scenario: 'none', expired: true };
  return {
    scenario: CHECK_IN_SCENARIOS.find((scenario) => scenario === param) ?? 'none',
    expired: false,
  };
}

/** Which invented wallet a route asks for (canvas 8a to 8d). A production build reads its own. */
export function previewWallet(param: string | undefined): WalletScenario {
  if (getAppEnv() === 'prod') return 'returning';
  return WALLET_SCENARIOS.find((scenario) => scenario === param) ?? 'returning';
}

/** The wallet that follows an invented check-in: the boards' scan fills Grove's card (7b). */
export function walletAfterCheckIn(scenario: CheckInScenario): WalletScenario {
  if (scenario === 'full') return 'filled';
  if (scenario === 'newCard') return 'filledAndNew';
  return 'returning';
}

/** Whether a route asks the ranked list to open with Open now on, as board 5a draws it. */
export function previewOpenNow(param: string | undefined): boolean {
  return getAppEnv() !== 'prod' && param === '1';
}
