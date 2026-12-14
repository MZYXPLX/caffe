// Which café Explore has picked for its sheet (canvas 4a to 4f). It lives in the Explore tab's
// layout, so back from the full café page still shows the café picked.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

/** The sheet rises to peek, or (a swipe up on the card) straight on to the full page. */
export type Selection = { id: string; show: 'sheet'; rise?: 'peek' | 'full' };

type ExploreState = {
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  /** In this invented world, location stays off until the customer turns it on. */
  locationOn: boolean;
  setLocationOn: (on: boolean) => void;
};

const ExploreContext = createContext<ExploreState | null>(null);

export function ExploreStateProvider({ children }: { children: ReactNode }) {
  const [selection, select] = useState<Selection | null>(null);
  const [locationOn, setLocationOn] = useState(false);
  const value = useMemo(
    () => ({ selection, select, locationOn, setLocationOn }),
    [selection, locationOn],
  );
  return <ExploreContext.Provider value={value}>{children}</ExploreContext.Provider>;
}

/** The Explore tab's state; a screen shown on its own (as in tests) keeps its own. */
export function useExploreState(): ExploreState {
  const shared = useContext(ExploreContext);
  const [selection, select] = useState<Selection | null>(null);
  const [locationOn, setLocationOn] = useState(false);
  return shared ?? { selection, select, locationOn, setLocationOn };
}
