// What the Explore tab keeps across its screens: which café is picked for the sheet (canvas 4a to
// 4f), the filters the map and the ranked list share (Open now and My cards, canvas 3a and 5a),
// and a café the map should bring to the front when the list goes back to it. It lives in the
// Explore tab's layout, so back from the full café page still shows the café picked.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { NO_FILTERS, type Filters } from '../../lib/map/cafes';

/** The sheet rises to peek, or (a swipe up on the card) straight on to the full page. */
export type Selection = { id: string; show: 'sheet'; rise?: 'peek' | 'full' };

type ExploreState = {
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  /** In this invented world, location stays off until the customer turns it on. */
  locationOn: boolean;
  setLocationOn: (on: boolean) => void;
  /** One set of filters for the map and the ranked list: a chip on one is on in the other. */
  filters: Filters;
  setFilters: (filters: Filters) => void;
  /** A café for the map to bring to the front when it shows again; null for none. */
  focusOn: string | null;
  setFocusOn: (id: string | null) => void;
};

const ExploreContext = createContext<ExploreState | null>(null);

function useOwnState(): ExploreState {
  const [selection, select] = useState<Selection | null>(null);
  const [locationOn, setLocationOn] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [focusOn, setFocusOn] = useState<string | null>(null);
  return useMemo(
    () => ({
      selection,
      select,
      locationOn,
      setLocationOn,
      filters,
      setFilters,
      focusOn,
      setFocusOn,
    }),
    [selection, locationOn, filters, focusOn],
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
