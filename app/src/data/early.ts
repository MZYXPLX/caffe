// The next tab's data, read before the person gets there (owner's direction 2). It goes in as the
// next tab's copy, so the tab opens with something on it and still asks the server itself.
import { useContext, useEffect } from 'react';

import { isOnline } from '../lib/connection';
import { LEADERBOARD_SHOWN } from '../lib/firstVersion';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { KeptName } from './copies';
import type { DataSource } from './source';
import type { Loaded } from './useData';

type Tab = Extract<
  KeptName,
  'home' | 'explore' | 'communities' | 'mostVisited' | 'people' | 'challenges'
>;

const READS: Record<Tab, (source: DataSource) => Promise<unknown>> = {
  home: (source) => source.home(),
  explore: (source) => source.explore(),
  communities: (source) => source.communities.tab(),
  mostVisited: (source) => source.door.mostVisited(),
  people: (source) => source.season.people(),
  challenges: (source) => source.season.challenges(),
};

/**
 * What comes after each, from left to right. Only that way: Home and Explore ask where the phone is,
 * and a person who came in at Communities from an invite is not to be asked that there.
 */
const NEXT: Partial<Record<Tab, Tab[]>> = {
  home: ['explore'],
  // The Communities tab shows both.
  explore: ['communities', 'mostVisited'],
  communities: LEADERBOARD_SHOWN ? ['people'] : [],
  people: ['challenges'],
};

/** After the tab's own answer is on screen, so the first screen is never slower for it. */
export const SETTLED_MS = 800;
/** A copy this young is good enough: the tab reads again when it opens. */
export const YOUNG_MS = 5 * 60_000;

async function readEarly(tab: Tab): Promise<void> {
  const source = dataSource();
  const ticket = await source.saved?.ticket();
  if (!source.saved || !ticket) return;
  const kept = await source.saved.read(tab);
  if (kept && source.now().getTime() - kept.at < YOUNG_MS) return;
  const data = await READS[tab](source);
  if (data !== null) await source.saved.write(tab, data, ticket);
}

/** Once `loaded` is the server's own answer: reads what comes after `tab`, one after another. */
export function useNext<T>(tab: Tab, loaded: Loaded<T>): Loaded<T> {
  const screen = useContext(OnScreen);
  const current =
    loaded.status === 'ready' &&
    loaded.data !== null &&
    !loaded.updating &&
    loaded.asOf === undefined;
  useEffect(() => {
    if (!current) return;
    let on = true;
    const timer = setTimeout(async () => {
      for (const next of NEXT[tab] ?? []) {
        if (!on || !isOnline() || (screen && !screen.isFocused())) return;
        // It failed: the tab itself says so when it opens.
        await readEarly(next).catch(() => {});
      }
    }, SETTLED_MS);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [tab, current, screen]);
  return loaded;
}
