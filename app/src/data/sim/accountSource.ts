// Profile, notifications and deleting an account in the simulated world (7.3 to 7.8 and 18.3), for
// the data source. The phone's own question about notifications is simulated too: it says yes.
import { CITY_CAFES } from '../invented';
import type { AccountSource, DeleteResult, SignInAnswer } from '../types/account';
import { worldNow } from './counter';
import { noticesOf } from './read/notifications';
import { addSignIn, signInsOf, verifyCode } from './rules/auth';
import {
  askDue,
  changePerson,
  deletePerson,
  exportText,
  lossesOf,
  personOf,
  quietHeld,
} from './rules/person';
import { actOnWorld, loadWorld } from './store';
import type { SimPerson, World } from './types';
import { pictureOf } from './verificationSource';

const AREAS = [...new Set(CITY_CAFES.map((c) => c.area))].sort((a, b) => a.localeCompare(b));

/** Answers for the person on the phone; `none` when nobody is signed in. */
async function forMe<T>(read: (world: World, userId: string) => T, none: T): Promise<T> {
  const world = await loadWorld();
  const userId = world.auth.session?.userId;
  return userId ? read(world, userId) : none;
}

/** Changes the world for the person on the phone. */
const act = (change: (world: World, userId: string) => Partial<World> | null) =>
  actOnWorld<void>((world) => {
    const userId = world.auth.session?.userId;
    return { patch: userId ? change(world, userId) : null, result: undefined };
  });

/** What was held back until now stays quiet: the change is for the next push. */
const change = (of: (mine: SimPerson, now: string) => Partial<SimPerson>) =>
  act((world, userId) => ({
    inbox: quietHeld(world.inbox, world.person, userId),
    person: changePerson(
      world.person,
      userId,
      of(personOf(world.person, userId), new Date(worldNow(world)).toISOString()),
    ),
  }));

const markRead = (which: (id: string) => boolean) =>
  act((world, userId) => {
    const isNew = (p: World['inbox']['pushes'][number]) =>
      p.userId === userId && p.readAt === null && which(p.id);
    if (!world.inbox.pushes.some(isNew)) return null;
    const readAt = new Date(worldNow(world)).toISOString();
    return {
      inbox: {
        ...world.inbox,
        pushes: world.inbox.pushes.map((p) => (isNew(p) ? { ...p, readAt } : p)),
      },
    };
  });

export const simAccount: AccountSource = {
  notices: () => forMe((world, me) => noticesOf(world, me, worldNow(world), pictureOf), null),
  markNoticeRead: (id) => markRead((one) => one === id),
  markAllNoticesRead: () => markRead(() => true),
  // The world tells its own watchers.
  noticeArrived: () => {},
  settings: () =>
    forMe((world, me) => {
      const account = world.auth.accounts.find((a) => a.id === me);
      const { photo, switches, permission } = personOf(world.person, me);
      return account
        ? {
            photo,
            canChangePhoto: true,
            area: account.area,
            areas: AREAS,
            switches,
            phoneAllows: permission === 'on',
          }
        : null;
    }, null),
  setPhoto: (photo) => change(() => ({ photo })),
  setArea: (area) =>
    act((world, me) => ({
      auth: {
        ...world.auth,
        accounts: world.auth.accounts.map((a) => (a.id === me ? { ...a, area } : a)),
      },
    })),
  setSwitch: (which, on) => change((mine) => ({ switches: { ...mine.switches, [which]: on } })),
  turnOnNotifications: () => change(() => ({ permission: 'on' })),
  askDue: () => forMe(askDue, false),
  markAsked: () => change((mine, now) => ({ asks: [...mine.asks, now] })),
  losses: () => forMe((world, me) => lossesOf(world, me, worldNow(world)), null),
  exportData: () => forMe((world, me) => exportText(world, me, worldNow(world)), null),

  signIns: () =>
    forMe((world, me) => {
      const account = world.auth.accounts.find((a) => a.id === me);
      return account ? { methods: signInsOf(account), testLogin: false } : null;
    }, null),
  addSignIn: (provider) =>
    actOnWorld<SignInAnswer>((world) => {
      const me = world.auth.session?.userId;
      const auth = me ? addSignIn(world.auth, me, provider, worldNow(world)) : null;
      return auth
        ? { patch: { auth }, result: { ok: true } }
        : { patch: null, result: { ok: false, reason: 'taken' } };
    }),
  // Whoever is on the simulated phone is themselves.
  confirmDelete: async () => ({ ok: true }),

  deleteAccount: (code) =>
    actOnWorld<DeleteResult>((world) => {
      const now = worldNow(world);
      const me = world.auth.session?.userId;
      const account = world.auth.accounts.find((a) => a.id === me);
      if (!account) return { patch: null, result: { ok: false, reason: 'unavailable' } };
      if (lossesOf(world, account.id, now)?.blockedBy) {
        return { patch: null, result: { ok: false, reason: 'blocked' } };
      }
      if (code === undefined) {
        return { patch: deletePerson(world, account.id, now), result: { ok: true } };
      }
      const { auth, result } = verifyCode(world.auth, account.phone ?? '', code, now);
      if (!result.ok) return { patch: { auth }, result };
      return { patch: deletePerson({ ...world, auth }, account.id, now), result: { ok: true } };
    }),
};
