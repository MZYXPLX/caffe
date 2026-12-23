// How busy each invented café is, and how long it has been a partner, for the additions on the
// map (boards 4.3 to 4.5): busy is 10 or more check-ins in the last hour, popular the top 3 of the
// neighbourhood by check-ins this month, new the first 30 days. All invented.
import type { CafeActivity, MapCafe } from '../types';

/** Check-ins in the last hour while open, and this month: Grove has a queue at 5 pm (4.4). */
const CHECK_INS: Record<string, readonly [lastHour: number, thisMonth: number]> = {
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

/** Every café here joined long ago, unless a board shows it new (4d). */
const LONG_AGO = 400;
const JUST_JOINED = 3;

export function activityOf(
  cafe: Pick<MapCafe, 'id' | 'area' | 'opens' | 'closes'>,
  city: readonly Pick<MapCafe, 'area'>[],
  moment: { newCafes: readonly string[]; only?: unknown },
): CafeActivity {
  // On launch day nobody has queued anywhere yet.
  const [lastHour, thisMonth] = (moment.only ? null : CHECK_INS[cafe.id]) ?? [0, 0];
  return {
    checkInsLastHour: lastHour,
    checkInsThisMonth: thisMonth,
    daysSinceJoined: moment.newCafes.includes(cafe.id) ? JUST_JOINED : LONG_AGO,
    cafesInArea: city.filter((other) => other.area === cafe.area).length,
  };
}
