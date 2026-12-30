// Who or what a notice is about (7.8), so that a row can show a café's building, a community's mark or a
// person. The server sends ids only: the cafés come from what the map read and the communities from their
// tab, from the phone's own copy where it has them. A notice about anything else keeps the icon of its kind.
import { useEffect, useState } from 'react';

import { dataSource } from './active';
import type { CommunityMark, CommunitiesTab } from './types/communities';
import type { Cafe, Explore } from './types/cafes';
import type { Notice } from './types/notifications';

export type NoticeSubject =
  | { kind: 'cafe'; cafe: Pick<Cafe, 'id' | 'name' | 'look'> }
  | { kind: 'community'; community: Pick<CommunityMark, 'id' | 'name'> }
  | { kind: 'person'; picture: string | null; initial: string };

/** Not a name: "Someone is walking in", "A friend started a hangout". */
const NOBODY = new Set(['a', 'an', 'someone', 'somebody', 'the', 'your', 'you']);

/** These say who it is in their first word, and only there. */
function personIn({ kind, target, title, picture = null }: Notice): NoticeSubject | null {
  const names =
    kind === 'walk_in' || kind === 'friend_hangout' || target?.screen === 'hangoutRequests';
  const first = title.trim().split(/\s+/)[0] ?? '';
  const initial = names && !NOBODY.has(first.toLowerCase()) ? first.slice(0, 1).toUpperCase() : '';
  return picture || initial ? { kind: 'person', picture, initial } : null;
}

const cafeIn = ({ target }: Notice) => (target && 'cafeId' in target ? target.cafeId : null);
const communityIn = ({ target }: Notice) =>
  target && 'communityId' in target ? target.communityId : null;
const eventIn = ({ target }: Notice) => (target && 'eventId' in target ? target.eventId : null);

type Known = {
  cafes: ReadonlyMap<string, Cafe>;
  communities: ReadonlyMap<string, CommunityMark>;
  /** By event. */
  hosts: ReadonlyMap<string, CommunityMark>;
};
const NOTHING: Known = { cafes: new Map(), communities: new Map(), hosts: new Map() };

const cafesOf = (explore: Explore | null) =>
  new Map((explore?.cafes ?? []).map((cafe) => [cafe.id, cafe]));

function communitiesOf(tab: CommunitiesTab | null) {
  const rows = tab ? [...tab.mine, ...(tab.managed ?? []), ...tab.discover] : [];
  const events = [...(tab?.week ?? []), ...rows.flatMap(({ next }) => (next ? [next] : []))];
  return {
    communities: new Map(
      [...rows, ...events].map(({ community }) => [community.id, community] as const),
    ),
    hosts: new Map(events.map(({ id, community }) => [id, community] as const)),
  };
}

/** The phone's own copy where it says enough, else the read. */
async function either<T>(
  key: 'explore' | 'communities',
  read: () => Promise<T | null>,
  enough: (data: T | null) => boolean,
): Promise<T | null> {
  const kept = await dataSource()
    .saved?.read(key)
    .catch(() => null);
  const copy = (kept?.data ?? null) as T | null;
  if (copy && enough(copy)) return copy;
  return read().catch(() => copy);
}

async function lookUp(cafes: string[], communities: string[], events: string[]): Promise<Known> {
  const source = dataSource();
  const [explore, tab] = await Promise.all([
    cafes.length
      ? either<Explore>(
          'explore',
          () => source.explore(),
          (data) => {
            const known = cafesOf(data);
            return cafes.every((id) => known.has(id));
          },
        )
      : null,
    communities.length || events.length
      ? either<CommunitiesTab>(
          'communities',
          () => source.communities.tab(),
          (data) => {
            const known = communitiesOf(data);
            return (
              communities.every((id) => known.communities.has(id)) &&
              events.every((id) => known.hosts.has(id))
            );
          },
        )
      : null,
  ]);
  return { cafes: cafesOf(explore), ...communitiesOf(tab) };
}

/** `undefined` while it is being looked up, `null` when the phone cannot tell. */
export function useNoticeSubjects(
  notices: readonly Notice[],
): (notice: Notice) => NoticeSubject | null | undefined {
  const [known, setKnown] = useState<Known | null>(null);
  const ids = (of: (notice: Notice) => string | null) =>
    [...new Set(notices.flatMap((notice) => of(notice) ?? []))].sort();
  const cafes = ids(cafeIn);
  const communities = ids(communityIn);
  const events = ids((notice) => (communityIn(notice) || cafeIn(notice) ? null : eventIn(notice)));
  const asked = JSON.stringify([cafes, communities, events]);

  useEffect(() => {
    let on = true;
    const [some, more, rest] = JSON.parse(asked) as [string[], string[], string[]];
    lookUp(some, more, rest)
      .catch(() => NOTHING)
      .then((found) => on && setKnown(found));
    return () => {
      on = false;
    };
  }, [asked]);

  return (notice) => {
    const person = personIn(notice);
    if (person) return person;
    const cafeId = cafeIn(notice);
    const communityId = communityIn(notice);
    const eventId = eventIn(notice);
    if (!cafeId && !communityId && !eventId) return null;
    if (!known) return undefined;
    if (cafeId) {
      const cafe = known.cafes.get(cafeId);
      return cafe ? { kind: 'cafe', cafe } : null;
    }
    const community = communityId
      ? known.communities.get(communityId)
      : known.hosts.get(eventId ?? '');
    return community ? { kind: 'community', community } : null;
  };
}
