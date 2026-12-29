// What every page group of boards shares: the board's shape, how one opens, and the places and
// routes several groups use. Each group of boards lives in its own file beside this one.
import { resetWorld } from '../store';
import type { Location } from '../types';

/**
 * Where a board opens: a route, and whether it is a tab already open underneath. `alone` opens it
 * with nothing underneath, as counter mode does.
 */
export type BoardRoute = {
  pathname: string;
  params?: Record<string, string>;
  tab?: boolean;
  alone?: boolean;
};

/**
 * A board of the design sheet as a state of the world. Its label starts with its number on the
 * sheet (design/BOARDS.md), for example "5.1 Explore, the map"; several states can share a number.
 */
export type Board = { number: string; label: string; open: () => Promise<BoardRoute> };

/** A label's board number: "5.1 Explore, the map" is 5.1. */
export const numberOf = (label: string) => label.slice(0, label.indexOf(' '));

export type BoardSection = { title: string; note?: string; boards: Board[] };

export const GROVE = 'grove-coffee';
export const GROVE_BRAND = 'grove';
export const SPOT: Location = { kind: 'spot' };
export const AT_GROVE: Location = { kind: 'cafe', cafeId: GROVE };

/** `at` makes each open start the screen afresh, even when it is already showing. */
export const fresh = () => String(Date.now());

/** A board: reset, set up, then the route. */
export function board(
  label: string,
  setup: () => Promise<unknown>,
  route: () => BoardRoute,
): Board {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await setup();
      return route();
    },
  };
}

export const none = async () => {};
export const minutes = (hour: number, minute = 0) => hour * 60 + minute;

/** `cafe`: the one in focus, or the one whose sheet or page opens. */
export const explore = (preview = 'default', cafe?: string): BoardRoute => ({
  pathname: '/explore',
  params: { preview, at: fresh(), ...(cafe ? { focus: cafe } : null) },
  tab: true,
});
