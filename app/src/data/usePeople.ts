// The person page's reads for the screens (7.12 to 7.32).
import { useCallback } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';
import type {
  BlockedPerson,
  JoinAsk,
  MyPage,
  PeopleSource,
  PersonPage,
} from './types/people';
import { useData, type Loaded } from './useData';

/** The writes: the page, blocking, hiding, reporting. */
export const peopleData = (): PeopleSource => dataSource().people;

const PAGE: Topic[] = ['account', 'people'];
/** A person's own page also follows their visits, XP and communities. */
const OWN: Topic[] = [...PAGE, 'cards', 'season', 'events'];

/** Somebody's page. Never kept on the phone (7.30). */
export function usePersonPage(id: string): Loaded<PersonPage | null> {
  const load = useCallback(() => peopleData().person(id), [id]);
  return useData(load, PAGE);
}

/** The person's own page as others see it; the last one shows without internet. */
export function useOwnPage(): Loaded<PersonPage | null> {
  const load = useCallback(() => peopleData().own(), []);
  return useData(load, OWN, 'ownPage');
}

/** What Edit your page changes; the last one shows without internet. */
export function useMyPage(): Loaded<MyPage | null> {
  const load = useCallback(() => peopleData().myPage(), []);
  return useData(load, OWN, 'myPage');
}

export function useBlockedPeople(): Loaded<BlockedPerson[] | null> {
  const load = useCallback(() => peopleData().blocked(), []);
  return useData(load, PAGE);
}

/** The request the page was opened from; null for none. */
export function useJoinAsk(id: string | undefined): Loaded<JoinAsk | null> {
  const load = useCallback(() => (id ? peopleData().joinAsk(id) : Promise.resolve(null)), [id]);
  return useData(load, PAGE);
}
