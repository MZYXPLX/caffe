// The person page's rules (7.12 to 7.32, D98, D117), as the server has them. Pure.
// - Up to 6 photos and 3 prompts of 80 characters. An answer has no phone number and no link.
// - A page set to "Only people in your hangouts" is private to everyone else (7.18), but a friend.
// - Either of two people hid or blocked the other: neither page opens.
// - The terms come before a first photo.
import { CITY, PAGE_PROMPTS } from '../../invented';
import {
  PAGE_LIMITS,
  type MeetingAccess,
  type MyPage,
  type PagePrompt,
  type PeopleResult,
  type PersonPage,
  type PersonReportReason,
} from '../../types/people';
import { initials } from '../../../lib/staffCopy';
import type { PagesPart, SimPage, World } from '../types';
import { showsName } from './communities';
import { areFriends } from './friends';
import { standingOf } from './loyalty';

/** The simulated terms' version, and the one a phone may accept. */
export const SIM_MEETING_TERMS = 'invented-1';

const NOTHING_ADDED: SimPage = { audience: 'everyone', photos: [], prompts: [] };
const ok: PeopleResult = { ok: true };
const no = (reason: string): PeopleResult => ({ ok: false, reason });

type Act = { part: PagesPart; result: PeopleResult };
const refuse = (part: PagesPart, reason: string): Act => ({ part, result: no(reason) });

export const pageOf = (part: PagesPart, id: string): SimPage => part.pages[id] ?? NOTHING_ADDED;
const photosOf = (page: SimPage) => page.photos.filter((p) => !p.gone);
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
        ? [{ id: c.id, name: c.name, kind: c.kind, shown: showsName(world.communities, id, c.id) }]
        : [];
    });

/** Either of the two hid or blocked the other. */
export function apart(world: World, a: string, b: string): boolean {
  const { hidden, blocks } = world.pages;
  const hid = (by: string, id: string) =>
    (hidden[by] ?? []).includes(id) || (world.reviews.hiddenAuthors[by] ?? []).includes(id);
  return (
    hid(a, b) ||
    hid(b, a) ||
    blocks.some((x) => (x.by === a && x.id === b) || (x.by === b && x.id === a))
  );
}

type Facts = Omit<Extract<PersonPage, { state: 'open' }>, 'state' | 'you' | 'photos' | 'prompts'>;

/** The facts of someone with an account in the world. */
function accountFacts(world: World, id: string, now: number): Facts | null {
  const account = world.auth.accounts.find((a) => a.id === id);
  if (!account) return null;
  const scans = world.loyalty.visits.filter(
    (v) => v.userId === id && v.method === 'pass' && !v.undoneAt,
  ).length;
  const before = world.pages.before[id] ?? { cafeVisits: 0, hangouts: 0 };
  const standing = standingOf(world.loyalty, id, CITY, now);
  const joinedAt = new Date(account.createdAt);
  return {
    name: account.name ?? 'A Commotion member',
    initials: initials(account.name ?? ''),
    scanned: scans + before.cafeVisits > 0,
    area: account.area,
    city: CITY,
    communities: joined(world, id).flatMap(({ shown, ...c }) => (shown ? [c] : [])),
    shared: [],
    season: account.hiddenFromBoards
      ? null
      : { xp: standing?.xp ?? 0, rank: standing?.rank ?? null },
    since: `${joinedAt.getFullYear()}-${String(joinedAt.getMonth() + 1).padStart(2, '0')}`,
    cafeVisits: scans + before.cafeVisits,
    hangouts: before.hangouts,
  };
}

/** Somebody the world only knows from a hangout. */
function metFacts(world: World, id: string): Facts | null {
  const met = world.pages.met[id];
  if (!met) return null;
  const { together: _together, communities, ...facts } = met;
  return {
    ...facts,
    initials: initials(met.name),
    city: met.area === null ? null : CITY,
    communities: communities.flatMap((one) => {
      const c = world.communities.communities.find((x) => x.id === one);
      return c ? [{ id: c.id, name: c.name, kind: c.kind }] : [];
    }),
    shared: [],
  };
}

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
  const facts = metFacts(world, id) ?? accountFacts(world, id, now);
  if (!facts || (id !== me && apart(world, me, id))) return { state: 'unavailable' };
  const page = pageOf(part, id);
  const together = part.met[id]?.together || areFriends(world, me, id);
  if (id !== me && page.audience === 'hangouts' && !together) {
    return { state: 'private', name: facts.name, initials: facts.initials };
  }
  const mine = joined(world, me).filter((c) => c.shown);
  return {
    ...facts,
    state: 'open',
    you: id === me,
    photos: photosOf(page).map((p) => ({ id: p.id, uri: uriOf(p.id) })),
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
    photos: photosOf(page).map((p) => ({ id: p.id, uri: uriOf(p.id) })),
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

export function addPhoto(part: PagesPart, me: string, id: string): Act {
  if (accessOf(part, me).terms) return refuse(part, 'terms');
  const { photos } = pageOf(part, me);
  if (photosOf(pageOf(part, me)).length >= PAGE_LIMITS.photos) return refuse(part, 'six_photos');
  return withPage(part, me, { photos: [...photos.filter((p) => !p.gone), { id }] });
}

function markPhoto(part: PagesPart, me: string, id: string, gone: boolean): Act {
  const { photos } = pageOf(part, me);
  if (!photos.some((p) => p.id === id)) return refuse(part, 'not_found');
  return withPage(part, me, { photos: photos.map((p) => (p.id === id ? { id, gone } : p)) });
}
export const removePhoto = (part: PagesPart, me: string, id: string) =>
  markPhoto(part, me, id, true);
export const restorePhoto = (part: PagesPart, me: string, id: string) =>
  markPhoto(part, me, id, false);

export function orderPhotos(part: PagesPart, me: string, ids: string[]): Act {
  const page = pageOf(part, me);
  const now = photosOf(page).map((p) => p.id);
  const sameOnes = ids.length === now.length && now.every((id) => ids.includes(id));
  if (!sameOnes) return refuse(part, 'changed');
  return withPage(part, me, {
    photos: [...ids.map((id) => ({ id })), ...page.photos.filter((p) => p.gone)],
  });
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

export function answerAsk(part: PagesPart, id: string, accept: boolean): Act {
  const ask = part.asks.find((a) => a.id === id);
  if (!ask || ask.withdrawn) return refuse(part, 'changed');
  if (accept && ask.full) return refuse(part, 'full');
  return {
    part: {
      ...part,
      asks: part.asks.map((a) =>
        a.id === id ? { ...a, answer: accept ? ('accepted' as const) : ('declined' as const) } : a,
      ),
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
