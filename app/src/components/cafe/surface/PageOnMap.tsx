// The full page of a café as the map opens it. The map knows the café already, so its name, its rating, the
// picture and the buttons are there at once, and the rest comes when it has been read. It is laid out before
// anybody asks for it: so little of it that the map does not wait, and nothing is read for it yet. What has been
// read is laid out once the surface rests, so it never takes a frame from a movement.
import {
  startTransition,
  useEffect,
  useImperativeHandle,
  useState,
  type ComponentProps,
  type Ref,
} from 'react';

import { useCafePage, type CafePage, type MapCafe, type Place } from '../../../data';
import { CafeWordsOutline } from '../../outlines/cafe';
import { ReadFailed } from '../../states';
import { CafePageLoaded } from '../CafePageLoaded';
import type { CafeSurface } from './useCafeSurface';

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

/** Back at the box, a page that is opened again after this is read again. */
const LET_GO = 1500;

export function PageOnMap({
  cafe,
  clock,
  position,
  near,
  reads,
  whenStill,
  up,
  ...page
}: {
  cafe: MapCafe;
  clock: number;
  position: Place | null;
  /** The sheet is up, or the page: what the map does not know is read. */
  near: boolean;
  /** Has it read before that: it is on its way. */
  reads: Ref<() => void>;
  whenStill: CafeSurface['whenStill'];
  /** It has come: what is further down the page comes too. */
  up: boolean;
} & Pick<ComponentProps<typeof CafePageLoaded>, 'at' | 'onBack' | 'onAsked' | 'scroller'>) {
  const [asks, setAsks] = useState(near);
  if (near && !asks) setAsks(true);
  useImperativeHandle(reads, () => () => setAsks(true), []);
  useEffect(() => {
    if (near) return;
    const later = setTimeout(() => whenStill(() => setAsks(false)), LET_GO);
    return () => clearTimeout(later);
  }, [near, whenStill]);
  const loaded = useCafePage(asks ? cafe.id : undefined);
  const has = asks && loaded.status === 'ready' ? loaded.data : null;
  const [read, setRead] = useState(has);
  useEffect(() => whenStill(() => startTransition(() => setRead(has))), [has, whenStill]);
  const [whole, setWhole] = useState(up);
  useEffect(() => {
    if (up) startTransition(() => setWhole(true));
  }, [up]);
  const failed = asks && !read && !has && loaded.status !== 'loading';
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
