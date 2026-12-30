// Friends (7.42 to 7.45) and shared punches (10.8 to 10.10). A friend's code opened as a link is not on
// the design sheet, so it carries the number of the board it opens from: 7.3 Settings. Ayesha starts with three friends: Hina, who owns Grove, Hira and Omar.
import { AYESHA, BILAL_PAGE, HINA, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { playAsCustomer, setCounter, setLocation, skipAhead } from '../actions';
import { setConnection } from '../connection';
import { counterRedeem, counterScanPass, counterUndoLast, worldNow } from '../counter';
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
/** Ayesha's order at Grove, where her card is at 4 of 6 unless `before` says otherwise. */
async function orderAtGrove(drinks: number, before?: number) {
  if (before !== undefined) {
    updateWorld(({ loyalty }) => ({
      loyalty: {
        ...loyalty,
        cards: loyalty.cards.map((card) =>
          card.userId === AYESHA.id && card.brandId === 'grove'
            ? { ...card, punches: before }
            : card,
        ),
      },
    }));
  }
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

/** `send`: shares what is picked at once, for what comes after. */
const share = (picked?: string, send = false): BoardRoute => ({
  pathname: '/share-punches/[visit]',
  params: { visit, at: fresh(), ...(picked ? { picked } : {}), ...(send ? { send: '1' } : {}) },
});

/** The order of the board: 2 punches on a card that is then at 4 of 6. */
const plainOrder = () => orderAtGrove(2, 2);
/** One that filled the card: its reward, and a new card at 0. */
const fullOrder = () => orderAtGrove(2, 4);

const NAMES = 'Adil Amna Bisma Danish Fahad Iqra Junaid Kiran Laiba Mina Noor Sana Taha Uzma Zara';
/** As many friends as somebody has who knows everybody. */
export const MANY_FRIENDS = 40;
const manyFriends = async () => {
  const names = NAMES.split(' ');
  const ids = Array.from({ length: MANY_FRIENDS }, (_, i) => `p:many-${i}`);
  updateWorld((world) => ({
    pages: {
      ...world.pages,
      met: {
        ...world.pages.met,
        ...Object.fromEntries(
          ids.map((id, i) => [
            id,
            { ...world.pages.met[MAHAM_PAGE]!, id, name: `${names[i % names.length]} Khan` },
          ]),
        ),
      },
    },
    friends: {
      ...world.friends,
      friendships: ids.map((id) => ({
        a: AYESHA.id,
        b: id,
        at: new Date(worldNow(world)).toISOString(),
      })),
    },
  }));
};
/** Only somebody who works at the café is left. */
const onlyStaff = () =>
  change(({ friendships }) => ({
    friendships: friendships.filter(({ a, b }) => a === HINA.id || b === HINA.id),
  }));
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
    note: 'Ayesha had 2 drinks at Grove. Hina owns Grove, so she is not in the list. The boards of 9.3 above offer it too.',
    boards: [
      board('10.8 Share punches', plainOrder, () => share()),
      board('10.8 Share punches, one given', plainOrder, () => share(`${HIRA.id}:1`)),
      board(
        '10.8 Share punches, one punch only',
        () => orderAtGrove(1),
        () => share(),
      ),
      board(
        '10.8 Share punches, 40 friends',
        async () => {
          await plainOrder();
          await manyFriends();
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, the 24 hours end in 10 seconds',
        async () => {
          await plainOrder();
          await skipAhead(DAY_MS - 10_000);
        },
        () => share(`${HIRA.id}:1`),
      ),
      board(
        '10.8 Share punches, too late',
        async () => {
          await plainOrder();
          await skipAhead(DAY_MS);
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, the order undone',
        async () => {
          await plainOrder();
          await counterUndoLast();
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, shared before',
        async () => {
          await plainOrder();
          await give({ [HIRA.id]: 1 });
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, nobody can get them',
        async () => {
          await plainOrder();
          onlyStaff();
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, no friends yet',
        async () => {
          await plainOrder();
          await noFriends();
        },
        () => share(),
      ),
      board(
        '10.8 Share punches, no internet',
        async () => {
          await plainOrder();
          await setConnection('offline');
        },
        () => share(),
      ),
      board('10.9 Share from a full card', fullOrder, () => share(`${HIRA.id}:1`)),
      board(
        '10.9 Share from a full card, 1 punch on the new one',
        () => orderAtGrove(3),
        () => share(),
      ),
      board(
        '10.9 Share from two full cards',
        () => orderAtGrove(9),
        () => share(`${HIRA.id}:4,${OMAR_PAGE}:4`),
      ),
      board(
        '10.9 Share from a full card, the reward used',
        async () => {
          await fullOrder();
          const reward = currentWorld()?.loyalty.rewards.at(-1);
          if (reward) await counterRedeem(GROVE, reward.id);
        },
        () => share(),
      ),
      board('10.10 Punches shared', plainOrder, () => share(`${HIRA.id}:1`, true)),
      board('10.10 Punches shared, with two friends', plainOrder, () =>
        share(`${HIRA.id}:1,${OMAR_PAGE}:1`, true),
      ),
      board(
        '10.10 Punches shared, with four friends',
        async () => {
          await orderAtGrove(6, 0);
          await manyFriends();
        },
        () => share('p:many-0:2,p:many-1:1,p:many-2:1,p:many-3:1', true),
      ),
      board('10.10 Punches shared, the reward gone', fullOrder, () => share(`${HIRA.id}:1`, true)),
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
