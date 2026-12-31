// The full page of a café as the map opens it. The map knows the café already, so its name, its rating, the
// picture and the buttons are there at once, and the rest comes when it has been read. It is laid out before
// anybody asks for it: so little of it that the map does not wait, and nothing is read for it yet.
import { startTransition, useEffect, useState, type ComponentProps } from 'react';

import { useCafePage, type CafePage, type MapCafe, type Place } from '../../../data';
import { CafeWordsOutline } from '../../outlines/cafe';
import { ReadFailed } from '../../states';
import { CafePageLoaded } from '../CafePageLoaded';

const known = (cafe: MapCafe, clock: number, position: Place | null): CafePage => ({
  cafe,
  clock,
  position,
  details: {
    description: null,
    address: '',
    photos: [],
    week: [],
    rewardText: null,
    scores: null,
    tags: [],
    reviews: [],
  },
});

export function PageOnMap({
  cafe,
  clock,
  position,
  asks,
  up,
  ...page
}: {
  cafe: MapCafe;
  clock: number;
  position: Place | null;
  /** It is on its way, or may be soon: what the map does not know is read. */
  asks: boolean;
  /** It has come: what is further down the page comes too. */
  up: boolean;
} & Pick<ComponentProps<typeof CafePageLoaded>, 'at' | 'onBack' | 'onAsked' | 'scroller'>) {
  const loaded = useCafePage(asks ? cafe.id : undefined);
  const read = asks && loaded.status === 'ready' ? loaded.data : null;
  const [whole, setWhole] = useState(up);
  useEffect(() => {
    if (up) startTransition(() => setWhole(true));
  }, [up]);
  const failed = asks && !read && loaded.status !== 'loading';
  return (
    <CafePageLoaded
      {...page}
      page={read ?? known(cafe, clock, position)}
      loaded={loaded}
      waits={read ? null : failed ? <ReadFailed /> : <CafeWordsOutline />}
      brief={!whole}
    />
  );
}
