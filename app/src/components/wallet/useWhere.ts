// Where the person is, for the wallet: from the map's own read, the phone's position and their check-in. The
// order of the rewards and every walk are worked out here on the phone; the server is told nothing.
import { useMemo } from 'react';

import { useCheckIn, useExplore, type Explore } from '../../data';
import { NOWHERE, type Whereabouts } from '../../lib/wallet';

export function useWhere(): {
  where: Whereabouts;
  /** The map's cafés; null while they are not known. */
  explore: Explore | null;
  /** The phone has said what it knows: until then the first of several rewards could still change. */
  settled: boolean;
} {
  const map = useExplore();
  const { loaded } = useCheckIn();
  const explore = map.status === 'ready' ? map.data : null;
  const fresh = map.status === 'ready' && map.asOf === undefined && !map.updating;
  const mine = loaded.status === 'ready' ? loaded.data : null;
  const checkedInAt = mine?.on ? mine.cafe.id : null;
  const where = useMemo<Whereabouts>(
    () =>
      explore
        ? {
            position: explore.position,
            fresh,
            checkedInAt,
            cafes: explore.cafes,
            clock: explore.clock,
          }
        : { ...NOWHERE, checkedInAt },
    [explore, fresh, checkedInAt],
  );
  return { where, explore, settled: map.status !== 'loading' };
}
