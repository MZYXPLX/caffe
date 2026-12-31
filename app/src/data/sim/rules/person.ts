// What a person lets the phone show, when 18.3 asks them, and what deleting an account takes. Pure.
// - Switches (7.3): one that is off stops the push; the list (7.8) still says what happened.
//   Community alerts have their own switches (12.9), and an answer to a review always comes.
// - 18.3: after the first punch or the first Going, once more after the first full card since, then
//   never again.
// - Deleting (7.5): cards, rewards, XP, reviews and places at events go with the account. A place
//   given up goes to the waitlist.
import { providerName } from '../../../lib/signInProblem';
import { BRANDS, CITY, CITY_CAFES, PAGE_PROMPTS, STAFF } from '../../invented';
import type { AccountLosses, NoticeSwitch, NoticeSwitches } from '../../types/account';
import { seasonKey } from '../time';
import type { InboxPart, PersonPart, PushKind, SimPerson, SimPush, World } from '../types';
import { signInsOf } from './auth';
import { cancelRsvp } from './communities';
import { seasonBoard } from './loyalty';
import { forgetHangouts } from './hangouts';
import { forgetPages, pageOf } from './pages';
import { forgetVerification } from './verification';

export const MAX_ASKS = 2;

export const FIRST_SWITCHES: NoticeSwitches = {
  punches: true,
  rewards: true,
  challenges: true,
  events: true,
  hangouts: true,
  friend_hangouts: true,
  season: false,
};

export const FIRST_PERSON: SimPerson = {
  photo: null,
  switches: FIRST_SWITCHES,
  permission: 'unasked',
  asks: [],
};

/** A switch that is newer than the saved world is as it starts. */
export function personOf(part: PersonPart, userId: string): SimPerson {
  const mine = part.people[userId];
  return mine ? { ...mine, switches: { ...FIRST_SWITCHES, ...mine.switches } } : FIRST_PERSON;
}

export function changePerson(
  part: PersonPart,
  userId: string,
  change: Partial<SimPerson>,
): PersonPart {
  return { people: { ...part.people, [userId]: { ...personOf(part, userId), ...change } } };
}

/** The switch that lets a push through; null where none on 7.3 speaks for it. */
export const SWITCH_OF: Record<PushKind, NoticeSwitch | null> = {
  punch: 'punches',
  undone: 'punches',
  reward: 'rewards',
  expiring: 'rewards',
  redeemed: 'rewards',
  // It comes once, to somebody who asked.
  card_here: null,
  challenge: 'challenges',
  event: 'events',
  walk_in: null,
  payment: null,
  hosting: null,
  scan_now: null,
  not_scanned: null,
  season: 'season',
  community: null,
  review: null,
  hangout: 'hangouts',
  friend_hangout: 'friend_hangouts',
};

/** Whether the phone shows this person a push of this kind. */
export function lets(part: PersonPart, userId: string, kind: PushKind): boolean {
  const { permission, switches } = personOf(part, userId);
  const which = SWITCH_OF[kind];
  // A full card is news about punches and about a reward: either switch lets it through.
  const either = kind === 'reward' && switches.punches;
  return permission === 'on' && (which === null || switches[which] || either);
}

/** Pushes held back are never shown late: turning them on again starts from the next one. */
export function quietHeld(inbox: InboxPart, part: PersonPart, userId: string): InboxPart {
  const held = (p: SimPush) =>
    p.userId === userId && !p.bannered && !p.waits && !lets(part, userId, p.kind);
  if (!inbox.pushes.some(held)) return inbox;
  return { ...inbox, pushes: inbox.pushes.map((p) => (held(p) ? { ...p, bannered: true } : p)) };
}

/** Whether 18.3 should show to this person now. */
export function askDue(world: World, userId: string): boolean {
  const mine = personOf(world.person, userId);
  if (mine.permission === 'on' || mine.asks.length >= MAX_ASKS) return false;
  const [first] = mine.asks;
  if (first !== undefined) {
    return world.loyalty.rewards.some(
      (r) => r.userId === userId && !r.voidedAt && Date.parse(r.earnedAt) > Date.parse(first),
    );
  }
  // The first Going, and no later one: at the first the app may have asked "Show your name?" (12.14)
  // instead, and then this waits for the next punch.
  const said = world.communities.rsvps.filter(
    (r) => r.userId === userId && ['going', 'held', 'cancelled'].includes(r.status),
  );
  return (
    world.loyalty.visits.some((v) => v.userId === userId && !v.undoneAt && v.drinks > 0) ||
    (said.length === 1 && said[0]!.status !== 'cancelled' && !said[0]!.again)
  );
}

const cafeName = (id: string) => CITY_CAFES.find((c) => c.id === id)?.name ?? 'your café';

/** The café or community that would be left with nobody to run it. */
function blockedBy(world: World, userId: string): AccountLosses['blockedBy'] {
  const owners = STAFF.filter((s) => s.role === 'owner' && !s.left);
  for (const mine of owners.filter((s) => s.userId === userId)) {
    const cafes = BRANDS.find((b) => b.cafeIds.includes(mine.cafeId))?.cafeIds ?? [mine.cafeId];
    if (!owners.some((s) => s.userId !== userId && cafes.includes(s.cafeId))) {
      return { kind: 'cafe', name: cafeName(mine.cafeId) };
    }
  }
  const { roles, communities } = world.communities;
  for (const role of roles.filter((r) => r.userId === userId)) {
    if (roles.filter((r) => r.communityId === role.communityId).length > 1) continue;
    const name = communities.find((c) => c.id === role.communityId)?.name;
    if (name) return { kind: 'community', name };
  }
  return null;
}

/** Their places at events that have not started, waitlists and requests included. */
const placesAhead = (world: World, userId: string, now: number) =>
  world.communities.rsvps.filter(
    (r) =>
      r.userId === userId &&
      ['going', 'held', 'waitlist', 'pending'].includes(r.status) &&
      world.communities.events.some(
        (e) => e.id === r.eventId && e.status === 'confirmed' && Date.parse(e.startsAt) > now,
      ),
  );

export function lossesOf(world: World, userId: string, now: number): AccountLosses | null {
  const account = world.auth.accounts.find((a) => a.id === userId);
  if (!account) return null;
  const cards = world.loyalty.cards.filter((c) => c.userId === userId);
  const ready = world.loyalty.rewards.filter(
    (r) => r.userId === userId && !r.redeemedAt && !r.voidedAt && Date.parse(r.expiresAt) > now,
  );
  const places = [...new Set(ready.map((r) => cafeName(r.cafeId)))];
  const xp = seasonBoard(world.loyalty, seasonKey(CITY, now)).find((t) => t.userId === userId)?.xp;
  return {
    cards: cards.length,
    punches: cards.reduce((sum, c) => sum + c.punches, 0),
    rewards: { count: ready.length, cafe: places.length === 1 ? places[0]! : null },
    xp: xp ?? 0,
    ranked: (xp ?? 0) > 0 && !account.hiddenFromBoards,
    communities: world.communities.memberships.filter(
      (m) => m.userId === userId && m.kind === 'member',
    ).length,
    reviews: world.reviews.reviews.filter((r) => r.authorId === userId).length,
    events: placesAhead(world, userId, now).filter((r) => r.status === 'going').length,
    blockedBy: blockedBy(world, userId),
  };
}

const without = <T>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

/** Everything the account held, gone, and every phone signed out. */
export function deletePerson(world: World, userId: string, now: number): Partial<World> {
  const account = world.auth.accounts.find((a) => a.id === userId);
  if (!account) return {};
  const theirs = (row: { userId: string }) => row.userId === userId;
  const others = <T extends { userId: string }>(rows: T[]) => rows.filter((row) => !theirs(row));

  let part = world.communities;
  let inbox = world.inbox;
  for (const place of placesAhead(world, userId, now)) {
    const done = cancelRsvp(part, inbox, place.eventId, userId, now);
    part = done.part;
    inbox = done.inbox ?? inbox;
  }
  const { auth, loyalty, reviews } = world;
  return {
    auth: {
      ...auth,
      accounts: auth.accounts.filter((a) => a.id !== userId),
      devices: others(auth.devices),
      codes: auth.codes.filter((c) => c.phone !== account.phone),
      session: auth.session?.userId === userId ? null : auth.session,
    },
    loyalty: {
      ...loyalty,
      visits: others(loyalty.visits),
      cards: others(loyalty.cards),
      rewards: others(loyalty.rewards),
      xp: others(loyalty.xp),
      flags: others(loyalty.flags),
      invites: loyalty.invites.filter((i) => i.phone !== account.phone),
      seasonVisits: others(loyalty.seasonVisits ?? []),
    },
    reviews: {
      ...reviews,
      reviews: reviews.reviews.filter((r) => r.authorId !== userId),
      hiddenAuthors: without(reviews.hiddenAuthors, userId),
      hiddenReviews: without(reviews.hiddenReviews, userId),
    },
    // Attendance stays as a count for the community, with nobody's name behind it.
    communities: {
      ...part,
      memberships: others(part.memberships),
      roles: others(part.roles),
      rsvps: others(part.rsvps),
      nameAnswer: without(part.nameAnswer, userId),
      welcome: without(part.welcome, userId),
    },
    inbox: {
      ...inbox,
      pushes: others(inbox.pushes),
      messages: inbox.messages.filter((m) => m.to !== account.phone),
    },
    person: { people: without(world.person.people, userId) },
    pages: forgetPages(world.pages, userId),
    hangouts: forgetHangouts(world, userId, now),
    verification: forgetVerification(world.verification, userId),
  };
}

/** Everything held about a person, as readable text (Export my data). */
export function exportText(world: World, userId: string, now: number): string | null {
  const account = world.auth.accounts.find((a) => a.id === userId);
  const held = lossesOf(world, userId, now);
  if (!account || !held) return null;
  const line = (label: string, value: string | number) => `${label}: ${value}`;
  const day = (at: string) => at.slice(0, 10);
  const brand = (id: string) => BRANDS.find((b) => b.id === id)?.name ?? id;
  return [
    'Your Commotion data',
    line('Name', account.name ?? 'none'),
    ...signInsOf(account).map((m) => line(`${providerName[m.provider]} account`, m.email ?? 'yes')),
    ...(account.phone ? [line('Mobile number', account.phone)] : []),
    line('Home neighbourhood', account.area),
    line('XP this season', held.xp),
    '',
    'Punch cards',
    ...world.loyalty.cards
      .filter((c) => c.userId === userId)
      .map((c) => `${brand(c.brandId)}: ${c.punches}, since ${day(c.joinedAt)}`),
    '',
    'Visits',
    ...world.loyalty.visits
      .filter((v) => v.userId === userId)
      .map((v) => `${day(v.at)}, ${cafeName(v.cafeId)}, drinks: ${v.drinks}`),
    '',
    'Reviews',
    ...world.reviews.reviews
      .filter((r) => r.authorId === userId)
      .map((r) => `${day(r.at)}, ${cafeName(r.cafeId)}`),
    '',
    'Your page',
    ...pageOf(world.pages, userId)
      .prompts.filter((p) => !p.gone)
      .map((p) => `${PAGE_PROMPTS.find((one) => one.key === p.key)?.prompt ?? p.key}: ${p.answer}`),
    line('Photos', pageOf(world.pages, userId).photos.filter((p) => !p.gone).length),
  ].join('\n');
}
