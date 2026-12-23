// Friends and shared punches in the simulated world (D128), for the data source, and the codes to
// scan when there is one phone and no second one to show a code.
import type { FriendsSource, SimulatedFriendCode } from '../types/friends';
import { AYESHA, BILAL_PAGE, HINA, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../invented';
import { worldNow } from './counter';
import {
  addFriend,
  areFriends,
  CODE_LIFE_MS,
  codeNow,
  endFriendship,
  FRIEND_LINK,
  friendsOf,
  lookAtCode,
  NEW_FRIENDS,
} from './rules/friends';
import { passPayload } from './rules/loyalty';
import {
  ordersOf,
  punchSharesOf,
  shareOptionsOf,
  sharePreviewOf,
  sharePunches,
} from './rules/shares';
import { actOnWorld, loadWorld } from './store';
import { windowOf } from './time';
import type { World } from './types';

const newCode = () =>
  Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

async function forMe<T>(read: (world: World, me: string, now: number) => T): Promise<T | null> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me, worldNow(world)) : null;
}

/** The link on somebody's screen now, as a camera reads it. */
const showCode = (userId: string) => () =>
  actOnWorld((world) => {
    const { part, code } = codeNow(world.friends, userId, worldNow(world), newCode());
    return { patch: { friends: part }, result: code.link };
  });

/** A code that ran out a minute ago. */
const oldCode = (userId: string) => async () => {
  const code = newCode();
  await actOnWorld((world) => {
    const expiresAt = new Date(worldNow(world) - CODE_LIFE_MS / 5).toISOString();
    const codes = [...world.friends.codes, { code, userId, expiresAt }];
    return { patch: { friends: { ...world.friends, codes } }, result: null };
  });
  return `${FRIEND_LINK}${code}`;
};

/** Somebody who added as many people today as anyone may. */
export const atTheLimit = (userId: string) =>
  actOnWorld((world) => {
    const at = new Date(worldNow(world)).toISOString();
    const added = Array.from({ length: NEW_FRIENDS }, () => ({
      userId,
      kind: 'added' as const,
      at,
    }));
    const tries = [...world.friends.tries.filter((t) => t.userId !== userId), ...added];
    return { patch: { friends: { ...world.friends, tries } }, result: null };
  });

const PEOPLE = [
  { id: MAHAM_PAGE, name: 'Maham Iqbal' },
  { id: BILAL_PAGE, name: 'Bilal Ahmed' },
  { id: OMAR_PAGE, name: 'Omar Farooq' },
  AYESHA,
  HIRA,
  HINA,
];

async function simulatedCodes(): Promise<SimulatedFriendCode[]> {
  const world = await loadWorld();
  const me = world.auth.session?.userId ?? '';
  const others = PEOPLE.filter((p) => p.id !== me);
  const noted = others.map(({ id, name }) => ({
    label: name,
    note: areFriends(world, me, id) ? 'A friend already' : 'Not a friend yet',
    read: showCode(id),
  }));
  return [
    ...noted,
    { label: 'Out of date', note: 'A code from six minutes ago', read: oldCode(MAHAM_PAGE) },
    { label: 'Your own code', note: 'Shown on another phone', read: showCode(me) },
    {
      label: 'At the limit',
      note: `Somebody who added ${NEW_FRIENDS} people today`,
      read: async () => {
        await atTheLimit(BILAL_PAGE);
        return showCode(BILAL_PAGE)();
      },
    },
    {
      label: 'A check-in code',
      note: 'The code for the barista, shown by mistake',
      read: async () => {
        const device = world.auth.devices.find((d) => d.userId === others[0]!.id);
        const other = device ?? world.auth.devices[0]!;
        return passPayload(other, windowOf(worldNow(world)));
      },
    },
    {
      label: 'Not a Commotion code',
      note: 'A menu',
      read: async () => 'https://example.com/menu',
    },
  ];
}

export const simFriends: FriendsSource = {
  code: () =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: null };
      const { part, code } = codeNow(world.friends, me, worldNow(world), newCode());
      return { patch: { friends: part }, result: code };
    }),
  look: (text) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: null };
      const { part, result } = lookAtCode(world, me, text, worldNow(world));
      return { patch: { friends: part }, result };
    }),
  add: (text) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: null };
      const { part, result } = addFriend(world, me, text, worldNow(world));
      return { patch: { friends: part }, result };
    }),
  list: () => forMe((world, me) => friendsOf(world, me)),
  remove: (id) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      const patch = me ? { friends: endFriendship(world.friends, me, id) } : null;
      return { patch, result: undefined };
    }),

  orders: () => forMe(ordersOf),
  options: (visitId) => forMe((world, me, now) => shareOptionsOf(world, me, visitId, now)),
  preview: async (visitId, wishes) =>
    (await forMe((world, me, now) => sharePreviewOf(world, me, visitId, wishes, now))) ?? {
      ok: false,
      reason: 'signed_out',
    },
  share: (visitId, wishes, loses, requestId) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
      return sharePunches(world, me, visitId, wishes, loses, requestId, worldNow(world));
    }),
  history: () => forMe(punchSharesOf),
  simulatedCodes,
};
