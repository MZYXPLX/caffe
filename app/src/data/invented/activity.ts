// How busy each invented café is, and how long it has been a partner, for the additions on the
// map (boards 4.3 to 4.5): busy is 10 or more check-ins in the last hour, popular the top 3 of the
// neighbourhood by visits in the last 30 days, new the first 30 days. All invented.
import { hasCard } from '../../lib/cafe';
import type { CafeActivity, MapCafe } from '../types';

/** Check-ins in the last hour while open, and in the last 30 days: Grove has a queue at 5 pm (4.4). */
const CHECK_INS: Record<string, readonly [lastHour: number, days30: number]> = {
  'grove-coffee': [12, 340],
  juniper: [4, 260],
  lantern: [6, 310],
  saltbox: [0, 120],
  nightjar: [3, 410],
  oakline: [5, 380],
  fernhouse: [2, 150],
  tiller: [1, 90],
  sable: [2, 110],
  marigold: [1, 70],
};

/** Every café with a card here got it long ago, unless a board shows it new (4d). */
const LONG_AGO = 400;
const JUST_JOINED = 3;

export function activityOf(
  cafe: Pick<MapCafe, 'id' | 'area' | 'opens' | 'closes' | 'slots'>,
  city: readonly Pick<MapCafe, 'area'>[],
  moment: { newCafes: readonly string[]; only?: unknown },
): CafeActivity {
  // On launch day nobody has queued anywhere yet.
  const [lastHour, days30] = (moment.only ? null : CHECK_INS[cafe.id]) ?? [0, 0];
  return {
    checkInsLastHour: lastHour,
    checkIns30Days: days30,
    daysSinceJoined: !hasCard(cafe)
      ? null
      : moment.newCafes.includes(cafe.id)
        ? JUST_JOINED
        : LONG_AGO,
    cafesInArea: city.filter((other) => other.area === cafe.area).length,
  };
}
