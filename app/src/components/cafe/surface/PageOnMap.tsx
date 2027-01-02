// The full page of a café as the map opens it. The map knows the café already, so its name, its rating, the
// picture and the buttons are there at once. Once the café's box stands still, its words are read and laid out
// under the map, so they are ready when somebody asks: so little of the page that the map does not wait. What
// comes later than that is laid out once the surface rests, so it never takes a frame from a movement.
import {
  startTransition,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
} from 'react';
import { View } from 'react-native';

import { useCafePage, type CafePage, type MapCafe, type Place } from '../../../data';
import { ReadFailed } from '../../states';
import { tapTarget } from '../../../theme';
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

/** The place of the words while they are read. Empty to the eye: grey bars would stand under the words that come. */
const Room = () => (
  <View accessible accessibilityLabel="Loading the café" style={{ height: tapTarget.regular }} />
);

/** A page that is opened this long after it was read, in ms, is read again. */
const HOLDS = 10_000;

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
  /** The sheet is up, or the page. */
  near: boolean;
  /** It is on its way: what was read a while ago is read again. */
  reads: Ref<() => void>;
  whenStill: CafeSurface['whenStill'];
  /** It has come: what is further down the page comes too. */
  up: boolean;
} & Pick<ComponentProps<typeof CafePageLoaded>, 'at' | 'onBack' | 'onAsked' | 'scroller'>) {
  const [round, setRound] = useState(0);
  const readAt = useRef(0);
  const loaded = useCafePage(cafe.id, round);
  const has = loaded.status === 'ready' ? loaded.data : null;
  const again = useCallback(() => {
    if (Date.now() - readAt.current < HOLDS) return;
    readAt.current = Date.now();
    setRound((before) => before + 1);
  }, []);
  useImperativeHandle(reads, () => again, [again]);
  useEffect(() => {
    if (near) again();
  }, [near, again]);
  // What was read stays until there is something newer.
  const [read, setRead] = useState(has);
  useEffect(() => {
    if (has) return whenStill(() => startTransition(() => setRead(has)));
  }, [has, whenStill]);
  const [whole, setWhole] = useState(up);
  useEffect(() => {
    if (up) startTransition(() => setWhole(true));
  }, [up]);
  const failed = !read && !has && loaded.status !== 'loading';
  useEffect(() => {
    readAt.current = failed ? 0 : Date.now();
  }, [failed]);
  return (
    <CafePageLoaded
      {...page}
      page={read ?? known(cafe, clock, position)}
      loaded={loaded}
      waits={read ? null : failed ? <ReadFailed /> : <Room />}
      brief={!whole}
      away={!up}
    />
  );
}
