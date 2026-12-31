import { Fragment, type ReactNode } from 'react';

import { useDepartures } from '../lib/departures';

/**
 * A screen of the tabs: open sheets, a search and whatever else it keeps go with the person who leaves the phone.
 * Around a screen only, never around a navigator: that one has to stay for the router.
 */
export function Afresh({ children }: { children: ReactNode }) {
  return <Fragment key={useDepartures()}>{children}</Fragment>;
}
