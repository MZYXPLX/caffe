// One-time role links in the simulated world: invented codes, one for each thing that can happen.
// The community ones give the role for real; staff lists are fixed here, so the café ones only say so.
import { MARGIN_NOTES } from '../invented';
import type { LinkProblem, RoleLinkSource, RoleOffer } from '../types/roleLinks';
import { worldNow } from './counter';
import { hostGivesUp } from './rules/communities';
import { withPayments } from './rules/payments';
import { actOnWorld, loadWorld } from './store';
import type { World } from './types';

const WEEK_MS = 7 * 24 * 60 * 60_000;

type Link = Omit<RoleOffer, 'expiresAt'> | { problem: LinkProblem };

/** By code, as the preview page and the tap-through type them. */
export const SIM_LINKS = {
  organiser: 'K7P48QMX2RTN',
  owner: 'W3HT6JKB9VCD',
  used: 'USEDUSEDUSED',
  expired: 'GNEGNEGNEGNE',
} as const;

const LINKS: Record<string, Link> = {
  [SIM_LINKS.organiser]: {
    role: 'co-host',
    name: 'Mina Farooqi',
    place: { kind: 'community', id: MARGIN_NOTES, name: 'Margin Notes' },
  },
  [SIM_LINKS.owner]: {
    role: 'owner',
    name: 'Mina Farooqi',
    place: { kind: 'cafe', id: 'grove-coffee', name: 'Grove Coffee' },
  },
  [SIM_LINKS.used]: { problem: 'used' },
  [SIM_LINKS.expired]: { problem: 'expired' },
};

function answer(world: World, code: string) {
  const link = LINKS[code];
  if (!world.auth.session) return { ok: false as const, problem: 'signedOut' as const };
  if (!link || 'problem' in link) {
    return { ok: false as const, problem: link ? link.problem : ('wrong' as const) };
  }
  const expiresAt = new Date(worldNow(world) + WEEK_MS).toISOString();
  return { ok: true as const, offer: { ...link, expiresAt } };
}

export const simRoleLinks: RoleLinkSource = {
  look: async (code) => answer(await loadWorld(), code),
  accept: (code) =>
    actOnWorld((world) => {
      const got = answer(world, code);
      const userId = world.auth.session?.userId;
      if (!got.ok || !userId || got.offer.place.kind !== 'community') {
        return { patch: null, result: got };
      }
      const communityId = got.offer.place.id!;
      const { roles } = world.communities;
      if (roles.some((r) => r.userId === userId && r.communityId === communityId)) {
        return { patch: null, result: { ok: false as const, problem: 'already' as const } };
      }
      const role = got.offer.role === 'organiser' ? ('organiser' as const) : ('cohost' as const);
      const now = worldNow(world);
      // Whoever runs it takes no place at its events, so those they had go to somebody else.
      const { part, inbox } = hostGivesUp(
        { ...world.communities, roles: [...roles, { communityId, userId, role }] },
        world.inbox,
        communityId,
        userId,
        now,
      );
      return { patch: withPayments(world, { communities: part, inbox }, now), result: got };
    }),
};
