// The communities' own marks, for every place that draws one: lists, headers, the map. All of them are
// read at once, and again only when their links are about to run out, so a mark on a screen is never a
// request of its own. Until they are here, and for a community without one, the initials show.
import { useEffect, useState, useSyncExternalStore } from 'react';

import { dataSource } from './active';
import type { CommunityPhoto } from './types';

/** The links last ten minutes (./live/communityPictures.ts). */
const GOOD_FOR_MS = 9 * 60_000;
/** After a read that failed. */
const TRY_AGAIN_MS = 30_000;

let marks: Record<string, CommunityPhoto> = {};
let readAfter = 0;
let reading: Promise<void> | null = null;
const listeners = new Set<() => void>();

async function read(): Promise<void> {
  try {
    const found = await dataSource().communities.marks();
    // Signed out: asked again by the next screen with a mark on it.
    if (!found) return;
    marks = found;
    readAfter = Date.now() + GOOD_FOR_MS;
    listeners.forEach((tell) => tell());
  } catch {
    readAfter = Date.now() + TRY_AGAIN_MS;
  }
}

function readIfOld(): void {
  if (Date.now() < readAfter) return;
  reading ??= read().finally(() => (reading = null));
}

/** An organiser changed theirs: the new one shows at once. */
export function readMarksAgain(): void {
  readAfter = 0;
  if (listeners.size > 0) readIfOld();
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** The address of a community's own mark, or null: then its initials show. */
export function useCommunityMark(id: string | undefined): string | null {
  useEffect(() => {
    if (id) readIfOld();
  }, [id]);
  const mark = useSyncExternalStore(subscribe, () => (id ? marks[id] : undefined));
  // The same picture under a new link is not loaded again while it is on screen.
  const [shown, setShown] = useState(mark);
  if (shown?.path !== mark?.path || (!shown?.uri && mark?.uri)) setShown(mark);
  return shown?.uri ?? null;
}
