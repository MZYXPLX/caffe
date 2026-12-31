// The full page of a café as the map opens it. The map knows the café already, so its name, its rating, the
// picture and the buttons are there at once, and the rest comes when it has been read.
import type { ComponentProps } from 'react';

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
  ...page
}: {
  cafe: MapCafe;
  clock: number;
  position: Place | null;
} & Pick<ComponentProps<typeof CafePageLoaded>, 'at' | 'onBack' | 'onAsked' | 'scroller'>) {
  const loaded = useCafePage(cafe.id);
  const read = loaded.status === 'ready' ? loaded.data : null;
  const waits = read ? null : loaded.status === 'loading' ? <CafeWordsOutline /> : <ReadFailed />;
  return (
    <CafePageLoaded
      {...page}
      page={read ?? known(cafe, clock, position)}
      loaded={loaded}
      waits={waits}
    />
  );
}
