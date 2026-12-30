// Sign-in and Home (pages 6 and 7).
import { distanceMetres } from '../../../lib/cafe';
import { dayMonth } from '../../../lib/dates';
import { CITY, endOfMonth, rewardTextOf, SUGGESTION } from '../../invented';
import type { ChallengeSuggestion, CounterInvite, Home, ReadyReward } from '../../types';
import { friendsOf } from '../rules/friends';
import { brandById, cardOf, readyRewardsOf, standingOf } from '../rules/loyalty';
import { challengesFor, challengesUnderWay, homeChallengeOf } from './challenges';
import type { World } from '../types';
import { homeEventOf } from './communities';
import {
  View,
  asCafe,
  brandCafes,
  cafeById,
  cardVisits,
  cityOf,
  heldCards,
  punchCardAt,
  sessionAccount,
} from './view';

/** First name and initials; a new account has no name yet. */
function nameParts(name: string | null): { firstName: string; initials: string } {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    firstName: words[0] ?? '',
    initials: words
      .slice(0, 2)
      .map((word) => word[0]!.toUpperCase())
      .join(''),
  };
}

/**
 * The challenge to start (7.2). The board's names two cafés; on launch day it is the one running,
 * with when it ends, as the server's is, or none.
 */
function suggestionOf(world: World, userId: string, now: number): ChallengeSuggestion | null {
  if (!world.loyalty.challenges) return SUGGESTION;
  const c = challengesFor(world, userId, now).find((one) => !one.completedAt);
  return c
    ? { id: c.id, title: c.title, note: `Ends ${dayMonth(new Date(c.endsAt))}`, xp: c.xp }
    : null;
}

/** Everything Home shows (canvas 2 and 2b); null when nobody is signed in. */
export function homeOf(view: View): Home | null {
  const { world, now, position } = view;
  const account = sessionAccount(world);
  if (!account) return null;
  const userId = account.id;
  const city = cityOf(view);
  const walkTo = (cafeId: string) => city.cafes.find((c) => c.id === cafeId)?.walkMinutes ?? null;

  const held = heldCards(world, userId).flatMap(({ card, brand }) => {
    const ready = readyRewardsOf(world.loyalty, userId, brand.id, now);
    const visits = cardVisits(world, userId, brand.id);
    if (visits.length === 0 && ready.length === 0) return [];
    const nearest = brandCafes(brand, position)[0];
    if (!nearest) return [];
    const last = Date.parse(visits.at(-1)?.at ?? card.joinedAt);
    return [
      { card, brand, ready, nearest, last, face: punchCardAt(nearest, brand, card, ready.length) },
    ];
  });
  // Nearest first where the customer is known; otherwise the card punched last first.
  held.sort((a, b) =>
    position
      ? distanceMetres(position, a.nearest) - distanceMetres(position, b.nearest)
      : b.last - a.last,
  );

  let nearby: Home['nearby'] = null;
  if (position) {
    const closest = [...city.cafes].sort(
      (a, b) => distanceMetres(position, a) - distanceMetres(position, b),
    )[0];
    if (closest) {
      const there = held.find((h) => h.brand.cafeIds.includes(closest.id));
      nearby = {
        cafe: asCafe(closest),
        distanceMetres: Math.round(distanceMetres(position, closest)),
        card: there ? punchCardAt(closest, there.brand, there.card, there.ready.length) : null,
        place: { lat: closest.lat, lon: closest.lon },
        walkMinutes: walkTo(closest.id),
      };
    }
  }

  const rewards: ReadyReward[] = held.flatMap(({ brand, ready, nearest }) =>
    ready.map((reward) => ({
      id: reward.id,
      cafe: asCafe(nearest),
      place: { lat: nearest.lat, lon: nearest.lon },
      item: reward.item,
      walkMinutes: walkTo(nearest.id),
    })),
  );

  const event = homeEventOf(world, userId, now);

  // How far off the very first reward is, until one has been earned.
  const everRewarded = world.loyalty.rewards.some(
    (r) => r.userId === userId && r.voidedAt === null,
  );
  const closestToReward = [...held].sort(
    (a, b) => a.brand.slots - a.card.punches - (b.brand.slots - b.card.punches),
  )[0];

  const today = new Date(now);
  const challenge = homeChallengeOf(world, userId, now);
  return {
    customer: {
      ...nameParts(account.name),
      area: account.area,
      newNotifications: world.inbox.pushes.filter((p) => p.userId === userId && !p.readAt).length,
    },
    nearby,
    rewards,
    event,
    cards: held.map((h) => h.face),
    newOnes:
      held.length === 0 &&
      event === null &&
      friendsOf(world, userId).length === 0 &&
      !world.loyalty.visits.some((v) => v.userId === userId && v.undoneAt === null) &&
      !world.checkIns.checkIns.some((c) => c.userId === userId),
    firstReward:
      !everRewarded && closestToReward
        ? {
            cafeName: closestToReward.nearest.name,
            punchesAway: closestToReward.brand.slots - closestToReward.card.punches,
          }
        : null,
    challenge,
    challengeCount: challengesUnderWay(world, userId, now),
    suggestion: challenge ? null : suggestionOf(world, userId, now),
    season: {
      city: CITY,
      endsAt: endOfMonth(today),
      checkedIn: world.loyalty.visits.some((v) => v.userId === userId && v.undoneAt === null),
      standing: standingOf(world.loyalty, userId, CITY, now),
    },
  };
}

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export function counterInviteOf(world: World, inviteId: string): CounterInvite | null {
  const invite = world.loyalty.invites.find((i) => i.id === inviteId);
  const visit = invite && world.loyalty.visits.find((v) => v.id === invite.visitId);
  if (!visit || visit.undoneAt) return null;
  const brand = brandById(visit.brandId);
  const cafe = cafeById(visit.cafeId);
  const card = cardOf(world.loyalty, visit.userId, visit.brandId);
  if (!brand || !cafe || !card) return null;
  return {
    id: inviteId,
    card: {
      cafe: asCafe(cafe),
      slots: brand.slots,
      punches: card.punches,
      rewardText: rewardTextOf(brand),
      joinedAt: card.joinedAt,
    },
    xpEarned: world.loyalty.xp
      .filter((row) => row.visitId === visit.id && row.source !== 'undo')
      .reduce((sum, row) => sum + row.delta, 0),
  };
}
