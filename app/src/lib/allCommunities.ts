// Someone who organises one community lands on its page when they open the Communities tab (13.1).
// "View all communities" shows the tab itself (12.15) until they next open the tab. The tab bar says
// which tab shows; the wallet is the ticket in the bar and not a tab, so coming back from it does not
// count as opening.
import { useSyncExternalStore } from 'react';

const TAB = 'communities';
let current: string | null = null;
let all = false;
const watchers = new Set<() => void>();

function set(next: boolean) {
  if (all === next) return;
  all = next;
  watchers.forEach((call) => call());
}

/** Called by the tab bar with the route it shows. */
export function tabShown(name: string): void {
  if (name === 'wallet') return;
  if (name !== current && name !== TAB) set(false);
  current = name;
}

export const showAllCommunities = (): void => set(true);
/** Boards start with the page (dev and staging). */
export const forgetAllCommunities = (): void => set(false);

const watch = (call: () => void) => {
  watchers.add(call);
  return () => void watchers.delete(call);
};
export const useAllCommunities = (): boolean =>
  useSyncExternalStore(
    watch,
    () => all,
    () => all,
  );
