// The simulated world for tests (D63). The boards' states, as the pure reads give them from the
// seed, for tests of drawing and rules; and the live world a screen reads, set before rendering.
import { POSITION, spotAt } from '../src/data/invented';
import { BOARD_SECTIONS, type BoardRoute } from '../src/data/sim/boards';
import {
  cafePageOf,
  cityOf,
  exploreOf,
  homeOf,
  rankedOf,
  searchOf,
  walletCardAt,
  walletOf,
  type View,
} from '../src/data/sim/read';
import { cardOf, passPayload, staffRecordVisit } from '../src/data/sim/rules/loyalty';
import { eventsFrom, seedWorld } from '../src/data/sim/seed';
import { windowOf } from '../src/data/sim/time';
import type { World } from '../src/data/sim/types';
import type { ListScope } from '../src/data/types';
import { lahoreMoment } from '../src/lib/lahore';

/** A state of the Explore boards (canvas 3a to 4f, C1a to C1c). */
export type ExploreState =
  | 'default'
  | 'nothingOpen'
  | 'locationOff'
  | 'closingSoon'
  | 'closed'
  | 'newCafe'
  | 'here'
  | 'hereClosed'
  | 'eventsTwo'
  | 'eventsNone';

/** 5 pm on 15 Dec 2026, as the boards draw it. */
export const BOARD_START = lahoreMoment(2026, 11, 15, 17, 0);

const atTime = (hour: number, minute = 0) => lahoreMoment(2026, 11, 15, hour, minute);

/** The world at 5 pm with Ayesha in Gulberg III, moved to a board's state. */
export function boardView(state: ExploreState = 'default'): View {
  const world = seedWorld(BOARD_START, 0);
  const view: View = { world, now: BOARD_START, position: POSITION };
  const events = (set: 'week' | 'groveTonight' | 'none'): World => ({
    ...world,
    communities: { ...world.communities, events: eventsFrom(set, BOARD_START) },
  });
  switch (state) {
    case 'nothingOpen':
      return { ...view, now: atTime(3, 10) };
    case 'locationOff':
      return { ...view, position: null };
    case 'closingSoon':
      return { ...view, now: atTime(17, 35) };
    case 'closed':
      return { ...view, now: atTime(19) };
    case 'newCafe':
      return {
        ...view,
        world: { ...world, catalogue: { ...world.catalogue, newCafes: ['grove-coffee'] } },
      };
    case 'here':
      return { ...view, position: spotAt('grove-coffee') };
    case 'hereClosed':
      return { ...view, position: spotAt('grove-coffee'), now: atTime(19) };
    case 'eventsTwo':
      return { ...view, world: events('groveTonight') };
    case 'eventsNone':
      return { ...view, world: events('none') };
    default:
      return view;
  }
}

export const boardExplore = (state?: ExploreState) => exploreOf(boardView(state));
export const boardCity = (state?: ExploreState) => cityOf(boardView(state));
export const boardRanked = (scope: ListScope, state?: ExploreState) =>
  rankedOf(boardView(state), scope);
export const boardSearch = (query: string, state?: ExploreState) =>
  searchOf(boardView(state), query);
export const boardCafePage = (id: string, state?: ExploreState) => cafePageOf(boardView(state), id);

/** Wallets on the boards: Ayesha's, Hira's first day, and Ayesha's after a scan at Grove. */
export type WalletState = 'returning' | 'firstDay' | 'filled' | 'filledAndNew';

/** Ayesha at Grove (Home's board 2), or Hira on her first day (2b). */
export function homeView(who: 'ayesha' | 'hira' = 'ayesha', start = BOARD_START): View {
  const world = seedWorld(start, 0);
  const device = world.auth.devices.find((d) => d.userId === who)!;
  return {
    world: { ...world, auth: { ...world.auth, session: { userId: who, deviceId: device.id } } },
    now: start,
    position: spotAt('grove-coffee'),
  };
}

export function walletView(state: WalletState = 'returning', start = BOARD_START): View {
  if (state === 'firstDay') return homeView('hira', start);
  const view = homeView('ayesha', start);
  if (state === 'returning') return view;
  // The check-in boards' scan at Grove: Bilal records two drinks, or three.
  const { world } = view;
  const device = world.auth.devices.find((d) => d.userId === 'ayesha')!;
  const loyalty = staffRecordVisit(
    world.loyalty,
    { accounts: world.auth.accounts, devices: world.auth.devices },
    { cafeId: 'grove-coffee', staffId: 'bilal' },
    passPayload(device, windowOf(start)),
    state === 'filled' ? 2 : 3,
    start,
  ).loyalty;
  return { ...view, world: { ...world, loyalty } };
}

export const boardWallet = (state?: WalletState, start?: number) =>
  walletOf(walletView(state, start))!;
export const boardWalletCard = (cafeId: string, state?: WalletState, start?: number) =>
  walletCardAt(walletView(state, start), cafeId);
export const boardHome = (who?: 'ayesha' | 'hira', start?: number) => homeOf(homeView(who, start))!;

/** The punches on a person's card at a brand. */
export const punchesOf = (world: World, userId: string, brandId: string) =>
  cardOf(world.loyalty, userId, brandId)?.punches ?? null;

/**
 * Opens a board of the preview page in the live world, as its button does, and returns where it
 * goes. The app environment must be dev or staging.
 */
export async function openBoard(label: string): Promise<BoardRoute> {
  const board = BOARD_SECTIONS.flatMap((section) => section.boards).find((b) => b.label === label);
  if (!board) throw new Error(`No board called ${label}`);
  return board.open();
}

/** The invite of the customer added at the Grove counter before the world began (board 1a). */
export const HIRA_INVITE = seedWorld(BOARD_START, 0).loyalty.invites[0]!.id;
