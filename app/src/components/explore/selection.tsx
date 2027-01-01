// What the Explore tab keeps across its screens: which café is picked for the sheet (canvas 4a to
// 4f) and the filters the map and the list share (Open now, My cards and Events). It lives in the
// Explore tab's layout, so back from the full café page still shows the café picked.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { useDepartures } from '../../lib/departures';
import { NO_FILTERS, type Filters } from '../../lib/map/cafes';

/**
 * The café whose sheet or full page is up over the map, once it is there: a finger or a tap takes it there by
 * itself (components/cafe/surface). `bring`: from outside the map: it goes to that café first (9.5).
 */
export type Selection = { id: string; show: 'sheet' | 'page'; bring?: boolean };

type ExploreState = {
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  /** One set of filters for the map and the ranked list: a chip on one is on in the other. */
  filters: Filters;
  setFilters: (filters: Filters) => void;
};

const ExploreContext = createContext<ExploreState | null>(null);

function useOwnState(): ExploreState {
  const [selection, select] = useState<Selection | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // The next person on this phone finds the map alone, and all of it.
  const departures = useDepartures();
  const [seen, setSeen] = useState(departures);
  if (seen !== departures) {
    setSeen(departures);
    select(null);
    setFilters(NO_FILTERS);
  }
  return useMemo(
    () => ({
      selection,
      select,
      filters,
      setFilters,
    }),
    [selection, filters],
  );
}

export function ExploreStateProvider({ children }: { children: ReactNode }) {
  const value = useOwnState();
  return <ExploreContext.Provider value={value}>{children}</ExploreContext.Provider>;
}

/** The Explore tab's state; a screen shown on its own (as in tests) keeps its own. */
export function useExploreState(): ExploreState {
  const shared = useContext(ExploreContext);
  const own = useOwnState();
  return shared ?? own;
}
