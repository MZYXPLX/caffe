// "Check in" and friends at a café in the simulated world, for the data source.
import type { CheckInResult, CheckInSource } from '../types/checkIn';
import { worldNow } from './counter';
import { checkIn, checkInOf, friendsAtCafesOf, leaveCafe, shareCheckIn } from './rules/checkIns';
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
    const { part, result } = change(world, me, worldNow(world));
    return { patch: part && { checkIns: part }, result };
  });

export const simCheckIn: CheckInSource = {
  mine: () => forMe(checkInOf),
  checkIn: (cafeId, id) => write((world, me, now) => checkIn(world, me, cafeId, id, now)),
  share: (id, on) => write((world, me, now) => shareCheckIn(world, me, id, on, now)),
  leave: (id) =>
    actOnWorld((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: null };
      const now = worldNow(world);
      const checkIns = leaveCafe(world.checkIns, me, id, now);
      return { patch: { checkIns }, result: checkInOf({ ...world, checkIns }, me, now) };
    }),
  friends: () => forMe(friendsAtCafesOf),
};
