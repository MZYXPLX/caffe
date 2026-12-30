// The hangouts, as the server has them (docs/contracts/hangouts.md). Pure.
// - Verified people only. A women-only one is there for verified women alone: for anybody else it does
//   not exist.
// - Two kinds: planned, and on now, started at the café its starter is checked in at (LAUNCH-FLOWS.md,
//   flows 9 and 13). One of each at a time, 2 to 8 people. Declined people cannot ask again.
// - The place goes to the starter and to who they accepted, and to the starter's friends while it is on
//   now, in one function (`placeFor`).
// - One that is on now ends after two hours, or when its starter leaves the café: then who was in it or
//   waited is told, without the place. It moves the end of the check-in to its own.
// - The chat is made with the hangout; people are in it while they are going.
import {
  HANGOUT_LIMITS,
  START_NOW_FIRST,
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
  type MyPlace,
  type NearHangouts,
  type PlaceDraft,
  type StartNow,
} from '../../types/hangouts';
import { areaGroup } from '../../../lib/areas';
import { chatPath } from '../../../lib/chats';
import { clock, shortDay } from '../../../lib/dates';
import { CITY, CITY_CAFES, MET_PEOPLE } from '../../invented';
import { nearEventsOf } from '../read/communities';
import { cafeById } from '../read/view';
import { DAY_MS, dayKey, dayStart } from '../time';
import type { InboxPart, SimChat, SimHangout, SimHangoutPlace, World } from '../types';
import { inCheckIn, lastsUntil } from './checkIns';
import { areFriends, friendsOf, tagOf } from './friends';
import {
  allHangouts,
  endOf,
  hangoutById,
  isOnNow,
  isOpen,
  isWoman,
  NOW_MS,
  ownNowOf,
  statusOf,
} from './hangoutTie';
import { sendPush } from './inbox';
import { newChat } from './chats';
import { accessOf, apart, factsOf, hasContact } from './pages';
import { isVerified } from './verification';

export { hangoutById, statusOf } from './hangoutTie';

type Patch = Pick<World, 'hangouts' | 'chats' | 'inbox' | 'checkIns'>;
export type HangoutAct<T> = { patch: Partial<Patch> | null; result: HangoutAnswer<T> };
const refuse = <T>(reason: HangoutRefusal, hangoutId?: string): HangoutAct<T> => ({
  patch: null,
  result: { ok: false, reason, ...(hangoutId ? { hangoutId } : {}) },
});

const iso = (ms: number) => new Date(ms).toISOString();
const placeIn = (h: SimHangout, id: string): MyPlace => {
  if (h.by === id) return 'starter';
  if (h.guests.includes(id)) return 'going';
  if (h.waiting.includes(id)) return 'asked';
  return h.declined.includes(id) ? 'declined' : 'none';
};
const isIn = (h: SimHangout, id: string) => h.by === id || h.guests.includes(id);
const room = (h: SimHangout) => Math.max(0, h.people - h.guests.length);

/** A friend of the starter, while it is on at a café: they may know which one. */
const asFriend = (world: World, me: string, h: SimHangout, now: number) =>
  isOnNow(h, now) && areFriends(world, me, h.by);

/** What this person gets of it; null: the same as for one that does not exist. */
function accessTo(world: World, me: string, h: SimHangout, now: number): 'all' | 'locked' | null {
  if (isIn(h, me)) return 'all';
  if (apart(world, me, h.by) || world.chats.suspended[me]) return null;
  if (h.womenOnly && !isWoman(world, me)) return null;
  // Over: gone, but for who was in it or had asked. Nobody else learns that it was there.
  if (statusOf(h, now) === 'over' && !h.waiting.includes(me)) return null;
  return isVerified(world.verification, me) || asFriend(world, me, h, now) ? 'all' : 'locked';
}

/** The only way to the place. */
function placeFor(world: World, h: SimHangout, me: string, now: number): HangoutPlace | null {
  const status = statusOf(h, now);
  if (status === 'cancelled' || (status === 'over' && h.by !== me)) return null;
  if (!isIn(h, me) && !(accessTo(world, me, h, now) && asFriend(world, me, h, now))) return null;
  if (h.place.kind === 'elsewhere') return { kind: 'elsewhere', name: h.place.name };
  const cafe = cafeById(h.place.cafeId);
  if (!cafe) return null;
  const { id, name, area, city, lat, lon } = cafe;
  return { kind: 'cafe', cafe: { id, name, area, city, address: '', lat, lon } };
}

const placeText = (place: HangoutPlace | null) =>
  place && (place.kind === 'cafe' ? place.cafe.name : place.name);

const ENOUGH_CAFES = 3;
/**
 * What is said of where it is to people who may not know: the neighbourhood; the group where that has too
 * few cafés to hide one, and so have others in it, enough of them together; or nothing but the city.
 */
export function shownAreaOf(area: string | null): string | null {
  if (!area) return null;
  const cafesIn = (one: string) => CITY_CAFES.filter((c) => c.area === one).length;
  if (cafesIn(area) >= ENOUGH_CAFES) return area;
  const group = areaGroup(area);
  const small = CITY_CAFES.filter(
    (c) => areaGroup(c.area) === group && cafesIn(c.area) < ENOUGH_CAFES,
  );
  return small.length >= ENOUGH_CAFES ? group : null;
}
const areaOf = (place: SimHangoutPlace) =>
  place.kind === 'elsewhere' ? place.area : (cafeById(place.cafeId)?.area ?? null);
const groupOf = (area: string | null) => area && areaGroup(area);

export function personIn(world: World, id: string, now: number): HangoutPerson | null {
  const tag = tagOf(world, id);
  const facts = tag && factsOf(world, id, now);
  return facts ? { ...tag, since: facts.since, communities: facts.communities } : null;
}
const peopleIn = (world: World, ids: string[], now: number) =>
  ids.flatMap((id) => personIn(world, id, now) ?? []);

function buttonFor(
  h: SimHangout,
  me: string,
  now: number,
  verified: boolean,
): HangoutButton | null {
  const mine = placeIn(h, me);
  const status = statusOf(h, now);
  if (mine === 'starter' || mine === 'declined') return null;
  if (status === 'cancelled') return 'cancelled';
  if (status === 'over') return 'over';
  if (mine === 'going') return 'youAreGoing';
  if (!isOpen(h, now)) return 'over';
  if (mine === 'asked') return 'requestSent';
  if (!verified) return 'verify';
  return room(h) > 0 ? 'ask' : 'full';
}

const dayStatus = (h: SimHangout, now: number) =>
  Date.parse(h.startsAt) >= dayStart(now) ? 'coming' : 'over';

function hangoutFor(world: World, me: string, h: SimHangout, now: number): Hangout | null {
  const access = accessTo(world, me, h, now);
  if (!access) return null;
  const locked = access === 'locked';
  const mine = placeIn(h, me);
  const isOn = statusOf(h, now) === 'on';
  // Only the day of a planned one is theirs to know, so it is over when the day is.
  const status = locked && !h.now && !h.cancelledAt ? dayStatus(h, now) : statusOf(h, now);
  const place = placeFor(world, h, me, now);
  return {
    id: h.id,
    title: h.title,
    locked,
    now: h.now !== null,
    status,
    // Afterwards it can be the minute the starter left the café: for who was in it.
    until: !locked && (isOn || isIn(h, me)) ? (h.now?.until ?? null) : null,
    where: placeText(place),
    coming: mine === 'starter' ? peopleIn(world, h.guests, now).map((p) => p.name) : null,
    day: dayKey(Date.parse(h.startsAt)),
    area: place ? areaOf(h.place) : shownAreaOf(areaOf(h.place)),
    city: CITY,
    startsAt: locked ? null : h.startsAt,
    womenOnly: locked ? false : h.womenOnly,
    people: locked ? null : h.people,
    going: locked ? null : h.guests.length,
    placesLeft: locked ? null : room(h),
    starter: locked || !(isOpen(h, now) || isIn(h, me)) ? null : personIn(world, h.by, now),
    mine,
    waiting: mine === 'starter' ? h.waiting.length : null,
    button:
      locked && status === 'coming'
        ? 'verify'
        : buttonFor(h, me, now, isVerified(world.verification, me)),
  };
}

const soonestFirst = (world: World, now: number) =>
  allHangouts(world, now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
/** They could still join it, or could once they are checked: then a planned one stays for its day. */
const isForThem = (world: World, h: SimHangout, me: string, now: number) => {
  const byDay = !h.now && !h.cancelledAt && !isVerified(world.verification, me);
  const stands = byDay ? dayStatus(h, now) === 'coming' : isOpen(h, now);
  return placeIn(h, me) === 'none' && stands && room(h) > 0;
};

export function tabOf(world: World, me: string, now: number): HangoutsTab {
  if (world.chats.suspended[me]) {
    return { access: 'suspended', own: null, ownNow: null, onNow: [], yours: [], open: [] };
  }
  const every = soonestFirst(world, now);
  const all = every.filter((h) => !h.now);
  const on = every.filter((h) => isOnNow(h, now));
  const show = (list: SimHangout[]) => list.flatMap((h) => hangoutFor(world, me, h, now) ?? []);
  return {
    access: isVerified(world.verification, me) ? 'ok' : 'verify',
    own: all.find((h) => h.by === me && statusOf(h, now) === 'coming')?.id ?? null,
    ownNow: on.find((h) => h.by === me)?.id ?? null,
    onNow: show([
      ...on.filter((h) => h.by === me),
      ...on.filter((h) => ['going', 'asked'].includes(placeIn(h, me))),
      ...on.filter((h) => isForThem(world, h, me, now)),
    ]),
    yours: show(
      all.filter((h) => {
        const status = statusOf(h, now);
        const mine = placeIn(h, me);
        return isIn(h, me)
          ? status === 'coming' || status === 'on'
          : mine === 'asked' && status === 'coming';
      }),
    ),
    open: show(all.filter((h) => isForThem(world, h, me, now))),
  };
}

/** The line above the map and its list: what they could still join, today and the six days after. */
export function nearOf(world: World, me: string, now: number): NearHangouts {
  const areas = [...new Set(CITY_CAFES.map((c) => c.area))].sort();
  const groups = [...new Set(areas.map(areaGroup))].map((group) => ({
    group,
    areas: areas.filter((area) => areaGroup(area) === group),
  }));
  if (world.chats.suspended[me]) {
    return { access: 'suspended', groups: [], hangouts: [], events: [] };
  }
  const verified = isVerified(world.verification, me);
  const isThisWeek = (h: SimHangout) => Date.parse(h.startsAt) < dayStart(now) + 7 * DAY_MS;
  const theirs = soonestFirst(world, now).filter(
    (h) => isForThem(world, h, me, now) && isThisWeek(h),
  );
  const events = verified ? [] : nearEventsOf(world, now);
  return {
    access: verified ? 'ok' : 'verify',
    groups,
    hangouts: [...theirs.filter((h) => h.now), ...theirs.filter((h) => !h.now)].flatMap((h) => {
      const shown = hangoutFor(world, me, h, now);
      return shown ? [{ ...shown, group: groupOf(shown.area) }] : [];
    }),
    events: events.map((event) => ({
      ...event,
      group: event.area === CITY ? null : groupOf(event.area),
    })),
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
  // Who is going to one that is on now is for who is in it. `placesLeft` is all the others learn.
  const mayRead =
    isIn(h, me) ||
    (!h.now && !shown.locked && isOpen(h, now) && isVerified(world.verification, me));
  return {
    ...shown,
    guests: mayRead ? peopleIn(world, others, now) : [],
    place: placeFor(world, h, me, now),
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
    now: h.now !== null,
    status,
    until: h.now?.until ?? null,
    people: h.people,
    going: h.guests.length,
    full: room(h) === 0,
    waiting: isOpen(h, now)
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

/** With this one as it is now; an invented one is kept from here on. */
export const withHangout = (world: World, h: SimHangout): World['hangouts'] => {
  const { hangouts } = world.hangouts;
  const known = hangouts.some((one) => one.id === h.id);
  return {
    ...world.hangouts,
    hangouts: known ? hangouts.map((one) => (one.id === h.id ? h : one)) : [...hangouts, h],
  };
};
const chatOf = (h: SimHangout) =>
  newChat(h.chatId, [h.by, ...h.guests], h.startsAt, {
    kind: 'group',
    title: h.title,
    hangoutId: h.id,
    closesAt: iso(endOf(h)),
  });
/** An invented hangout gets its chat when the first person from this phone is in it. */
const withChat = (
  world: World,
  h: SimHangout,
  change: (c: SimChat) => Partial<SimChat>,
): World['chats'] => {
  const { chats } = world.chats;
  const all = chats.some((c) => c.id === h.chatId) ? chats : [...chats, chatOf(h)];
  return {
    ...world.chats,
    chats: all.map((c) => (c.id === h.chatId ? { ...c, ...change(c), rev: c.rev + 1 } : c)),
  };
};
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
type Told = {
  title: string;
  body?: string;
  /** Under the hangout's page. */
  path?: string;
  /** Another screen. */
  link?: string;
  from?: string;
  list?: string;
};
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
          link: told.link ?? link(h.id, told.path),
          about: h.id,
          ...(told.from && told.list
            ? { list: { from: told.from, title: told.list, body: told.body ?? h.title } }
            : {}),
        },
        now,
      ),
    inbox,
  );

/** Whoever takes the last place (`lastPlaceGoes`). */
const CITY_PEOPLE = MET_PEOPLE.map((p) => p.id);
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

/** A title without a place in it that the area hides. */
const cleanTitle = (title: string, cafeId: string) =>
  titleRefusal(title, { kind: 'cafe', cafeId, name: cafeById(cafeId)?.name ?? '', area: '' });

/** At most this many times a day friends are told that this person started one. */
const TOLD_A_DAY = 3;

/** Friends are told the café (flow 9): of one for women, only friends who are verified women. */
function tellFriends(world: World, h: SimHangout, now: number): InboxPart {
  const today = world.hangouts.hangouts.filter(
    (one) => one.by === h.by && one.now && Date.parse(one.startsAt) > now - DAY_MS,
  );
  if (today.length >= TOLD_A_DAY || h.place.kind !== 'cafe') return world.inbox;
  const cafe = cafeById(h.place.cafeId)?.name;
  return friendsOf(world, h.by)
    .filter(({ id }) => !world.chats.suspended[id] && (!h.womenOnly || isWoman(world, id)))
    .reduce(
      (box, { id }) =>
        sendPush(
          box,
          {
            userId: id,
            kind: 'friend_hangout',
            title: `${tagOf(world, h.by)?.name ?? 'A friend'} started a hangout`,
            body: `${h.title}, now at ${cafe}`,
            link: link(h.id),
            about: h.id,
          },
          now,
        ),
      world.inbox,
    );
}

/** One at the café they are checked in at. The same `id` again gives the same one. */
export function startNow(
  world: World,
  me: string,
  start: StartNow,
  now: number,
): HangoutAct<HangoutPage> {
  // As on the server, the hangout's own id is another than the one the phone made.
  const id = `hangout-${start.id}`;
  if (hangoutById(world, id)) return done(world, {}, me, id, now);
  const before = notYet(world, me);
  if (before) return refuse(before);
  const own = ownNowOf(world, me, now);
  if (own) return refuse('hangout_on', own.id);
  const here = inCheckIn(world.checkIns, me, start.checkInId, now);
  if (!here) return refuse('not_here');
  const title = start.title.trim() || START_NOW_FIRST.title;
  const wrong = cleanTitle(title, here.cafeId);
  if (wrong) return refuse(wrong);
  if (!peopleFit(start.people)) return refuse('refused');
  if (start.womenOnly && !isWoman(world, me)) return refuse('women');
  const until = iso(now + NOW_MS);
  const h: SimHangout = {
    id,
    by: me,
    title,
    startsAt: iso(now),
    now: { checkInId: here.id, until },
    people: start.people,
    womenOnly: start.womenOnly,
    place: { kind: 'cafe', cafeId: here.cafeId },
    chatId: `chat-${id}`,
    cancelledAt: null,
    guests: [],
    waiting: [],
    declined: [],
  };
  const patch = {
    hangouts: withHangout(world, h),
    chats: { ...world.chats, chats: [...world.chats.chats, chatOf(h)] },
    checkIns: lastsUntil(world.checkIns, here.id, until),
    inbox: tellFriends(world, h, now),
  };
  return done(world, patch, me, h.id, now);
}

/**
 * The starter left the café: it is over at once, and who was in it or waited is told, but neither where it was
 * nor why it ended. Who was in it has the chat for the rest of its day.
 */
export function endOwnNow(world: World, me: string, now: number): Partial<Patch> {
  const h = ownNowOf(world, me, now);
  if (!h?.now) return {};
  const over = { ...h, now: { ...h.now, until: iso(now) } };
  const closes = new Date(endOf(h));
  return {
    hangouts: withHangout(world, over),
    inbox: tell(
      tell(
        world.inbox,
        h,
        h.guests,
        {
          title: 'The hangout has ended',
          body: `${h.title}. The chat stays open until ${shortDay(closes)}, ${clock(closes)}.`,
          link: chatPath(h.chatId),
        },
        now,
      ),
      h,
      h.waiting,
      { title: 'The hangout has ended', body: `${h.title}. There are others in the app.` },
      now,
    ),
  };
}

export function startHangout(
  world: World,
  me: string,
  draft: HangoutDraft,
  now: number,
): HangoutAct<HangoutPage> {
  const own = world.hangouts.hangouts.find(
    (h) => h.by === me && !h.now && statusOf(h, now) === 'coming',
  );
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
    now: null,
    people: draft.people,
    womenOnly: draft.womenOnly,
    place: kept(draft.place),
    chatId: `chat-hangout-${seq}`,
    cancelledAt: null,
    guests: [],
    waiting: [],
    declined: [],
  };
  const chat = { ...chatOf(h), at: iso(now) };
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
  const changed = newTime
    ? newPlace
      ? 'The time and the place have changed'
      : 'The time has changed'
    : 'The place has changed';
  const at = new Date(next.startsAt);
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, h, () => ({ title: next.title, closesAt: iso(endOf(next)) })),
    inbox:
      newTime || newPlace
        ? tell(
            world.inbox,
            next,
            h.guests,
            {
              title: 'A hangout has changed',
              body: `${next.title}, ${shortDay(at)}, ${clock(at)}. ${changed}. You keep your place, and you can leave if it does not suit you.`,
            },
            now,
          )
        : world.inbox,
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
    chats: withChat(world, next, () => ({ closesAt: iso(now) })),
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
  if (!h || !accessTo(world, me, h, now)) return refuse('not_found');
  const mine = placeIn(h, me);
  if (mine === 'going' || mine === 'asked') return done(world, {}, me, id, now);
  if (mine === 'starter') return refuse('refused');
  if (mine === 'declined') return refuse('declined');
  const status = statusOf(h, now);
  if (!isOpen(h, now))
    return refuse(status === 'cancelled' || status === 'over' ? status : 'started');
  if (room(h) === 0) return refuse('full');
  if (h.lastPlaceGoes) {
    const others = CITY_PEOPLE.filter((id) => placeIn(h, id) === 'none').slice(0, room(h));
    const taken = { ...h, guests: [...h.guests, ...others] };
    return { ...refuse('full'), patch: { hangouts: withHangout(world, taken) } };
  }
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
  if (!h || !(h.waiting.includes(me) || accessTo(world, me, h, now))) return refuse('not_found');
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
  if (!h || !accessTo(world, me, h, now) || h.by === me) return refuse('not_found');
  if (!h.guests.includes(me)) return done(world, {}, me, id, now);
  if (statusOf(h, now) === 'over') return refuse('over');
  const next = { ...h, guests: h.guests.filter((one) => one !== me) };
  const told = { title: 'Someone left your hangout', from: me, list: 'left your hangout' };
  const patch = {
    hangouts: withHangout(world, next),
    chats: withChat(world, h, (c) => gone(c, me)),
    inbox: isOpen(h, now) ? tell(world.inbox, h, [h.by], told, now) : world.inbox,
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
  const h = hangoutById(world, id);
  if (!h || h.by !== me) return refuse('not_found');
  if (!isOpen(h, now)) return refuse(toChange(world, me, id, now).no ?? 'started');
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
    chats: accept ? withChat(world, h, (c) => joined(c, personId)) : world.chats,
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
    chats: withChat(world, h, (c) => gone(c, personId)),
    inbox: isOpen(h, now) ? tell(world.inbox, h, [personId], told, now) : world.inbox,
  };
  return answered(world, patch, me, id, now);
}

/**
 * A block between the starter and somebody in it takes that person out; between two who both go,
 * whoever blocks leaves (contract, "Reporting and blocking"). Nobody is told why.
 */
export function blockInHangouts(
  world: World,
  me: string,
  id: string,
  now: number,
): Omit<Patch, 'checkIns'> {
  const start: Omit<Patch, 'checkIns'> = {
    hangouts: world.hangouts,
    chats: world.chats,
    inbox: world.inbox,
  };
  return world.hangouts.hangouts.reduce((patch, { id: hangoutId }) => {
    const at = { ...world, ...patch };
    const h = hangoutById(at, hangoutId)!;
    if (!isOpen(h, now)) return patch;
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
      chats: out ? withChat(at, h, (c) => gone(c, out)) : at.chats,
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
