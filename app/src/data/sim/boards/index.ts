// The design sheet's boards, each as a state of the simulated world (D63). Opening a board resets
// the world, sets what the board draws (who is on the phone, where they stand, the time, the
// counter), and opens the screen. Screens read the world as for live play: a board is never faked
// on screen. Each page group has its own file, so workers on different pages never share one.
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { CAFE_SECTIONS } from './cafe';
import { CHECK_IN_WALLET_SECTIONS } from './checkInWallet';
import { COMMUNITIES_SECTIONS } from './communities';
import { COUNTER_STAFF_SECTIONS } from './counterStaff';
import { DOOR_SECTIONS } from './door';
import { CHATS_SECTIONS } from './chats';
import { EVENT_ACCESS_SECTIONS } from './eventAccess';
import { EVENT_PAGE_SECTIONS } from './eventPage';
import { PAYMENT_SECTIONS } from './payments';
import { FRIENDS_SECTIONS } from './friends';
import { HANGOUTS_SECTIONS } from './hangouts';
import { HANGOUTS_NOW_SECTIONS } from './hangoutsNow';
import type { Board, BoardSection } from './kit';
import { MAP_SECTIONS } from './map';
import { NEAR_SECTIONS } from './nearLine';
import { ORGANISER_OWNER_SECTIONS } from './organiserOwner';
import { outlineSections } from './outlines';
import { OWNER_SECTIONS } from './owner';
import { PEOPLE_SECTIONS } from './people';
import { SEASON_SECTIONS } from './season';
import { SIGN_IN_HOME_SECTIONS } from './signInHome';
import { START_HANGOUT_SECTIONS } from './startHangout';
import { STATES_SECTIONS } from './states';
import { TICKET_SECTIONS } from './tickets';
import { VERIFY_SECTIONS } from './verify';

export type { Board, BoardRoute, BoardSection } from './kit';

/** Every board, in the sheet's page order. */
const SHEET_SECTIONS: BoardSection[] = [
  ...MAP_SECTIONS,
  ...NEAR_SECTIONS,
  ...SIGN_IN_HOME_SECTIONS,
  ...PEOPLE_SECTIONS,
  ...CAFE_SECTIONS,
  ...CHECK_IN_WALLET_SECTIONS,
  ...FRIENDS_SECTIONS,
  ...CHATS_SECTIONS,
  ...HANGOUTS_SECTIONS,
  ...START_HANGOUT_SECTIONS,
  ...HANGOUTS_NOW_SECTIONS,
  ...(LEADERBOARD_SHOWN ? SEASON_SECTIONS : []),
  ...COMMUNITIES_SECTIONS,
  ...EVENT_PAGE_SECTIONS,
  ...TICKET_SECTIONS,
  ...ORGANISER_OWNER_SECTIONS,
  ...DOOR_SECTIONS,
  ...OWNER_SECTIONS,
  ...COUNTER_STAFF_SECTIONS,
  ...STATES_SECTIONS,
  ...VERIFY_SECTIONS,
  ...EVENT_ACCESS_SECTIONS,
  ...PAYMENT_SECTIONS,
];

export const BOARD_SECTIONS: BoardSection[] = [
  ...SHEET_SECTIONS,
  ...outlineSections(SHEET_SECTIONS),
];

/**
 * The board with this number on the sheet, such as "5.1"; with several, the `nth` (from 1). A
 * full label also finds its board. Null when there is none.
 */
export function findBoard(number: string, nth = 1): Board | null {
  const all = BOARD_SECTIONS.flatMap((section) => section.boards);
  const byLabel = all.find((board) => board.label === number);
  if (byLabel) return byLabel;
  return all.filter((board) => board.number === number)[nth - 1] ?? null;
}
