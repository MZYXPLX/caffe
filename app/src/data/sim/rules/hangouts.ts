// The hangouts, as the server has them (docs/contracts/hangouts.md). Pure.
// - Verified people only. A women-only one is there for verified women alone: for anybody else it does
//   not exist.
// - The place goes to the starter and to who they accepted, in one function (`placeFor`).
// - One to come of your own, 2 to 8 people, up to 14 days ahead. Declined people cannot ask again.
// - The chat is made with the hangout; people are in it while they are going.
import {
  HANGOUT_LIMITS,
  type Hangout,
  type HangoutAnswer,
  type HangoutButton,
  type HangoutChanges,
  type HangoutDraft,
  type HangoutPage,
  type HangoutPerson,
  type HangoutPlace,
  type HangoutRefusal,
  type HangoutRequests,
  type HangoutsTab,
  type HangoutStatus,
  type MyPlace,
  type PlaceDraft,
} from '../../types/hangouts';
import { CITY } from '../../invented';
import { cafeById } from '../read/view';
import { dayKey } from '../time';
import type { InboxPart, SimChat, SimHangout, SimHangoutPlace, World } from '../types';
import { tagOf } from './friends';
import { endOf } from './hangoutTie';
import { sendPush } from './inbox';
import { newChat } from './chats';
import { accessOf, apart, factsOf, hasContact } from './pages';
import { isVerified, verificationOf } from './verification';

type Patch = Pick<World, 'hangouts' | 'chats' | 'inbox'>;
export type HangoutAct<T> = { patch: Partial<Patch> | null; result: HangoutAnswer<T> };
const refuse = <T>(reason: HangoutRefusal, hangoutId?: string): HangoutAct<T> => ({
  patch: null,
  result: { ok: false, reason, ...(hangoutId ? { hangoutId } : {}) },
});

const iso = (ms: number) => new Date(ms).toISOString();
export const hangoutById = (world: World, id: string) =>
  world.hangouts.hangouts.find((h) => h.id === id);
const isWoman = (world: World, id: string) =>
  isVerified(world.verification, id) && verificationOf(world.verification, id).saysWoman === true;

export function statusOf(h: SimHangout, now: number): HangoutStatus {
  if (h.cancelledAt) return 'cancelled';
  if (now < Date.parse(h.startsAt)) return 'coming';
  return now < endOf(h) ? 'on' : 'over';
}

const placeIn = (h: SimHangout, id: string): MyPlace => {
  if (h.by === id) return 'starter';
  if (h.guests.includes(id)) return 'going';
  if (h.waiting.includes(id)) return 'asked';
  return h.declined.includes(id) ? 'declined' : 'none';
};
const isIn = (h: SimHangout, id: string) => h.by === id || h.guests.includes(id);
const room = (h: SimHangout) => Math.max(0, h.people - h.guests.length);

/** What this person gets of it; null: the same as for one that does not exist. */
function accessTo(world: World, me: string, h: SimHangout): 'all' | 'locked' | null {
  if (isIn(h, me)) return 'all';
  if (apart(world, me, h.by) || world.chats.suspended[me]) return null;
  if (h.womenOnly && !isWoman(world, me)) return null;
  return isVerified(world.verification, me) ? 'all' : 'locked';
}

/** The only way to the place. */
function placeFor(h: SimHangout, me: string, now: number): HangoutPlace | null {
  const status = statusOf(h, now);
  if (!isIn(h, me) || status === 'cancelled' || (status === 'over' && h.by !== me)) return null;
  if (h.place.kind === 'elsewhere') return { kind: 'elsewhere', name: h.place.name };
  const cafe = cafeById(h.place.cafeId);
  if (!cafe) return null;
  const { id, name, area, city, lat, lon } = cafe;
  return { kind: 'cafe', cafe: { id, name, area, city, address: '', lat, lon } };
}

const areaOf = (place: SimHangoutPlace) =>
  place.kind === 'elsewhere' ? place.area : (cafeById(place.cafeId)?.area ?? null);

export function personIn(world: World, id: string, now: number): HangoutPerson | null {
  const tag = tagOf(world, id);
  const facts = tag && factsOf(world, id, now);
  return facts ? { ...tag, since: facts.since, communities: facts.communities } : null;
}
const peopleIn = (world: World, ids: string[], now: number) =>
  ids.flatMap((id) => personIn(world, id, now) ?? []);

function buttonFor(h: SimHangout, me: string, now: number, locked: boolean): HangoutButton | null {
  const mine = placeIn(h, me);
  const status = statusOf(h, now);
  if (mine === 'starter' || mine === 'declined') return null;
  if (status === 'cancelled') return 'cancelled';
  if (status === 'over') return 'over';
  if (mine === 'going') return 'youAreGoing';
  if (status === 'on') return 'over';
  if (mine === 'asked') return 'requestSent';
  if (locked) return 'verify';
  return room(h) > 0 ? 'ask' : 'full';
}

function hangoutFor(world: World, me: string, h: SimHangout, now: number): Hangout | null {
  const access = accessTo(world, me, h);
  if (!access) return null;
  const locked = access === 'locked';
  const mine = placeIn(h, me);
  const status = statusOf(h, now);
  return {
    id: h.id,
    title: h.title,
    locked,
    status,
    day: dayKey(Date.parse(h.startsAt)),
    area: areaOf(h.place),
    city: CITY,
    startsAt: locked ? null : h.startsAt,
    womenOnly: locked ? false : h.womenOnly,
    people: locked ? null : h.people,
    going: locked ? null : h.guests.length,
    placesLeft: locked ? null : room(h),
    starter: locked || (status !== 'coming' && !isIn(h, me)) ? null : personIn(world, h.by, now),
    mine,
    waiting: mine === 'starter' ? h.waiting.length : null,
    button: buttonFor(h, me, now, locked),
  };
}

export function tabOf(world: World, me: string, now: number): HangoutsTab {
  if (world.chats.suspended[me]) return { access: 'suspended', own: null, yours: [], open: [] };
  const all = [...world.hangouts.hangouts].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  );
  const show = (list: SimHangout[]) => list.flatMap((h) => hangoutFor(world, me, h, now) ?? []);
  return {
    access: isVerified(world.verification, me) ? 'ok' : 'verify',
    own: all.find((h) => h.by === me && statusOf(h, now) === 'coming')?.id ?? null,
    yours: show(
      all.filter((h) => {
        const status = statusOf(h, now);
        const mine = placeIn(h, me);
        return isIn(h, me)
          ? status === 'coming' || status === 'on'
          : mine === 'asked' && status === 'coming';
      }),
    ),
    open: show(
      all.filter((h) => placeIn(h, me) === 'none' && statusOf(h, now) === 'coming' && room(h) > 0),
    ),
  };
}

export function hangoutPageFor(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutPage | null {
  const h = hangoutById(world, id);
  const shown = h && hangoutFor(world, me, h, now);
  if (!h || !shown) return null;
  const { hidden } = world.pages;
  const others = h.guests.filter((g) => g !== me && !(hidden[me] ?? []).includes(g));
  const mayRead = !shown.locked && (shown.status === 'coming' || isIn(h, me));
  return {
    ...shown,
    guests: mayRead ? peopleIn(world, others, now) : [],
    place: placeFor(h, me, now),
    chatId: isIn(h, me) ? h.chatId : null,
  };
}

export function requestsFor(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutRequests | null {
  const h = hangoutById(world, id);
  if (!h || h.by !== me) return null;
  const status = statusOf(h, now);
  return {
    id: h.id,
    title: h.title,
    status,
    people: h.people,
    going: h.guests.length,
    full: room(h) === 0,
    waiting:
      status === 'coming'
        ? peopleIn(
            world,
            h.waiting.filter((one) => !apart(world, me, one)),
            now,
          )
        : [],
    guests: peopleIn(world, h.guests, now),
  };
}

// The writes.

const withHangout = (world: World, h: SimHangout): World['hangouts'] => ({
  ...world.hangouts,
  hangouts: world.hangouts.hangouts.map((one) => (one.id === h.id ? h : one)),
});
const withChat = (
  world: World,
  chatId: string,
  change: (c: SimChat) => Partial<SimChat>,
): World['chats'] => ({
  ...world.chats,
  chats: world.chats.chats.map((c) =>
    c.id === chatId ? { ...c, ...change(c), rev: c.rev + 1 } : c,
  ),
});
/** They read what is written from now on. */
const joined = (chat: SimChat, id: string): Partial<SimChat> => {
  const place = { from: chat.seq, delivered: chat.seq, read: chat.seq, out: false };
  return {
    members: chat.members.some((m) => m.id === id)
      ? chat.members.map((m) => (m.id === id ? { ...m, ...place } : m))
      : [...chat.members, { id, muted: false, ...place }],
  };
};
const gone = (chat: SimChat, id: string): Partial<SimChat> => ({
  members: chat.members.map((m) => (m.id === id ? { ...m, out: true } : m)),
});

const link = (id: string, path = '') => `/hangouts/${encodeURIComponent(id)}${path}`;
type Told = { title: string; body?: string; path?: string; from?: string; list?: string };
/** One line in their list. Never the place, and never the area. */
export const tell = (inbox: InboxPart, h: SimHangout, to: string[], told: Told, now: number) =>
  to.reduce(
    (box, userId) =>
      sendPush(
        box,
        {
          userId,
          kind: 'hangout',
          title: told.title,
          body: told.body ?? h.title,
          link: link(h.id, told.path),
          about: h.id,
          ...(told.from && told.list
            ? { list: { from: told.from, title: told.list, body: told.body ?? h.title } }
            : {}),
        },
        now,
      ),
    inbox,
  );

const REFUSED_WORDS = /\bbadword\b/i;
const placeName = (place: PlaceDraft) => place.name.trim();

function titleRefusal(title: string, place: PlaceDraft | null): HangoutRefusal | null {
  if (!title || title.length > HANGOUT_LIMITS.title) return 'refused';
  if (REFUSED_WORDS.test(title)) return 'words';
  if (hasContact(title)) return 'contact';
  const said = title.toLowerCase();
  return place && said.includes(placeName(place).toLowerCase()) ? 'place_in_title' : null;
}

/** The whole of the 14th day. */
const latest = (now: number) => {
  const d = new Date(now);
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + HANGOUT_LIMITS.daysAhead + 1,
  ).getTime();
};
const timeFits = (startsAt: string, now: number) =>
  Date.parse(startsAt) > now && Date.parse(startsAt) < latest(now);
const peopleFit = (n: number) => n >= HANGOUT_LIMITS.least && n <= HANGOUT_LIMITS.most;

const kept = (place: PlaceDraft): SimHangoutPlace =>
  place.kind === 'cafe'
    ? { kind: 'cafe', cafeId: place.cafeId }
    : { kind: 'elsewhere', name: placeName(place), area: place.area };

/** What stands between a person and any hangout: the check, the team, the terms. */
function notYet(world: World, me: string): HangoutRefusal | null {
  if (!isVerified(world.verification, me)) return 'verify';
  if (world.chats.suspended[me]) return 'suspended';
  return accessOf(world.pages, me).terms ? 'terms' : null;
}

/** The page as it is after `patch`. */
const done = (
  world: World,
  patch: Partial<Patch>,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage> => {
  const page = hangoutPageFor({ ...world, ...patch }, me, id, now);
  return page ? { patch, result: { ok: true, data: page } } : refuse('not_found');
};
/** The same after they went: nothing, when they do not see it any more. */
const wentFrom = (
  world: World,
  patch: Partial<Patch>,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage | null> => ({
  patch,
  result: { ok: true, data: hangoutPageFor({ ...world, ...patch }, me, id, now) },
});
const answered = (
  world: World,
  patch: Partial<Patch> | null,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutRequests> => {
  const requests = requestsFor({ ...world, ...patch }, me, id, now);
  return requests ? { patch, result: { ok: true, data: requests } } : refuse('not_found');
};

export function startHangout(
  world: World,
  me: string,
  draft: HangoutDraft,
  now: number,
): HangoutAct<HangoutPage> {
  const own = world.hangouts.hangouts.find((h) => h.by === me && statusOf(h, now) === 'coming');
  const before = notYet(world, me);
  if (before) return refuse(before);
  if (own) return refuse('one_open', own.id);
  const title = draft.title.trim();
  const wrong = titleRefusal(title, draft.place);
  if (wrong) return refuse(wrong);
  if (!timeFits(draft.startsAt, now)) return refuse('starts_at');
  if (!peopleFit(draft.people)) return refuse('refused');
  if (draft.womenOnly && !isWoman(world, me)) return refuse('women');
  const seq = world.hangouts.seq + 1;
  const h: SimHangout = {
    id: `hangout-${seq}`,
    by: me,
    title,
    startsAt: draft.startsAt,
    people: draft.people,
    womenOnly: draft.womenOnly,
    place: kept(draft.place),
    chatId: `chat-hangout-${seq}`,
    cancelledAt: null,
    guests: [],
    waiting: [],
    declined: [],
  };
  const chat = newChat(h.chatId, [me], iso(now), {
    kind: 'group',
    title,
    hangoutId: h.id,
    closesAt: iso(endOf(h)),
  });
  const patch = {
    hangouts: { ...world.hangouts, seq, hangouts: [...world.hangouts.hangouts, h] },
    chats: { ...world.chats, chats: [...world.chats.chats, chat] },
  };
  return done(world, patch, me, h.id, now);
}

/** Their own, and still to come. */
function toChange(world: World, me: string, id: string, now: number) {
  const h = hangoutById(world, id);
  if (!h || h.by !== me) return { no: 'not_found' as const };
  const status = statusOf(h, now);
  if (status === 'cancelled') return { no: status };
  return status === 'coming' ? { h } : { no: 'started' as const };
}

export function changeHangout(
  world: World,
  me: string,
  id: string,
  changes: HangoutChanges,
  now: number,
): HangoutAct<HangoutPage> {
  const found = toChange(world, me, id, now);
  if (!found.h) return refuse(found.no);
  const { h } = found;
  const place = changes.place ? kept(changes.place) : h.place;
  const next: SimHangout = {
    ...h,
    title: changes.title?.trim() ?? h.title,
    startsAt: changes.startsAt ?? h.startsAt,
    people: changes.people ?? h.people,
    womenOnly: changes.womenOnly ?? h.womenOnly,
    place,
  };
  const wrong = titleRefusal(next.title, changes.place ?? null);
  if (wrong) return refuse(wrong);
  if (!timeFits(next.startsAt, now)) return refuse('starts_at');
  if (!peopleFit(next.people)) return refuse('refused');
  if (next.people < h.guests.length) return refuse('going');
  if (next.womenOnly !== h.womenOnly && h.guests.length > 0) return refuse('who');
  if (next.womenOnly && !isWoman(world, me)) return refuse('women');
  const newTime = next.startsAt !== h.startsAt;
  const newPlace = JSON.stringify(place) !== JSON.stringify(h.place);
  const title = newTime
    ? newPlace
      ? 'The time and the place have changed'
      : 'The time has changed'
    : 'The place has changed';
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, h.chatId, () => ({ title: next.title, closesAt: iso(endOf(next)) })),
    inbox: newTime || newPlace ? tell(world.inbox, next, h.guests, { title }, now) : world.inbox,
  };
  return done(world, patch, me, id, now);
}

export function cancelHangout(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage> {
  const h = hangoutById(world, id);
  if (h?.by === me && h.cancelledAt) return done(world, {}, me, id, now);
  const found = toChange(world, me, id, now);
  if (!found.h) return refuse(found.no);
  const next = { ...found.h, cancelledAt: iso(now) };
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, next.chatId, () => ({ closesAt: iso(now) })),
    inbox: tell(
      world.inbox,
      next,
      [...next.guests, ...next.waiting],
      { title: `${next.title} is cancelled`, body: 'The chat is closed.' },
      now,
    ),
  };
  return done(world, patch, me, id, now);
}

export function askHangout(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage> {
  const before = notYet(world, me);
  if (before) return refuse(before);
  const h = hangoutById(world, id);
  if (!h || !accessTo(world, me, h)) return refuse('not_found');
  const mine = placeIn(h, me);
  if (mine === 'going' || mine === 'asked') return done(world, {}, me, id, now);
  if (mine === 'starter') return refuse('refused');
  if (mine === 'declined') return refuse('declined');
  const status = statusOf(h, now);
  if (status !== 'coming') return refuse(status === 'on' ? 'started' : status);
  if (room(h) === 0) return refuse('full');
  const next = { ...h, waiting: [...h.waiting, me] };
  const told = {
    title: 'Someone asks to join your hangout',
    path: '/requests',
    from: me,
    list: 'asks to join',
  };
  const patch = {
    hangouts: withHangout(world, next),
    inbox: tell(world.inbox, h, [h.by], told, now),
  };
  return done(world, patch, me, id, now);
}

export function withdrawRequest(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage | null> {
  const h = hangoutById(world, id);
  if (!h || !(h.waiting.includes(me) || accessTo(world, me, h))) return refuse('not_found');
  const next = { ...h, waiting: h.waiting.filter((one) => one !== me) };
  return wentFrom(world, { hangouts: withHangout(world, next) }, me, id, now);
}

export function leaveHangout(
  world: World,
  me: string,
  id: string,
  now: number,
): HangoutAct<HangoutPage | null> {
  const h = hangoutById(world, id);
  if (!h || !accessTo(world, me, h) || h.by === me) return refuse('not_found');
  if (!h.guests.includes(me)) return done(world, {}, me, id, now);
  if (statusOf(h, now) === 'over') return refuse('over');
  const next = { ...h, guests: h.guests.filter((one) => one !== me) };
  const told = { title: 'Someone left your hangout', from: me, list: 'left your hangout' };
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, h.chatId, (c) => gone(c, me)),
    inbox: statusOf(h, now) === 'coming' ? tell(world.inbox, h, [h.by], told, now) : world.inbox,
  };
  return wentFrom(world, patch, me, id, now);
}

const NO_PLACE = 'There is no place for you in this hangout';

export function answerRequest(
  world: World,
  me: string,
  id: string,
  personId: string,
  accept: boolean,
  now: number,
): HangoutAct<HangoutRequests> {
  const found = toChange(world, me, id, now);
  if (!found.h) return refuse(found.no);
  const { h } = found;
  // The same answer a second time changes nothing.
  if ((accept ? h.guests : h.declined).includes(personId)) {
    return answered(world, null, me, id, now);
  }
  if (!h.waiting.includes(personId)) return refuse('not_found');
  if (accept && room(h) === 0) return refuse('full');
  const next = {
    ...h,
    waiting: h.waiting.filter((one) => one !== personId),
    guests: accept ? [...h.guests, personId] : h.guests,
    declined: accept ? h.declined : [...h.declined, personId],
  };
  const told = accept
    ? { title: `You are going to ${h.title}`, body: 'The place is in the app.' }
    : { title: NO_PLACE, body: 'You can look for another one.' };
  const patch = {
    hangouts: withHangout(world, next),
    chats: accept ? withChat(world, h.chatId, (c) => joined(c, personId)) : world.chats,
    inbox: tell(world.inbox, h, [personId], told, now),
  };
  return answered(world, patch, me, id, now);
}

export function removeGuest(
  world: World,
  me: string,
  id: string,
  personId: string,
  now: number,
): HangoutAct<HangoutRequests> {
  const h = hangoutById(world, id);
  if (!h || h.by !== me) return refuse('not_found');
  if (!h.guests.includes(personId)) {
    return h.declined.includes(personId) ? answered(world, null, me, id, now) : refuse('not_found');
  }
  if (statusOf(h, now) === 'over') return refuse('over');
  const next = {
    ...h,
    guests: h.guests.filter((one) => one !== personId),
    declined: [...h.declined, personId],
  };
  const told = { title: NO_PLACE, body: 'You can look for another one.' };
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, h.chatId, (c) => gone(c, personId)),
    inbox:
      statusOf(h, now) === 'coming' ? tell(world.inbox, h, [personId], told, now) : world.inbox,
  };
  return answered(world, patch, me, id, now);
}

/**
 * A block between the starter and somebody in it takes that person out; between two who both go,
 * whoever blocks leaves (contract, "Reporting and blocking"). Nobody is told why.
 */
export function blockInHangouts(world: World, me: string, id: string, now: number): Patch {
  const start: Patch = { hangouts: world.hangouts, chats: world.chats, inbox: world.inbox };
  return world.hangouts.hangouts.reduce((patch, { id: hangoutId }) => {
    const at = { ...world, ...patch };
    const h = hangoutById(at, hangoutId)!;
    if (statusOf(h, now) !== 'coming') return patch;
    const waiting = h.waiting.filter((one) => ![me, id].includes(one) || ![me, id].includes(h.by));
    const out =
      h.by === me && h.guests.includes(id) ? id : h.guests.includes(me) && isIn(h, id) ? me : null;
    if (!out && waiting.length === h.waiting.length) return patch;
    return {
      hangouts: withHangout(at, {
        ...h,
        waiting,
        guests: h.guests.filter((one) => one !== out),
      }),
      chats: out ? withChat(at, h.chatId, (c) => gone(c, out)) : at.chats,
      inbox: at.inbox,
    };
  }, start);
}

/** Somebody deleted their account: theirs to come are cancelled, and they are out of the others. */
export function forgetHangouts(world: World, id: string, now: number): World['hangouts'] {
  const without = (list: string[]) => list.filter((one) => one !== id);
  return {
    ...world.hangouts,
    hangouts: world.hangouts.hangouts.map((h) =>
      h.by === id
        ? { ...h, title: 'A hangout', cancelledAt: h.cancelledAt ?? iso(now) }
        : {
            ...h,
            guests: without(h.guests),
            waiting: without(h.waiting),
            declined: without(h.declined),
          },
    ),
  };
}

export const reportHangout = (
  world: World,
  by: string,
  report: Omit<World['hangouts']['reports'][number], 'by'>,
): HangoutAct<null> =>
  hangoutById(world, report.hangoutId)
    ? {
        patch: {
          hangouts: { ...world.hangouts, reports: [...world.hangouts.reports, { ...report, by }] },
        },
        result: { ok: true, data: null },
      }
    : refuse('not_found');
