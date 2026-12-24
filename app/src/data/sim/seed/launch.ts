// The app on its launch day: a few cafés, none ranked, a handful of people, one challenge, one
// community that has not met yet and no season before this one. The preview page's "Launch day",
// and the nearly empty worlds the tests read. Everything is made by the rules the full world uses.
import { AYESHA, CITY, HINA, HIRA, MARGIN_NOTES } from '../../invented';
import { recordVisitCore } from '../rules/loyalty';
import { HOUR_MS, seasonKey } from '../time';
import { seedOwner } from '../owner';
import type { CommunitiesPart, FieldEntry, LoyaltyPart, Services, World } from '../types';
import { EMPTY_PAGES } from './pages';
import { daysBefore, EMPTY_INBOX, EMPTY_LOYALTY, seedWorld } from './world';

export type LaunchOptions = {
  /** The partner cafés, and how many reviews each has so far: 0 to 2. */
  cafes?: readonly (readonly [cafeId: string, reviews: number])[];
  /** Others with XP this season, beside Ayesha. */
  others?: number;
  /** Whether Ayesha has been scanned once, at Grove this morning. */
  checkedIn?: boolean;
  /** The challenges running, by id. */
  challenges?: readonly string[];
};

/** Four cafés in three neighbourhoods, none with the 5 reviews a rank needs. */
export const LAUNCH_CAFES = [
  ['grove-coffee', 0],
  ['juniper', 2],
  ['ferrow', 0],
  ['kiln-house', 1],
] as const;

/** What a first morning's drinks come to: 40 for a new café and 10 a drink. */
const OTHERS_XP = [100, 70, 50, 50];

export function launchWorld(
  start: number,
  offsetMs: number,
  services: Services = 'simulated',
  {
    cafes = LAUNCH_CAFES,
    others = OTHERS_XP.length,
    checkedIn = true,
    challenges = ['three-cafes'],
  }: LaunchOptions = {},
): World {
  const full = seedWorld(start, offsetMs, services);
  const ids = cafes.map(([id]) => id);

  // The first reviews of each café, from the days since it opened its card.
  const reviews = cafes.flatMap(([id, count]) =>
    full.reviews.reviews
      .filter((r) => r.cafeId === id)
      .slice(0, count)
      .map((r, k) => {
        const visited = daysBefore(start, k + 1, 11, 0);
        return {
          ...r,
          visitedAt: new Date(visited).toISOString(),
          at: new Date(visited + 2 * HOUR_MS).toISOString(),
        };
      }),
  );
  const only = ids.map((id) => {
    const stars = reviews.filter((r) => r.cafeId === id).map((r) => r.stars);
    return {
      id,
      reviews: stars.length,
      rating: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null,
    };
  });

  const morning = daysBefore(start, 0, 10, 0);
  const entries = OTHERS_XP.slice(0, others).map(
    // From field-1: the invented names, none of them hidden.
    (xp, i): FieldEntry => [`field-${i + 1}`, xp, morning - (i + 1) * 10 * 60_000],
  );
  let loyalty: LoyaltyPart = {
    ...EMPTY_LOYALTY,
    field: { season: seasonKey(CITY, start), entries },
    challenges: [...challenges],
  };
  if (checkedIn) {
    loyalty = recordVisitCore(
      loyalty,
      { accounts: full.auth.accounts, devices: full.auth.devices },
      {
        cafeId: 'grove-coffee',
        staffId: 'bilal',
        userId: AYESHA.id,
        method: 'pass',
        deviceId: null,
        codeWindow: null,
        drinks: 2,
      },
      morning,
    ).loyalty;
  }

  return {
    ...full,
    place: { location: { kind: 'spot' }, lastOn: { kind: 'spot' } },
    loyalty,
    inbox: EMPTY_INBOX,
    catalogue: { newCafes: ids, only },
    reviews: { ...full.reviews, reviews },
    communities: oneCommunity(full.communities, ids, start),
    season: { history: [], joined: {}, shown: {} },
    owner: { ...seedOwner(start), justAdded: ids },
    // Nobody has added anything to their page yet.
    pages: EMPTY_PAGES,
    hangouts: { ...full.hangouts, hangouts: [] },
  };
}

/** Margin Notes on its first day: Hira runs it and is its one member; nothing planned yet. */
function oneCommunity(
  part: CommunitiesPart,
  cafeIds: readonly string[],
  start: number,
): CommunitiesPart {
  const since = new Date(daysBefore(start, 3, 12, 0)).toISOString();
  return {
    ...part,
    communities: part.communities
      .filter((c) => c.id === MARGIN_NOTES)
      .map((c) => ({
        ...c,
        photos: 0,
        cafeIds: c.cafeIds.filter((id) => cafeIds.includes(id)),
        others: { members: 0, followers: 0 },
        pastEventsBefore: 0,
        createdAt: since,
      })),
    roles: [{ communityId: MARGIN_NOTES, userId: HIRA.id, role: 'organiser' }],
    memberships: [
      {
        communityId: MARGIN_NOTES,
        userId: HIRA.id,
        kind: 'member',
        since,
        alerts: { events: true, announcements: true },
      },
    ],
    people: {},
    nameAnswer: {},
    nameShown: {},
    events: [],
    rsvps: [],
    attendance: [],
    announcements: [],
    invites: part.invites.filter((i) => i.communityId === MARGIN_NOTES),
    welcome: {},
    reports: [],
    seasonBefore: {},
  };
}

/** Who has a role on launch day: Hina owns Grove, Hira runs Margin Notes. */
export const LAUNCH_ROLES = { owner: HINA.id, organiser: HIRA.id };
