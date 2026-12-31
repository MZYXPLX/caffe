// "Check in" and friends at a café, as the server has them (docs/contracts/check-in.md). Pure.
// - One check-in at a time, for two hours; one elsewhere ends it. No punch, no XP, no notice.
// - The same call again gives the same check-in, and still being here is no new one.
// - Five cafés a day, and twenty check-ins.
// - Friends see it after a yes, while it is on and while they are friends. After a "Not now" they see it
//   while the person's hangout is on there, and no longer; one for women only verified women see.
// - While that hangout is on, checking in elsewhere asks first, for it ends the hangout.
import type { CheckIn, CheckInCafe, CheckInRefusal, FriendAtCafe } from '../../types/checkIn';
import { CITY_CAFES, HIRA, OMAR_PAGE } from '../../invented';
import { DAY_MS, dayStart, HOUR_MS, MINUTE_MS } from '../time';
import type { CheckInsPart, SimCheckIn, World } from '../types';
import { friendsOf } from './friends';
import { isWoman, ownNowOf } from './hangoutTie';
import { apart } from './pages';

export const VISIT_MS = 2 * HOUR_MS;
export const CAFES_A_DAY = 5;
export const TIMES_A_DAY = 20;
export const KEPT_MS = 30 * DAY_MS;

const iso = (ms: number) => new Date(ms).toISOString();

const isOn = (c: SimCheckIn, now: number) => c.leftAt === null && Date.parse(c.until) > now;

function cafeOf(cafeId: string): CheckInCafe | null {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  return cafe ? { id: cafe.id, name: cafe.name, area: cafe.area } : null;
}

/** The hangout that was started from this check-in, while it is on. */
function hangoutOf(world: World, c: SimCheckIn, now: number): CheckIn['hangout'] {
  const h = ownNowOf(world, c.userId, now);
  if (!h || h.now?.checkInId !== c.id) return null;
  const waiting = h.waiting.filter((id) => !apart(world, c.userId, id)).length;
  return { id: h.id, title: h.title, waiting };
}

const itemOf = (world: World, c: SimCheckIn, now: number): CheckIn => ({
  id: c.id,
  cafe: cafeOf(c.cafeId)!,
  at: c.at,
  until: c.until,
  share: c.share,
  on: isOn(c, now),
  hangout: isOn(c, now) ? hangoutOf(world, c, now) : null,
});

const nowOf = (part: CheckInsPart, userId: string, now: number): SimCheckIn | undefined =>
  part.checkIns.find((c) => c.userId === userId && isOn(c, now));

/** The check-in with this id, while they are in it. */
export function inCheckIn(part: CheckInsPart, userId: string, id: string, now: number) {
  const mine = nowOf(part, userId, now);
  return mine?.id === id ? mine : null;
}
/** A hangout started from it moves its end to its own. */
export const lastsUntil = (part: CheckInsPart, id: string, until: string): CheckInsPart => ({
  checkIns: part.checkIns.map((c) => (c.id === id ? { ...c, until } : c)),
});

export function checkInOf(world: World, me: string, now: number): CheckIn | null {
  const mine = nowOf(world.checkIns, me, now);
  return mine ? itemOf(world, mine, now) : null;
}

type Done =
  | { part: CheckInsPart; result: { ok: true; checkIn: CheckIn } }
  | { part: null; result: { ok: false; reason: CheckInRefusal; hangoutId?: string } };
const refuse = (reason: CheckInRefusal, hangoutId?: string): Done => ({
  part: null,
  result: { ok: false, reason, ...(hangoutId ? { hangoutId } : {}) },
});
const done = (world: World, part: CheckInsPart, c: SimCheckIn, now: number): Done => ({
  part,
  result: { ok: true, checkIn: itemOf(world, c, now) },
});

/** Everything of this person's ends now. */
const ended = (part: CheckInsPart, me: string, now: number, only?: string): CheckInsPart => ({
  checkIns: part.checkIns.map((c) =>
    c.userId === me && isOn(c, now) && (only === undefined || c.id === only)
      ? { ...c, leftAt: iso(now) }
      : c,
  ),
});

/** `endHangout`: they know that their hangout ends. Whoever calls this ends it (`endOwnNow`). */
export function checkIn(
  world: World,
  me: string,
  cafeId: string,
  id: string,
  now: number,
  endHangout = false,
): Done {
  const part = world.checkIns;
  const again = part.checkIns.find((c) => c.userId === me && c.id === id);
  if (again) return again.cafeId === cafeId ? done(world, part, again, now) : refuse('not_found');
  if (world.chats.suspended[me]) return refuse('suspended');
  if (!cafeOf(cafeId)) return refuse('not_found');
  const here = nowOf(part, me, now);
  if (here?.cafeId === cafeId) return done(world, part, here, now);

  const today = part.checkIns.filter(
    (c) => c.userId === me && Date.parse(c.at) >= dayStart(now) && Date.parse(c.at) <= now,
  );
  const others = new Set(today.map((c) => c.cafeId).filter((other) => other !== cafeId));
  if (others.size >= CAFES_A_DAY) return refuse('day_limit');
  if (today.length >= TIMES_A_DAY) return refuse('too_often');
  const own = ownNowOf(world, me, now);
  if (own && !endHangout) return refuse('hangout_on', own.id);

  const made: SimCheckIn = {
    id,
    userId: me,
    cafeId,
    at: iso(now),
    until: iso(now + VISIT_MS),
    leftAt: null,
    share: null,
  };
  const kept = ended(part, me, now).checkIns.filter((c) => Date.parse(c.at) >= now - KEPT_MS);
  return done(world, { checkIns: [...kept, made] }, made, now);
}

/** A no is always taken. One that is over stays as it was. */
export function shareCheckIn(
  world: World,
  me: string,
  id: string,
  share: boolean,
  now: number,
): Done {
  const part = world.checkIns;
  const mine = part.checkIns.find((c) => c.userId === me && c.id === id);
  if (!mine) return refuse('not_found');
  if (!isOn(mine, now)) return share ? refuse('over') : done(world, part, mine, now);
  if (share && world.chats.suspended[me]) return refuse('suspended');
  const next = { ...mine, share };
  return done(world, { checkIns: part.checkIns.map((c) => (c === mine ? next : c)) }, next, now);
}

export const leaveCafe = (part: CheckInsPart, me: string, id: string, now: number): CheckInsPart =>
  ended(part, me, now, id);

/**
 * Invented friends who are at a café whenever somebody looks, from these minutes past every second
 * hour: Omar at the café without a punch card, Hira at Grove. Whoever has checked in on this phone is
 * where they said, for that is also how it is seen from the other side.
 */
const REGULARS = [
  { userId: OMAR_PAGE, cafeId: 'fernhouse', from: 20 * MINUTE_MS },
  { userId: HIRA.id, cafeId: 'grove-coffee', from: 75 * MINUTE_MS },
];

function whereIs(world: World, me: string, userId: string, now: number) {
  if (world.checkIns.checkIns.some((c) => c.userId === userId)) {
    const theirs = nowOf(world.checkIns, userId, now);
    if (!theirs) return null;
    const h = ownNowOf(world, userId, now);
    const sees = h && !apart(world, me, userId) && (!h.womenOnly || isWoman(world, me));
    if (h?.now && sees) return { cafeId: theirs.cafeId, until: h.now.until };
    // Else the two hours and no more: a longer end would say that there is a hangout.
    const until = Math.min(Date.parse(theirs.until), Date.parse(theirs.at) + VISIT_MS);
    return theirs.share && until > now ? { cafeId: theirs.cafeId, until: iso(until) } : null;
  }
  const regular = REGULARS.find((r) => r.userId === userId);
  if (!regular) return null;
  const visits = Math.floor((now - regular.from) / VISIT_MS) + 1;
  return { cafeId: regular.cafeId, until: iso(regular.from + visits * VISIT_MS) };
}

/** By first name. */
export function friendsAtCafesOf(world: World, me: string, now: number): FriendAtCafe[] {
  if (world.chats.suspended[me]) return [];
  return friendsOf(world, me).flatMap(({ id, name, initials, photo }) => {
    const there = world.chats.suspended[id] ? null : whereIs(world, me, id, now);
    const cafe = there && cafeOf(there.cafeId);
    return cafe ? [{ person: { id, name, initials, photo }, cafe, until: there.until }] : [];
  });
}

/** The latest check-in at this café in the last 30 days: at one without a punch card it is the visit. */
export function lastCheckInAt(
  world: World,
  userId: string,
  cafeId: string,
  now: number,
): string | null {
  const here = world.checkIns.checkIns.filter(
    (c) =>
      c.userId === userId &&
      c.cafeId === cafeId &&
      Date.parse(c.at) >= now - KEPT_MS &&
      Date.parse(c.at) <= now,
  );
  return here.reduce<string | null>(
    (last, { at }) => (!last || Date.parse(at) > Date.parse(last) ? at : last),
    null,
  );
}
