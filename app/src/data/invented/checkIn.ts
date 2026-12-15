// The check-in pass and the barista's scan, invented (canvas 7a and 7b). Ayesha holds Grove's card
// at 4 of 6, as on the boards. The code is invented too: the same shape as the real pass, with a
// device id that belongs to no phone, so a counter phone that scans it refuses it.
import type { CheckInPass, CheckInScenario, CheckInVisit } from '../types';
import { inventedExplore } from './explore';

/** How long the invented barista takes to scan, so the pass shows first. */
export const INVENTED_SCAN_DELAY_MS = 2500;

const NO_PHONE = '00000000-0000-4000-8000-000000000000';
const XP_PER_DRINK = 10;

/** Six digits that change with each window, keeping leading zeros like a real code. */
export function inventedCode(window: number): string {
  const digits = Math.abs((window * 7919 + 104729) % 1_000_000);
  return `caffe1:${NO_PHONE}:${String(digits).padStart(6, '0')}`;
}

export function inventedCheckInPass(cafeId: string): CheckInPass | null {
  const found = inventedExplore('default').cafes.find((c) => c.id === cafeId);
  if (!found) return null;
  const { id, name, shortName, area, city, slots, punches } = found;
  const cafe = { id, name, shortName, area, city };
  return {
    cafe,
    customerName: 'Ayesha Rana',
    card:
      punches === null
        ? null
        : { cafe, slots, punches, rewardText: `${slots} punches = 1 standard drink` },
    xpPerDrink: XP_PER_DRINK,
    codeFor: inventedCode,
  };
}

/** Ayesha's season before the scan, as on Home: 890 XP, #47, 30 behind #46. */
const SEASON_BEFORE = 890;

const SCANS: Record<
  Exclude<CheckInScenario, 'none'>,
  { drinks: number; ahead: CheckInVisit['xp']['ahead'] }
> = {
  punch: { drinks: 1, ahead: { rank: 46, xp: 20 } },
  full: { drinks: 2, ahead: { rank: 46, xp: 10 } },
  // 920 passes #46, who had 920 only if they reached it later: invented, so it moves up.
  newCard: { drinks: 3, ahead: { rank: 45, xp: 15 } },
};

/** The visit the invented barista records, or null when the scenario has no scan. */
export function inventedVisit(
  pass: CheckInPass,
  scenario: CheckInScenario,
  now: Date,
): CheckInVisit | null {
  if (scenario === 'none') return null;
  const scan = SCANS[scenario];
  const card = pass.card ?? { slots: 6, punches: 0 };
  const xp = Math.min(scan.drinks, 3) * pass.xpPerDrink;
  return {
    cafe: pass.cafe,
    confirmedBy: 'Bilal',
    at: now.toISOString(),
    punches: scan.drinks,
    card: { slots: card.slots, punchesBefore: card.punches },
    rewardItem: '1 standard drink',
    xp: { added: xp, seasonTotal: SEASON_BEFORE + xp, ahead: scan.ahead },
  };
}

/** Scans the pass once, a moment after it shows, unless the scenario has no scan. */
export function inventedWatchCheckIns(
  cafeId: string,
  scenario: CheckInScenario,
  onScan: (visit: CheckInVisit) => void,
): () => void {
  const pass = inventedCheckInPass(cafeId);
  if (!pass || scenario === 'none') return () => {};
  const timer = setTimeout(() => {
    const visit = inventedVisit(pass, scenario, new Date());
    if (visit) onScan(visit);
  }, INVENTED_SCAN_DELAY_MS);
  return () => clearTimeout(timer);
}
