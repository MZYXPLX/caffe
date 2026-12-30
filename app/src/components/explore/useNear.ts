// What is on around the person, for the line above the map and the list behind it (docs/LAUNCH-FLOWS.md, flow
// 3). The server answers for the whole city and the phone picks its own part: where it is goes nowhere.
import { useCallback, useMemo } from 'react';

import {
  accountData,
  nearLine,
  useNearHangouts,
  type Explore,
  type NearHangouts,
  type NearLine,
} from '../../data';
import { useData } from '../../data/useData';

/** With location off, the home area of Settings; null when none is chosen, and undefined until that is known. */
function useHomeArea(isAsked: boolean): string | null | undefined {
  const load = useCallback(
    () => (isAsked ? accountData().settings() : Promise.resolve(null)),
    [isAsked],
  );
  const loaded = useData(load, ['account']);
  if (loaded.status === 'loading') return undefined;
  if (loaded.status === 'error' || !loaded.data) return null;
  const { area, areas } = loaded.data;
  return areas.includes(area) ? area : null;
}

/**
 * Null while it is not known: signed out, without internet, before the map is there. Asked for again every
 * minute, with the list open too, so the two never differ.
 */
export function useNear(
  explore: Explore | null,
): { line: NearLine; access: NearHangouts['access'] } | null {
  const near = useNearHangouts();
  const isOff = explore !== null && explore.position === null;
  const home = useHomeArea(isOff);
  const area = explore === null ? undefined : isOff ? home : explore.area;
  return useMemo(
    () => (near && area !== undefined ? { line: nearLine(near, area), access: near.access } : null),
    [near, area],
  );
}
