// Who is at a café, for the boards of pages 5, 8 and 9. In the invented world two friends are always at
// one; a board without friends on it has everybody somewhere else.
import { AYESHA, HINA, HIRA, OMAR_PAGE } from '../../invented';
import { simCheckIn } from '../checkInSource';
import { worldNow } from '../counter';
import { VISIT_MS } from '../rules/checkIns';
import { loadWorld, updateWorld } from '../store';
import { MINUTE_MS } from '../time';
import type { SimCheckIn } from '../types';
import { board as plainBoard, type Board } from './kit';

/** Ayesha's three friends, the one who came last first. */
const FRIENDS = [HIRA.id, OMAR_PAGE, HINA.id];

/** So many of them are at this café and let their friends see it; the others are nowhere. */
export async function friendsAt(cafeId: string, count: number): Promise<void> {
  await loadWorld();
  updateWorld((world) => {
    const now = worldNow(world);
    const theirs = FRIENDS.map((userId, i): SimCheckIn => {
      const at = now - (i + 1) * 10 * MINUTE_MS;
      return {
        id: `board-${userId}`,
        userId,
        cafeId,
        at: new Date(at).toISOString(),
        until: new Date(at + VISIT_MS).toISOString(),
        leftAt: i < count ? null : new Date(at).toISOString(),
        share: true,
      };
    });
    const mine = world.checkIns.checkIns.filter((c) => c.userId === AYESHA.id);
    return { checkIns: { checkIns: [...mine, ...theirs] } };
  });
}

/** Ayesha is checked in at this café; `share`: what she answered about her friends, null for not yet. */
export async function checkedIn(cafeId: string, share: boolean | null): Promise<void> {
  const id = '00000000-0000-4000-8000-000000000095';
  await simCheckIn.checkIn(cafeId, id);
  if (share !== null) await simCheckIn.share(id, share);
}

/** A board with nobody at a café until its set-up says so. */
export const board: typeof plainBoard = (label, setup, route): Board =>
  plainBoard(
    label,
    async () => {
      await friendsAt('', 0);
      await setup();
    },
    route,
  );
