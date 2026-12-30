// "Check in" and friends at a café in the simulated world, for the data source.
import type { CheckInResult, CheckInSource } from '../types/checkIn';
import { worldNow } from './counter';
import { checkIn, checkInOf, friendsAtCafesOf, leaveCafe, shareCheckIn } from './rules/checkIns';
import { endOwnNow } from './rules/hangouts';
import { actOnWorld, loadWorld } from './store';
import type { CheckInsPart, World } from './types';

async function forMe<T>(read: (world: World, me: string, now: number) => T): Promise<T | null> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me, worldNow(world)) : null;
}

const write = (
  change: (
    world: World,
    me: string,
    now: number,
  ) => { part: CheckInsPart | null; result: CheckInResult },
) =>
  actOnWorld<CheckInResult>((world) => {
    const me = world.auth.session?.userId;
    if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
    const now = worldNow(world);
    const { part, result } = change(world, me, now);
    if (!part) return { patch: null, result };
    // Somewhere else: the hangout at the café before ends too.
    const moved = checkInOf({ ...world, checkIns: part }, me, now)?.id;
    const before = checkInOf(world, me, now)?.id;
    const over = before && moved !== before ? endOwnNow(world, me, now) : {};
    return { patch: { ...over, checkIns: part }, result };
  });

export const simCheckIn: CheckInSource = {
  mine: () => forMe(checkInOf),
  checkIn: (cafeId, id, how) =>
    write((world, me, now) => checkIn(world, me, cafeId, id, now, how?.endHangout)),
  share: (id, on) => write((world, me, now) => shareCheckIn(world, me, id, on, now)),
  leave: (id) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: null };
      const now = worldNow(world);
      const over = checkInOf(world, me, now)?.id === id ? endOwnNow(world, me, now) : {};
      const checkIns = leaveCafe(world.checkIns, me, id, now);
      return { patch: { ...over, checkIns }, result: checkInOf({ ...world, checkIns }, me, now) };
    }),
  friends: () => forMe(friendsAtCafesOf),
};
