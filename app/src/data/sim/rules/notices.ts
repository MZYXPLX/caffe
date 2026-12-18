// What the app sends by the clock, what a person lets the phone show, and when 18.3 asks them.
// - Switches (7.3): punches, rewards, challenges, events and season updates. A switch that is off
//   stops the push; the list (7.8) still says what happened. Community alerts have their own
//   switches (12.9), and what a café or an organiser has to answer always comes.
// - 18.3: after the first punch or the first Going, once more after the first full card since,
//   then never again. After Show your name? (12.14) it waits for the next punch.
// - By the clock: an event tonight (3 hours before), a reward that ends in 7 days, the season
//   that ends in 2 days (9 am), and the season's result (9 am the morning after).
import { CITY, CITY_CAFES } from '../../invented';
import { clock, monthName } from '../../../lib/dates';
import type { NoticeSwitch, NoticeSwitches } from '../../profileTypes';
import { DAY_MS, dayStart, HOUR_MS, seasonKey } from '../time';
import type { InboxPart, NoticesPart, PushKind, SimNotices, World } from '../types';
import { goingIds, LOCK_BEFORE_MS } from './communities';
import { dueNotices, sendPush } from './inbox';
import { standingOf, XP_PER_DRINK } from './loyalty';

/** Notifications are kept this long (CLAUDE.md, Account and notifications). */
export const KEEP_NOTICES_MS = 30 * DAY_MS;
export const MAX_ASKS = 2;
/** The reminder for an event you are going to. */
export const REMIND_BEFORE_MS = 3 * HOUR_MS;
const MORNING_MS = 9 * HOUR_MS;

export const FIRST_SWITCHES: NoticeSwitches = {
  punches: true,
  rewards: true,
  challenges: true,
  events: true,
  season: false,
};

const FIRST: SimNotices = {
  switches: FIRST_SWITCHES,
  permission: 'unasked',
  asks: [],
  nameAskedAt: null,
};

export const noticesOf = (part: NoticesPart, userId: string): SimNotices =>
  part.people[userId] ?? FIRST;

export function setNotices(
  part: NoticesPart,
  userId: string,
  change: Partial<SimNotices>,
): NoticesPart {
  return { people: { ...part.people, [userId]: { ...noticesOf(part, userId), ...change } } };
}

/** The switch that lets a push through; null where none on 7.3 speaks for it. */
export const SWITCH_OF: Record<PushKind, NoticeSwitch | null> = {
  punch: 'punches',
  undone: 'punches',
  reward: 'rewards',
  expiring: 'rewards',
  redeemed: 'rewards',
  challenge: 'challenges',
  event: 'events',
  season: 'season',
  community: null,
  organiser: null,
  owner: null,
  review: null,
};

/** Whether the phone shows this person a push of this kind. */
export function lets(part: NoticesPart, userId: string, kind: PushKind): boolean {
  const { permission, switches } = noticesOf(part, userId);
  const which = SWITCH_OF[kind];
  return permission === 'on' && (which === null || switches[which]);
}

/**
 * Pushes held back by a switch or by the phone are never shown late: turning either on starts
 * from the next one.
 */
export function quietHeld(inbox: InboxPart, part: NoticesPart, userId: string): InboxPart {
  const held = (p: InboxPart['pushes'][number]) =>
    p.userId === userId && !p.bannered && !lets(part, userId, p.kind);
  if (!inbox.pushes.some(held)) return inbox;
  return { ...inbox, pushes: inbox.pushes.map((p) => (held(p) ? { ...p, bannered: true } : p)) };
}

/** Whether 18.3 should show to this person now. */
export function askDue(world: World, userId: string): boolean {
  const mine = noticesOf(world.notices, userId);
  if (mine.permission === 'on' || mine.asks.length >= MAX_ASKS) return false;
  if (mine.asks.length === 1) {
    const asked = Date.parse(mine.asks[0]!);
    return world.loyalty.rewards.some(
      (r) => r.userId === userId && !r.voidedAt && Date.parse(r.earnedAt) > asked,
    );
  }
  const after = mine.nameAskedAt === null ? -Infinity : Date.parse(mine.nameAskedAt);
  const punched = world.loyalty.visits.some(
    (v) => v.userId === userId && !v.undoneAt && v.drinks > 0 && Date.parse(v.at) > after,
  );
  if (punched) return true;
  return (
    mine.nameAskedAt === null &&
    // With the name question still to come, or on screen, this one waits.
    userId in world.communities.nameAnswer &&
    world.communities.rsvps.some((r) => r.userId === userId && r.status === 'going')
  );
}

/** The last moment of the month `ms` is in, and the first of it. */
const monthStart = (ms: number, add = 0) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth() + add, 1).getTime();
};

const sent = (inbox: InboxPart, userId: string, about: string) =>
  inbox.pushes.some((p) => p.userId === userId && p.about === about);

function eventReminders(inbox: InboxPart, world: World, now: number): InboxPart {
  let next = inbox;
  for (const event of world.communities.events) {
    const starts = Date.parse(event.startsAt);
    const due = starts - REMIND_BEFORE_MS;
    if (event.status !== 'confirmed' || now < due || now >= starts) continue;
    const community = world.communities.communities.find((c) => c.id === event.communityId);
    const cafe = CITY_CAFES.find((c) => c.id === event.cafeId);
    const about = `remind:${event.id}:${event.startsAt}`;
    for (const userId of goingIds(world.communities, event.id, due)) {
      if (sent(next, userId, about)) continue;
      next = sendPush(
        next,
        {
          userId,
          kind: 'event',
          title: `${community?.name ?? event.title} at ${cafe?.name ?? 'the café'}, ${clock(new Date(starts))}`,
          body: 'Show your code at the counter.',
          link: `/communities/event/${event.id}`,
          about,
        },
        due,
      );
    }
  }
  return next;
}

/** "You are 30 XP behind #46. 4 coffees at partner cafés would move you up." */
export function behindText(standing: {
  rank: number;
  ahead: { rank: number; xp: number } | null;
}): string {
  if (!standing.ahead) return 'You are #1. Hold on to it.';
  const { rank, xp } = standing.ahead;
  // Ties stay with whoever was there first, so it takes one more than the gap.
  const coffees = Math.ceil((xp + 1) / XP_PER_DRINK);
  return `You are ${xp} XP behind #${rank}. ${coffees} ${
    coffees === 1 ? 'coffee' : 'coffees'
  } at partner cafés would move you up.`;
}

function seasonNotices(inbox: InboxPart, world: World, now: number): InboxPart {
  const began = Date.parse(world.communities.startedAt);
  const players = [...new Set(world.loyalty.xp.map((row) => row.userId))].filter((id) =>
    world.auth.accounts.some((a) => a.id === id),
  );
  let next = inbox;
  const push = (userId: string, about: string, at: number, title: string, body: string) => {
    if (sent(next, userId, about)) return;
    next = sendPush(
      next,
      { userId, kind: 'season', title, body, link: '/leaderboard', about },
      at,
    );
  };

  const ends = monthStart(now, 1);
  // Two days before the last day, at 9 am.
  const endingDue = dayStart(ends - 3 * DAY_MS) + MORNING_MS;
  if (now >= endingDue && endingDue >= began) {
    const month = monthName(new Date(now));
    for (const userId of players) {
      const standing = standingOf(world.loyalty, userId, CITY, now);
      if (!standing) continue;
      push(
        userId,
        `ending:${seasonKey(CITY, now)}`,
        endingDue,
        `${month} season ends in 2 days`,
        behindText(standing),
      );
    }
  }

  const began0 = monthStart(now);
  const doneDue = began0 + MORNING_MS;
  if (now >= doneDue && doneDue >= began) {
    const last = began0 - 1;
    const month = monthName(new Date(last));
    for (const userId of players) {
      const standing = standingOf(world.loyalty, userId, CITY, last);
      if (!standing) continue;
      push(
        userId,
        `done:${seasonKey(CITY, last)}`,
        doneDue,
        `${month} is done. You finished #${standing.rank}`,
        `${standing.xp.toLocaleString('en-GB')} XP this season. A new season has started.`,
      );
    }
  }
  return next;
}

/** Everything that fell due by `now`, each thing once. The same inbox when nothing did. */
export function dueByClock(world: World, now: number, inbox: InboxPart = world.inbox): InboxPart {
  const next = dueNotices(inbox, world.loyalty, now);
  return seasonNotices(eventReminders(next, world, now), world, now);
}

/** The reminder comes as the time and café lock, so it can never be out of date. */
export const REMINDER_IS_AT_LOCK = REMIND_BEFORE_MS === LOCK_BEFORE_MS;
