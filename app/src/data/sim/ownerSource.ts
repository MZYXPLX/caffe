// The café owner's reads and writes of the simulated world (page 14), for the data source.
import type { DataSource } from '../source';
import type { CounterCode, OwnerResult, OwnerSource } from '../ownerTypes';
import { worldNow } from './counter';
import {
  dressLooks,
  lookViewOf,
  manageCafeOf,
  ownedCafes,
  ownerReviewOne,
  ownerReviewsOf,
  reportAsOwner,
  saveLook,
  setReply,
} from './owner';
import { cafeById, placeOf, type View } from './read';
import { isOwnerAt, makeCounterCode, myOwnerPinIsSet, revokeCounterDevice } from './rules/counter';
import { actOnWorld, currentWorld, loadWorld } from './store';
import { groupShortCode } from '../../lib/shortCode';

async function view(): Promise<View> {
  const world = await loadWorld();
  return { world, now: worldNow(world), position: placeOf(world.place.location) };
}

const refused = (reason: string) => ({ ok: false as const, reason });

export const simOwner: OwnerSource = {
  async cafes() {
    const world = await loadWorld();
    const userId = world.auth.session?.userId ?? null;
    return userId ? ownedCafes(userId) : null;
  },
  manage: async (cafeId) => manageCafeOf(await view(), cafeId),
  reviews: async (cafeId, filter) => ownerReviewsOf(await view(), cafeId, filter),
  review: async (reviewId) => ownerReviewOne(await loadWorld(), reviewId),

  reply: (reviewId, text) =>
    actOnWorld<OwnerResult>((world) => {
      const done = setReply(world, reviewId, text, worldNow(world));
      return 'reason' in done
        ? { patch: null, result: refused(done.reason) }
        : { patch: done, result: { ok: true as const } };
    }),

  deleteReply: (reviewId) =>
    actOnWorld<OwnerResult>((world) => {
      const done = setReply(world, reviewId, null, worldNow(world));
      return 'reason' in done
        ? { patch: null, result: refused(done.reason) }
        : { patch: done, result: { ok: true as const } };
    }),

  report: (reviewId, reason, note) =>
    actOnWorld<OwnerResult>((world) => {
      const done = reportAsOwner(world, reviewId, reason, note, worldNow(world));
      return 'reason' in done
        ? { patch: null, result: refused(done.reason) }
        : { patch: { owner: done }, result: { ok: true as const } };
    }),

  look: async (cafeId) => lookViewOf(await view(), cafeId),

  saveLook: (cafeId, look) =>
    actOnWorld<OwnerResult<{ nextChangeAt: string }>>((world) => {
      const userId = world.auth.session?.userId ?? null;
      const done = saveLook(world, userId, cafeId, look, worldNow(world));
      return 'reason' in done
        ? { patch: null, result: refused(done.reason) }
        : {
            patch: { owner: done.part },
            result: { ok: true as const, nextChangeAt: done.nextChangeAt },
          };
    }),

  // In this world the answer to the request carries the perk (communitiesData().answerEvent).
  setEventPerk: async () => ({ ok: true }),

  counterCafes: () => simOwner.cafes(),
  async counter(cafeId) {
    const { counter, auth } = await loadWorld();
    const cafe = cafeById(cafeId);
    const me = auth.session?.userId ?? null;
    if (!cafe || me === null || !isOwnerAt(counter, me, cafeId)) return null;
    const phones = counter.devices
      .filter((d) => d.cafeId === cafeId && d.revokedAt === null)
      .map((d) => ({ id: d.id, since: d.createdAt, lastUsedAt: null }));
    return {
      cafeName: cafe.name,
      phones: phones.reverse(),
      myPinIsSet: myOwnerPinIsSet(counter, me, cafeId),
    };
  },
  makeCounterCode: (cafeId) =>
    actOnWorld<OwnerResult<CounterCode>>((world) => {
      const me = world.auth.session?.userId ?? null;
      const { counter, made } = makeCounterCode(world.counter, me, cafeId, worldNow(world));
      const { code, expiresAt } = made;
      return {
        patch: { counter },
        result: { ok: true, code: groupShortCode(code), expiresAt },
      };
    }),
  turnOffCounter: (phoneId) =>
    actOnWorld<OwnerResult>((world) => {
      const by = { userId: world.auth.session?.userId ?? null };
      const counter = revokeCounterDevice(world.counter, by, phoneId, worldNow(world));
      return { patch: { counter }, result: { ok: true } };
    }),
};

/**
 * The source with every café in what it reads wearing its saved look (14.8): reads build cafés
 * from the invented ones, so a saved look is put on here, once, for every screen and the map.
 */
export function withSavedLooks(source: DataSource): DataSource {
  const wrap = <T extends object>(part: T): T => {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(part)) {
      if (typeof value === 'function') {
        out[key] = (...args: unknown[]) => {
          const answer: unknown = (value as (...a: unknown[]) => unknown).apply(part, args);
          if (!(answer instanceof Promise)) return answer;
          return answer.then((got) => {
            const looks = currentWorld()?.owner.looks;
            return looks ? dressLooks(got, looks) : got;
          });
        };
      } else if (value && typeof value === 'object') {
        out[key] = wrap(value);
      } else out[key] = value;
    }
    return out as T;
  };
  return wrap(source);
}
