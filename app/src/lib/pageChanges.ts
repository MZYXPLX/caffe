// Changes to your own page (7.23): each saves by itself. A change shows at once, and with no
// internet it waits here, in order, until the phone is back online. A photo that is being added,
// or could not be, is here too: Add a photo closes at once and Edit your page shows its tile.
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import type { MyPage, PeopleResult, PhotoPile, ReadyPhoto } from '../data/types/people';
import { peopleData } from '../data/usePeople';
import { isOnline, noInternet, onBackOnline } from './connection';
import { storedUserId } from './savedSession';

export type PageChange = {
  /** The page with the change. Doing it twice must give the same page. */
  apply: (page: MyPage) => MyPage;
  write: () => Promise<PeopleResult>;
};
type Kept = PageChange & {
  status: 'saving' | 'waiting' | 'saved';
  /** Whose page: a change never goes to the page of whoever signs in next. */
  who: Promise<string | null>;
};
export type PhotoUpload = {
  photo: ReadyPhoto;
  pile: PhotoPile;
  status: 'adding' | 'failed';
};
/** Undo for 5 seconds after a photo or a prompt is removed. */
export type PageUndo = { text: string; change: PageChange };
type State = {
  changes: readonly Kept[];
  upload: PhotoUpload | null;
  undo: PageUndo | null;
};

let state: State = { changes: [], upload: null, undo: null };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  [...listeners].forEach((call) => call());
}
const watch = (call: () => void) => {
  listeners.add(call);
  return () => {
    listeners.delete(call);
  };
};
const get = () => state;

const mark = (change: Kept, status: Kept['status']) =>
  set({ changes: state.changes.map((c) => (c === change ? Object.assign(c, { status }) : c)) });
const drop = (change: Kept) => set({ changes: state.changes.filter((c) => c !== change) });
const anyWaiting = () => state.changes.some((c) => c.status === 'waiting');

async function write(change: Kept): Promise<PeopleResult | 'waiting'> {
  try {
    const result = await change.write();
    if (result.ok) mark(change, 'saved');
    else drop(change);
    return result;
  } catch {
    if (noInternet()) {
      mark(change, 'waiting');
      return 'waiting';
    }
    drop(change);
    return { ok: false, reason: 'not_saved' };
  }
}

/** 'waiting': there is no internet, and it is sent once there is. */
export async function changePage(change: PageChange): Promise<PeopleResult | 'waiting'> {
  const waits = anyWaiting() || !isOnline();
  const kept: Kept = {
    ...change,
    status: waits ? 'waiting' : 'saving',
    who: storedUserId().catch(() => null),
  };
  set({ changes: [...state.changes, kept] });
  return waits ? 'waiting' : write(kept);
}

let sending = false;
async function sendWaiting() {
  if (sending) return;
  sending = true;
  try {
    for (let next; (next = state.changes.find((c) => c.status === 'waiting'));) {
      if ((await next.who) !== (await storedUserId())) drop(next);
      else if ((await write(next)) === 'waiting') return;
    }
  } finally {
    sending = false;
  }
}
onBackOnline(() => void sendWaiting());

export async function addPagePhoto(photo: ReadyPhoto, pile: PhotoPile): Promise<void> {
  const upload: PhotoUpload = { photo, pile, status: 'adding' };
  set({ upload });
  const result = await peopleData()
    .addPhoto(photo, pile)
    .catch(() => null);
  if (state.upload !== upload) return;
  set({ upload: result?.ok ? null : { photo, pile, status: 'failed' } });
}

export const offerUndo = (undo: PageUndo | null): void => set({ undo });

/** The page with the changes that are on their way, and whether any waits for the internet. */
export function usePageChanges(page: MyPage | null): {
  page: MyPage | null;
  waiting: boolean;
  upload: PhotoUpload | null;
  undo: PageUndo | null;
} {
  const { changes, upload, undo } = useSyncExternalStore(watch, get, get);
  // A new read has what was saved.
  useEffect(() => {
    const open = state.changes.filter((c) => c.status !== 'saved');
    if (open.length < state.changes.length) set({ changes: open });
  }, [page]);
  return {
    page: useMemo(
      () => page && changes.reduce((now, change) => change.apply(now), page),
      [page, changes],
    ),
    waiting: changes.some((c) => c.status === 'waiting'),
    upload,
    undo,
  };
}

/** Somebody else is signed in, or a test starts. */
export function forgetPageChanges(): void {
  sending = false;
  set({ changes: [], upload: null, undo: null });
}
