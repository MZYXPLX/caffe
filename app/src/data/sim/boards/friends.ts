// Friends (7.42 to 7.45) and shared punches (D128). A friend's code opened as a link and sharing are not
// on the design sheet, so they carry the number of the board they open from: 7.3 Settings, 7.8
// Notifications, 9.3 Check-in success and 10.3 a card. Ayesha starts with three friends: Hina, who owns Grove, Hira and Omar.
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { playAsCustomer, setCounter, setLocation, skipAhead } from '../actions';
import { setConnection } from '../connection';
import { counterScanPass, counterUndoLast, worldNow } from '../counter';
import { atTheLimit, simFriends } from '../friendsSource';
import { addFriend, CODE_LAST_MS, CODE_LIFE_MS, FRIEND_LINK, WRONG_TRIES } from '../rules/friends';
import { blockPerson } from '../rules/pages';
import { currentWorld, updateWorld } from '../store';
import { DAY_MS } from '../time';
import type { FriendsPart } from '../types';
import { AT_GROVE, board, fresh, GROVE, none, type BoardRoute, type BoardSection } from './kit';

const friends = (path = '', params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/friends${path}`,
  params: { at: fresh(), ...params },
});

const change = (how: (part: FriendsPart, now: number) => Partial<FriendsPart>) =>
  updateWorld((world) => ({
    friends: { ...world.friends, ...how(world.friends, worldNow(world)) },
  }));

const noFriends = async () => {
  change(() => ({ friendships: [] }));
};

/** The code of the link a board opens, as a friend's phone would show it. */
const CODE = 'ab'.repeat(16);
const link = (): BoardRoute => ({ pathname: '/f/[code]', params: { code: CODE, at: fresh() } });
/** The same code, as if the camera had read it: scanning adds at once. */
const scanned = () => friends('/scan', { read: CODE });

/** Somebody's code, which runs out `left` from now. */
async function codeOf(userId: string, left = CODE_LIFE_MS) {
  change((part, now) => ({
    codes: [...part.codes, { code: CODE, userId, expiresAt: new Date(now + left).toISOString() }],
  }));
}

/** Both with a long first name, for what stands on the two prints. */
const longNames = async () => {
  updateWorld(({ auth, pages }) => ({
    auth: {
      ...auth,
      accounts: auth.accounts.map((a) =>
        a.id === AYESHA.id ? { ...a, name: 'Muhammad Abdullah' } : a,
      ),
    },
    pages: {
      ...pages,
      met: {
        ...pages.met,
        [MAHAM_PAGE]: { ...pages.met[MAHAM_PAGE]!, name: 'Muhammad-Abdullah Khan' },
      },
    },
  }));
  await codeOf(MAHAM_PAGE);
};

/** Maham scans the code on Ayesha's screen, if it is still there by then. */
const SCANNED_AFTER_MS = 3000;
async function mahamScans() {
  setTimeout(() => {
    const code = currentWorld()?.friends.codes.find((c) => c.userId === AYESHA.id);
    if (!code) return;
    updateWorld((world) => ({
      friends: addFriend(world, MAHAM_PAGE, `${FRIEND_LINK}${code.code}`, worldNow(world)).part,
    }));
  }, SCANNED_AFTER_MS);
}

let visit = '';
/** Ayesha's order at Grove, where her card is at 4 of 6. */
async function orderAtGrove(drinks: number) {
  await setLocation(AT_GROVE);
  await setCounter({ scanDrinks: 0 });
  const result = await counterScanPass(GROVE, drinks);
  visit = String(result?.visit_id ?? '');
}
/** She gives some of it away, whatever that does to her card. */
async function give(wishes: Record<string, number>) {
  const list = Object.entries(wishes).map(([personId, punches]) => ({ personId, punches }));
  const plan = await simFriends.preview(visit, list);
  const loses = plan.ok ? plan.data.loses.map((r) => r.id) : [];
  await simFriends.share(visit, list, loses, `board-${fresh()}`);
}

const share = (picked?: string): BoardRoute => ({
  pathname: '/share-punches/[visit]',
  params: { visit, at: fresh(), ...(picked ? { picked } : {}) },
});
const card = (): BoardRoute => ({ pathname: `/wallet/${GROVE}`, tab: true });

export const FRIENDS_SECTIONS: BoardSection[] = [
  {
    title: 'Friends',
    note: 'In "somebody scans it", Maham does so 3 seconds after the code shows. The simulated scan under the camera has a code for each case.',
    boards: [
      board('7.42 Friends', none, () => friends()),
      board('7.42 Friends, none yet', noFriends, () => friends()),
      board(
        '7.42 Friends, no internet',
        () => setConnection('offline'),
        () => friends(),
      ),
      board('7.43 Your friend code', none, () => friends('/code')),
      board('7.43 Your friend code, somebody scans it', mahamScans, () => friends('/code')),
      board('7.43 Your friend code, run out', none, () => friends('/code', { preview: 'expired' })),
      board(
        '7.43 Your friend code, no internet',
        () => setConnection('offline'),
        () => friends('/code'),
      ),
      board("7.44 Scan a friend's code", none, () => friends('/scan')),
      board('7.44 Scan, the camera not allowed yet', none, () =>
        friends('/scan', { camera: 'ask' }),
      ),
      board('7.44 Scan, the camera refused', none, () => friends('/scan', { camera: 'refused' })),
      board(
        '7.3 A code opened: it asks',
        () => codeOf(MAHAM_PAGE),
        () => link(),
      ),
      board(
        '7.3 A code opened: runs out in 10 seconds',
        () => codeOf(MAHAM_PAGE, 10_000),
        () => link(),
      ),
      board(
        '7.3 A code opened: friends already',
        () => codeOf(OMAR_PAGE),
        () => link(),
      ),
      board(
        '7.3 A code opened: out of date',
        () => codeOf(MAHAM_PAGE, -CODE_LAST_MS),
        () => link(),
      ),
      board(
        '7.3 A code opened: your own',
        () => codeOf(AYESHA.id),
        () => link(),
      ),
      board(
        '7.3 A code opened: somebody you blocked',
        async () => {
          await codeOf(BILAL_PAGE);
          updateWorld((world) => ({ pages: blockPerson(world, AYESHA.id, BILAL_PAGE).part }));
        },
        () => link(),
      ),
      board(
        '7.3 A code opened: too many wrong codes',
        async () => {
          await codeOf(MAHAM_PAGE);
          change((part, now) => ({
            tries: Array.from({ length: WRONG_TRIES }, () => ({
              userId: AYESHA.id,
              kind: 'wrong' as const,
              at: new Date(now).toISOString(),
            })),
          }));
        },
        () => link(),
      ),
      board(
        '7.44 Scanned: your 20 for the day',
        async () => {
          await codeOf(MAHAM_PAGE);
          await atTheLimit(AYESHA.id);
        },
        scanned,
      ),
      board(
        '7.44 Scanned: their 20 for the day',
        async () => {
          await codeOf(MAHAM_PAGE);
          await atTheLimit(MAHAM_PAGE);
        },
        scanned,
      ),
      board('7.45 You are friends now', () => codeOf(MAHAM_PAGE), scanned),
      board('7.45 You are friends now, long names', longNames, scanned),
      board('7.44 Scanned: friends already', () => codeOf(OMAR_PAGE), scanned),
      board('7.44 Scanned: out of date', () => codeOf(MAHAM_PAGE, -CODE_LAST_MS), scanned),
      board(
        '7.3 A code opened: no internet',
        async () => {
          await codeOf(MAHAM_PAGE);
          await setConnection('offline');
        },
        () => link(),
      ),
      board('7.44 Scanned: not a friend code', none, () =>
        friends('/scan', { read: 'https://example.com/menu' }),
      ),
      board('7.44 Scanned: a card code', none, () =>
        friends('/scan', { read: 'caffe1:shown-by-mistake:000000' }),
      ),
    ],
  },
  {
    title: 'Share punches',
    note: 'Not on the design sheet. Ayesha had 3 drinks at Grove with her card at 4 of 6: a reward, and 1 punch on a new card. Hina owns Grove, so she gets no punches from it. Tap Share to see what follows. The boards of 9.3 above offer it too.',
    boards: [
      board(
        '9.3 Share punches, choose friends',
        () => orderAtGrove(3),
        () => share(),
      ),
      board(
        '9.3 Share punches, from the new card',
        () => orderAtGrove(3),
        () => share(`${HIRA.id}:1`),
      ),
      board(
        '9.3 Share punches, a reward goes away',
        () => orderAtGrove(3),
        () => share(`${HIRA.id}:2,${OMAR_PAGE}:1`),
      ),
      board(
        '9.3 Share punches, some shared before',
        async () => {
          await orderAtGrove(3);
          await give({ [HIRA.id]: 1 });
        },
        () => share(),
      ),
      board(
        '9.3 Share punches, nothing left',
        async () => {
          await orderAtGrove(3);
          await skipAhead(DAY_MS);
        },
        () => share(),
      ),
      board(
        '9.3 Share punches, no friends yet',
        async () => {
          await orderAtGrove(3);
          await noFriends();
        },
        () => share(),
      ),
      board(
        '9.3 Share punches, no internet',
        async () => {
          await orderAtGrove(3);
          await setConnection('offline');
        },
        () => share(),
      ),
      board('10.3 Card, punches to share', () => orderAtGrove(3), card),
      board(
        '10.3 Card, after sharing 2',
        async () => {
          await orderAtGrove(3);
          await give({ [HIRA.id]: 2 });
        },
        card,
      ),
      board(
        '10.3 Card, 2 punches from a friend',
        async () => {
          await orderAtGrove(3);
          await give({ [HIRA.id]: 2 });
          await playAsCustomer(HIRA.id);
        },
        card,
      ),
      board(
        '10.3 Card, a shared order undone',
        async () => {
          await orderAtGrove(3);
          await give({ [HIRA.id]: 2 });
          await counterUndoLast();
          await playAsCustomer(HIRA.id);
        },
        card,
      ),
      board(
        '7.8 Notifications, punches from a friend',
        async () => {
          await orderAtGrove(3);
          await give({ [HIRA.id]: 2 });
          await playAsCustomer(HIRA.id);
        },
        () => ({ pathname: '/notifications' }),
      ),
    ],
  },
];
