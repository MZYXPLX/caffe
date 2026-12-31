// The person page's rules (7.12 to 7.32, D98, D117), as the server has them. Pure.
// - Up to 6 photos, 3 in each pile, and 3 prompts of 80 characters. An answer has no phone number and no link.
// - The numbers count up to yesterday on your own page, and up to the end of last Sunday on somebody else's.
// - A page set to "Only people in your hangouts" is private to everyone else (7.18), but a friend.
// - Either of two people hid or blocked the other: neither page opens.
// - The terms come before a first photo.
import { CITY, PAGE_PROMPTS } from '../../invented';
import {
  PAGE_LIMITS,
  type MeetingAccess,
  type MyPage,
  type OpenPage,
  type PagePrompt,
  type PeopleResult,
  type PersonPage,
  type PersonReportReason,
  type PhotoPile,
  type PhotoPiles,
} from '../../types/people';
import { areaGroup } from '../../../lib/areas';
import { initials } from '../../../lib/staffCopy';
import { dayKey, dayStart, weekStart } from '../time';
import type { PagesPart, SimBefore, SimPage, World } from '../types';
import { eventState, showsName } from './communities';
import { areFriends } from './friends';
import { together as inOneHangout } from './hangoutTie';
import { isVerified } from './verification';

/** The simulated terms' version, and the one a phone may accept. */
export const SIM_MEETING_TERMS = 'invented-1';

const NOTHING_ADDED: SimPage = { audience: 'everyone', photos: [], prompts: [] };
const ok: PeopleResult = { ok: true };
const no = (reason: string): PeopleResult => ({ ok: false, reason });

type Act = { part: PagesPart; result: PeopleResult };
const refuse = (part: PagesPart, reason: string): Act => ({ part, result: no(reason) });

export const pageOf = (part: PagesPart, id: string): SimPage => part.pages[id] ?? NOTHING_ADDED;
const PILES: PhotoPile[] = ['coffee', 'activities'];
/** The coffee pile first. */
const photosOf = (page: SimPage) =>
  PILES.flatMap((pile) => page.photos.filter((p) => p.pile === pile && !p.gone));
const promptsOf = (page: SimPage): PagePrompt[] =>
  page.prompts.flatMap(({ key, answer, gone }) => {
    const found = PAGE_PROMPTS.find((p) => p.key === key);
    return found && !gone ? [{ ...found, answer }] : [];
  });

const joined = (world: World, id: string) =>
  world.communities.memberships
    .filter((m) => m.userId === id && m.kind === 'member')
    .flatMap((m) => {
      const c = world.communities.communities.find((one) => one.id === m.communityId);
      return c
        ? [{ id: c.id, name: c.name, kind: c.kind, shown: showsName(world.communities, id) }]
        : [];
    });

/** `by` hid this person, on their page or beside a review. */
export const hasHidden = (world: World, by: string, id: string): boolean =>
  (world.pages.hidden[by] ?? []).includes(id) ||
  (world.reviews.hiddenAuthors[by] ?? []).includes(id);

/** Either of the two hid or blocked the other. */
export function apart(world: World, a: string, b: string): boolean {
  return (
    hasHidden(world, a, b) ||
    hasHidden(world, b, a) ||
    world.pages.blocks.some((x) => (x.by === a && x.id === b) || (x.by === b && x.id === a))
  );
}

/** Somebody who is verified has a picture; the source knows the file, if it was picked on this phone. */
const pictureOf = (world: World, id: string) =>
  isVerified(world.verification, id) ? { uri: null } : null;

type Facts = Omit<OpenPage, 'state' | 'you' | 'photos' | 'prompts'>;

const NOTHING_BEFORE: SimBefore = {
  coffee: { visits: 0, cafes: 0, newThisMonth: 0 },
  activities: { events: 0, eventsHosted: 0, hangouts: 0, hangoutsHosted: 0 },
  communities: {},
};

/** The numbers of a page: what the world knows, and what was before it. */
function numbersOf(world: World, id: string, now: number, own: boolean) {
  const before = world.pages.before[id] ?? NOTHING_BEFORE;
  const end = own ? dayStart(now) : weekStart(now);
  const past = (at: string) => Date.parse(at) < end;
  const events = world.communities.events;
  // A visit on the day of the scan, or, marked by hand, on the day it began.
  const went = world.communities.attendance
    .filter((a) => a.userId === id)
    .flatMap((a) => {
      const event = events.find((e) => e.id === a.eventId);
      return event ? [{ event, at: a.how === 'scan' ? a.at : event.startsAt }] : [];
    });
  const stops = [
    ...world.loyalty.visits.filter((v) => v.userId === id && v.method === 'pass' && !v.undoneAt),
    ...world.checkIns.checkIns.filter((c) => c.userId === id),
    ...went.map(({ event, at }) => ({ cafeId: event.cafeId, at })),
  ].filter((v) => past(v.at));
  const first = new Map<string, string>();
  for (const { cafeId, at } of [...stops].sort((a, b) => a.at.localeCompare(b.at)))
    if (!first.has(cafeId)) first.set(cafeId, at);
  const month = dayKey(now).slice(0, 7);
  const hosted = events.filter(
    (e) => e.proposedBy === id && eventState(e, now) === 'done' && past(e.startsAt),
  );
  // Over and not cancelled.
  const over = went.filter(({ event, at }) => eventState(event, now) === 'done' && past(at));
  const beenTo = new Set([...over.map(({ event }) => event.id), ...hosted.map((e) => e.id)]);
  const hangouts = world.hangouts.hangouts.filter(
    (h) => (h.by === id || h.guests.includes(id)) && !h.cancelledAt && past(h.startsAt),
  );
  return {
    coffee: {
      visits:
        before.coffee.visits +
        new Set(stops.map((v) => `${v.cafeId} ${dayKey(Date.parse(v.at))}`)).size,
      cafes: before.coffee.cafes + first.size,
      newThisMonth:
        before.coffee.newThisMonth +
        [...first.values()].filter((at) => dayKey(Date.parse(at)).startsWith(month)).length,
    },
    activities: {
      events: before.activities.events + beenTo.size,
      eventsHosted: before.activities.eventsHosted + hosted.length,
      hangouts: before.activities.hangouts + hangouts.length,
      hangoutsHosted: before.activities.hangoutsHosted + hangouts.filter((h) => h.by === id).length,
    },
    /** How many of them were this community's. */
    eventsOf: (communityId: string) =>
      (before.communities[communityId] ?? 0) +
      events.filter((e) => e.communityId === communityId && beenTo.has(e.id)).length,
    /** The tick, once the first scan counts: at a counter or at the door of an event. */
    scanned:
      before.coffee.visits > 0 ||
      went.length > 0 ||
      world.loyalty.visits.some(
        (v) => v.userId === id && v.method === 'pass' && !v.undoneAt && past(v.at),
      ),
  };
}

/** The facts of someone with an account in the world. */
function accountFacts(world: World, id: string, now: number, own: boolean): Facts | null {
  const account = world.auth.accounts.find((a) => a.id === id);
  if (!account) return null;
  const { eventsOf, scanned, coffee, activities } = numbersOf(world, id, now, own);
  return {
    name: account.name ?? 'A Commotion member',
    initials: initials(account.name ?? ''),
    scanned,
    picture: pictureOf(world, id),
    area: areaGroup(account.area),
    city: CITY,
    communities: joined(world, id).flatMap(({ shown, ...c }) =>
      shown ? [{ ...c, events: eventsOf(c.id) }] : [],
    ),
    shared: [],
    since: dayKey(Date.parse(account.createdAt)).slice(0, 7),
    coffee,
    activities,
  };
}

/** Somebody the world only knows from a hangout. */
function metFacts(world: World, id: string): Facts | null {
  const met = world.pages.met[id];
  if (!met) return null;
  const { communities, pictured, ...facts } = met;
  return {
    ...facts,
    initials: initials(met.name),
    picture: pictured ? { uri: null } : null,
    area: met.area && areaGroup(met.area),
    city: met.area === null ? null : CITY,
    communities: communities.flatMap(([one, events]) => {
      const c = world.communities.communities.find((x) => x.id === one);
      return c ? [{ id: c.id, name: c.name, kind: c.kind, events }] : [];
    }),
    shared: [],
  };
}

/** What the world knows of somebody; null for nobody it knows. */
export const factsOf = (world: World, id: string, now: number, own = false): Facts | null =>
  metFacts(world, id) ?? accountFacts(world, id, now, own);

/** `uriOf` finds a photo picked on this phone; the invented ones have none. */
export function personPageOf(
  world: World,
  me: string,
  id: string,
  now: number,
  uriOf: (photoId: string) => string | null,
): PersonPage {
  const part = world.pages;
  if (part.left.includes(id)) return { state: 'left' };
  const facts = factsOf(world, id, now, id === me);
  if (!facts || (id !== me && apart(world, me, id))) return { state: 'unavailable' };
  const page = pageOf(part, id);
  const together = areFriends(world, me, id) || inOneHangout(world, me, id, now);
  if (id !== me && page.audience === 'hangouts' && !together) {
    return { state: 'private', name: facts.name, initials: facts.initials };
  }
  const mine = joined(world, me).filter((c) => c.shown);
  return {
    ...facts,
    state: 'open',
    you: id === me,
    photos: photosOf(page).map(({ id: photo, pile }) => ({ id: photo, uri: uriOf(photo), pile })),
    prompts: promptsOf(page),
    shared:
      id === me
        ? []
        : facts.communities.flatMap(({ id: c, name }) =>
            mine.some((m) => m.id === c) ? [{ id: c, name }] : [],
          ),
  };
}

export function myPageOf(
  world: World,
  me: string,
  uriOf: (photoId: string) => string | null,
): MyPage {
  const page = pageOf(world.pages, me);
  const area = world.auth.accounts.find((a) => a.id === me)?.area;
  return {
    audience: page.audience,
    picture: pictureOf(world, me),
    photos: photosOf(page).map(({ id, pile }) => ({ id, uri: uriOf(id), pile })),
    prompts: promptsOf(page),
    choices: [...PAGE_PROMPTS],
    area: area ? `${area}, ${CITY}` : null,
    communities: joined(world, me),
  };
}

export const accessOf = (part: PagesPart, me: string): MeetingAccess => ({
  terms: part.terms[me] === SIM_MEETING_TERMS ? null : SIM_MEETING_TERMS,
  suspended: null,
  askPhoto: photosOf(pageOf(part, me)).length === 0 && !part.photoAsked.includes(me),
});

const withPage = (part: PagesPart, me: string, change: Partial<SimPage>): Act => ({
  part: { ...part, pages: { ...part.pages, [me]: { ...pageOf(part, me), ...change } } },
  result: ok,
});

export const setAudience = (part: PagesPart, me: string, audience: SimPage['audience']): Act =>
  withPage(part, me, { audience });

const isFull = (page: SimPage, pile: PhotoPile) =>
  photosOf(page).filter((p) => p.pile === pile).length >= PAGE_LIMITS.pile;

export function addPhoto(part: PagesPart, me: string, id: string, pile: PhotoPile): Act {
  if (accessOf(part, me).terms) return refuse(part, 'terms');
  const page = pageOf(part, me);
  if (photosOf(page).length >= PAGE_LIMITS.photos) return refuse(part, 'six_photos');
  if (isFull(page, pile)) return refuse(part, 'pile_full');
  return withPage(part, me, { photos: [...page.photos.filter((p) => !p.gone), { id, pile }] });
}

function markPhoto(part: PagesPart, me: string, id: string, gone: boolean): Act {
  const page = pageOf(part, me);
  const photo = page.photos.find((p) => p.id === id);
  if (!photo) return refuse(part, 'not_found');
  if (photo.gone && !gone && isFull(page, photo.pile)) return refuse(part, 'pile_full');
  return withPage(part, me, {
    photos: page.photos.map((p) => (p === photo ? { ...p, gone } : p)),
  });
}
export const removePhoto = (part: PagesPart, me: string, id: string) =>
  markPhoto(part, me, id, true);
export const restorePhoto = (part: PagesPart, me: string, id: string) =>
  markPhoto(part, me, id, false);

export function arrangePhotos(part: PagesPart, me: string, piles: PhotoPiles): Act {
  const page = pageOf(part, me);
  const now = photosOf(page).map((p) => p.id);
  const next = PILES.flatMap((pile) => piles[pile].map((id) => ({ id, pile })));
  const sameOnes = next.length === now.length && now.every((id) => next.some((p) => p.id === id));
  if (!sameOnes) return refuse(part, 'changed');
  if (PILES.some((pile) => piles[pile].length > PAGE_LIMITS.pile)) return refuse(part, 'pile_full');
  return withPage(part, me, { photos: [...next, ...page.photos.filter((p) => p.gone)] });
}

/** A phone number (7 digits or more) or a link (7.25). */
export const hasContact = (text: string): boolean =>
  text.replace(/[\s\-+().]/g, '').search(/\d{7}/) >= 0 ||
  /(https?:|www\.|\b[a-z0-9-]+\.(com|pk|net|org|me|io|co)\b)/i.test(text);

export function setPrompt(part: PagesPart, me: string, key: string, text: string): Act {
  const answer = text.trim();
  if (!answer || answer.length > PAGE_LIMITS.answer) return refuse(part, 'answer');
  if (hasContact(answer)) return refuse(part, 'contact');
  const page = pageOf(part, me);
  const has = page.prompts.find((p) => p.key === key);
  if ((!has || has.gone) && promptsOf(page).length >= PAGE_LIMITS.prompts) {
    return refuse(part, 'three_prompts');
  }
  return withPage(part, me, {
    prompts: has
      ? page.prompts.map((p) => (p.key === key ? { key, answer } : p))
      : [...page.prompts, { key, answer }],
  });
}

export function removePrompt(part: PagesPart, me: string, key: string): Act {
  const { prompts } = pageOf(part, me);
  if (!prompts.some((p) => p.key === key && !p.gone)) return refuse(part, 'not_found');
  return withPage(part, me, {
    prompts: prompts.map((p) => (p.key === key ? { ...p, gone: true } : p)),
  });
}

export function acceptMeetingTerms(part: PagesPart, me: string, version: string): Act {
  if (version !== SIM_MEETING_TERMS) return refuse(part, 'version');
  return { part: { ...part, terms: { ...part.terms, [me]: version } }, result: ok };
}

export const markPhotoAsked = (part: PagesPart, me: string): PagesPart =>
  part.photoAsked.includes(me) ? part : { ...part, photoAsked: [...part.photoAsked, me] };

const known = (world: World, id: string) =>
  id in world.pages.met || world.auth.accounts.some((a) => a.id === id);

export function blockPerson(world: World, me: string, id: string): Act {
  const part = world.pages;
  if (id === me) return refuse(part, 'yourself');
  if (!known(world, id)) return refuse(part, 'not_found');
  if (part.blocks.some((b) => b.by === me && b.id === id)) return { part, result: ok };
  return { part: { ...part, blocks: [...part.blocks, { by: me, id }] }, result: ok };
}

export const unblockPerson = (part: PagesPart, me: string, id: string): Act => ({
  part: { ...part, blocks: part.blocks.filter((b) => !(b.by === me && b.id === id)) },
  result: ok,
});

export function hidePerson(world: World, me: string, id: string): Act {
  const part = world.pages;
  if (id === me) return refuse(part, 'yourself');
  if (!known(world, id)) return refuse(part, 'not_found');
  const mine = part.hidden[me] ?? [];
  return {
    part: { ...part, hidden: { ...part.hidden, [me]: [...mine.filter((x) => x !== id), id] } },
    result: ok,
  };
}

/** The people `me` blocked, the newest first, by first name. */
export function blockedBy(world: World, me: string) {
  return world.pages.blocks
    .filter((b) => b.by === me)
    .reverse()
    .flatMap(({ id }) => {
      const name =
        world.pages.met[id]?.name ?? world.auth.accounts.find((a) => a.id === id)?.name ?? null;
      return name ? [{ id, name: name.split(' ')[0]!, initials: initials(name) }] : [];
    });
}

export function reportPeople(
  part: PagesPart,
  me: string,
  target: { kind: 'person' | 'photo'; id: string },
  reason: PersonReportReason,
  note: string,
  now: number,
): Act {
  const same = part.reports.some(
    (r) => r.by === me && r.target.kind === target.kind && r.target.id === target.id,
  );
  if (same) return { part, result: ok };
  const seq = part.seq + 1;
  return {
    part: {
      ...part,
      seq,
      reports: [
        ...part.reports,
        { id: `pr-${seq}`, by: me, target, reason, note, at: new Date(now).toISOString() },
      ],
    },
    result: ok,
  };
}

/** A deleted account's page, photos and prompts go with it, and what others did to it. */
export function forgetPages(part: PagesPart, id: string): PagesPart {
  const without = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).filter(([key]) => key !== id));
  return {
    ...part,
    pages: without(part.pages),
    hidden: without(part.hidden),
    terms: without(part.terms),
    before: without(part.before),
    left: [...part.left, id],
    blocks: part.blocks.filter((b) => b.by !== id && b.id !== id),
    photoAsked: part.photoAsked.filter((one) => one !== id),
  };
}
