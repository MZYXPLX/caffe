// Start a hangout now, boards 21.27 to 21.31, 21.44 and 21.45, and Home while one is on (7.37). Ayesha, a
// verified woman, is checked in at Fernhouse at 2:30 pm. Nobody asks or answers by themselves; to play it from
// start to end, open 21.27 on "21.1 Hangouts tab, none of your own".
import { stopStarting } from '../../../lib/startingHangout';
import { BILAL_PAGE, HIRA_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { setLocation, setTimeOfDay } from '../actions';
import { setConnection } from '../connection';
import type { SimHangout } from '../types';
import { friendsAt } from './atCafes';
import { checkedIn, mineNow, still } from './hangouts';
import { board, explore, fresh, GROVE, minutes, type BoardRoute, type BoardSection } from './kit';

const FERNHOUSE = 'fernhouse';
const JUNIPER = 'juniper';

/** At a café at 2:30 pm, with no friend at any. */
async function at(cafeId: string) {
  stopStarting(FERNHOUSE);
  await setLocation({ kind: 'cafe', cafeId });
  await setTimeOfDay(minutes(14, 30));
  await friendsAt('', 0);
}
const start =
  (share: boolean | null = true) =>
  async () => {
    await at(FERNHOUSE);
    await checkedIn(FERNHOUSE, share)();
  };
const on =
  (how: Partial<SimHangout> = {}, cafeId = FERNHOUSE) =>
  async () => {
    await at(cafeId);
    await mineNow(how, cafeId)();
  };

const map = () => explore('selected', FERNHOUSE);
/** The same, with the start of a hangout open on its sheet. */
const started = () => explore('starting', FERNHOUSE);
const page = (): BoardRoute => ({ pathname: '/hangouts/now', params: { at: fresh() } });

export const START_HANGOUT_SECTIONS: BoardSection[] = [
  {
    title: 'Start a hangout now',
    note: 'Ayesha is checked in at Fernhouse at 2:30 pm. 21.44 and 21.45 are 21.27 on a phone 360 wide and with the largest text: set them on the phone.',
    boards: [
      board('21.27 Start a hangout now', start(), started),
      board('21.27 Start a hangout now, after "Not now" at check in', start(false), started),
      board(
        '21.27 Start a hangout now, your check-in is over',
        async () => {
          await at(FERNHOUSE);
          await still();
        },
        started,
      ),
      board('21.28 Your hangout is on', on(), page),
      board('21.28 Your hangout is on, for women only', on({ womenOnly: true }), page),
      board(
        '21.28 Your hangout is on, no internet',
        async () => {
          await on()();
          await setConnection('offline');
        },
        page,
      ),
      board('21.29 Your hangout is on, back on the map', on(), () => explore('default', FERNHOUSE)),
      board('21.29 The café while your hangout is on', on(), map),
      board(
        '21.29 Another café while your hangout is on',
        async () => {
          await on({}, JUNIPER)();
          await setLocation({ kind: 'cafe', cafeId: FERNHOUSE });
        },
        map,
      ),
      board('21.30 Somebody asks to join', on({ waiting: [HIRA_PAGE] }), page),
      board(
        '21.30 Three people ask to join',
        on({ waiting: [HIRA_PAGE, OMAR_PAGE, MAHAM_PAGE] }),
        page,
      ),
      board('21.31 You accepted them', on({ guests: [HIRA_PAGE] }), page),
      board(
        '21.31 Everybody you wanted is coming, and one more asks',
        on({ people: 2, guests: [HIRA_PAGE, BILAL_PAGE], waiting: [OMAR_PAGE] }),
        page,
      ),
      board('7.37 Home, your own hangout is on', on({}, GROVE), (): BoardRoute => ({
        pathname: '/home',
        params: { afresh: fresh() },
        tab: true,
      })),
    ],
  },
];
