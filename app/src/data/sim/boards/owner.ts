// Boards of page 14 (Café owner), each labelled by its number on the sheet (design/BOARDS.md).
// Hina owns Grove Coffee and is signed in on her own phone with her own number: no PIN. Second
// Draft has asked to hold its Sunday writing hours at Grove, as board 14.3 draws it.
import { lahore } from '../../../lib/lahore';
import { HINA, STAFF } from '../../invented';
import { playAsCustomer } from '../actions';
import { worldNow } from '../counter';
import { answerEvent, postEvent } from '../rules/communities';
import { loadWorld, updateWorld } from '../store';
import { DAY_MS, dayStart, HOUR_MS } from '../time';
import { board, fresh, GROVE, type BoardRoute, type BoardSection } from './kit';

const OWNER_ROUTE = '/owner/[cafeId]';

const owner = (path = '', params: Record<string, string> = {}): BoardRoute => ({
  pathname: `${OWNER_ROUTE}${path}`,
  params: { cafeId: GROVE, at: fresh(), ...params },
});

/** Hina on her own phone. */
const asHina = () => playAsCustomer(HINA.id);

/** Tariq, who owns both Lantern cafés, on his own phone: the café switch shows (14.1). */
async function asTariq() {
  const tariq = STAFF.find((s) => s.id === 'tariq')!;
  await loadWorld();
  updateWorld(({ auth }) => ({
    auth: auth.accounts.some((a) => a.id === tariq.userId)
      ? auth
      : {
          ...auth,
          accounts: [
            ...auth.accounts,
            {
              id: tariq.userId!,
              phone: '+923000000014',
              name: tariq.name,
              area: 'Gulberg III',
              showName: true,
              hiddenFromBoards: false,
              createdAt: auth.accounts[0]!.createdAt,
            },
          ],
        },
  }));
  await playAsCustomer(tariq.userId!);
}

/** Hina already accepted the request on the counter phone, with a double punch (14.3). */
async function hinaAccepted(eventId: string) {
  const world = await loadWorld();
  const now = worldNow(world);
  updateWorld(({ communities, inbox }) => {
    const done = answerEvent(
      communities,
      inbox,
      eventId,
      { accept: true, perk: 'double_punch' },
      'hina',
      now - 20 * 60_000,
    );
    return done.result.ok ? { communities: done.part, inbox: done.inbox ?? inbox } : null;
  });
}

/** Second Draft asks Grove for Sunday writing hours, the first Sunday a week or more away. */
async function secondDraftAsks(): Promise<string> {
  const world = await loadWorld();
  const now = worldNow(world);
  let day = dayStart(now) + 7 * DAY_MS;
  while (lahore(day).day !== 0) day += DAY_MS;
  let eventId = '';
  updateWorld(({ communities }) => {
    const done = postEvent(
      communities,
      {
        communityId: 'second-draft',
        cafeId: GROVE,
        title: 'Sunday writing hours',
        description: 'Two hours of quiet writing, then ten minutes to share a page.',
        startsAt: day + 11 * HOUR_MS,
        endsAt: day + 13 * HOUR_MS,
        capacity: 12,
        audience: 'open',
        approval: false,
        walkIns: true,
        repeat: 'none',
        note: 'We are quiet and stay about two hours. A long table would be ideal.',
      },
      'p:noor',
      now,
    );
    if (!done.result.ok) return null;
    eventId = done.result.eventIds[0] ?? '';
    return { communities: done.part };
  });
  return eventId;
}

/** Tuesday Boards asks for the same Sunday, after Second Draft: two requests wait at Grove. */
async function tuesdayBoardsAsks() {
  const now = worldNow(await loadWorld());
  let day = dayStart(now) + 7 * DAY_MS;
  while (lahore(day).day !== 0) day += DAY_MS;
  updateWorld(({ communities }) => {
    const done = postEvent(
      communities,
      {
        communityId: 'tuesday-boards',
        cafeId: GROVE,
        title: 'Board game afternoon',
        description: 'Short games for beginners. We bring the boards.',
        startsAt: day + 15 * HOUR_MS,
        endsAt: day + 17 * HOUR_MS,
        capacity: 16,
        audience: 'open',
        repeat: 'none',
        note: 'We need four small tables near each other.',
      },
      'p:kamran',
      now + 60_000,
    );
    return done.result.ok ? { communities: done.part } : null;
  });
}

/** Grove's review by Usman Tariq, without a reply; and Hira Javed's, which Grove reported. */
const USMAN = 'rv-grove-coffee-2';
const HIRA_REVIEW = 'rv-grove-coffee-3';

async function hiraReported() {
  const at = new Date(worldNow(await loadWorld())).toISOString();
  updateWorld(({ owner }) => ({
    owner: {
      ...owner,
      seq: owner.seq + 1,
      reports: [
        ...owner.reports,
        {
          id: `orp-${owner.seq + 1}`,
          reviewId: HIRA_REVIEW,
          cafeId: GROVE,
          staffId: 'hina',
          reason: 'Not about a visit to my café',
          note: '',
          at,
        },
      ],
    },
  }));
}

/** Grove was just added: no history, nobody scanned, so its first week shows (14.2). */
async function groveJustAdded() {
  await loadWorld();
  updateWorld(({ owner, catalogue, reviews }) => ({
    owner: { ...owner, justAdded: [...owner.justAdded, GROVE] },
    catalogue: { ...catalogue, newCafes: [...catalogue.newCafes, GROVE] },
    // Just added, so nobody has reviewed it yet.
    reviews: { ...reviews, reviews: reviews.reviews.filter((r) => r.cafeId !== GROVE) },
  }));
}

/** Hina has just saved Grove as a garden café, still in bottle green (14.9). */
async function savedGardenCafe() {
  const world = await loadWorld();
  const at = new Date(worldNow(world)).toISOString();
  updateWorld(({ owner }) => ({
    owner: {
      ...owner,
      looks: {
        ...owner.looks,
        [GROVE]: { look: { building: 'gardenCafe', paint: 'bottle' }, at, by: 'owner' },
      },
    },
  }));
}

export const OWNER_SECTIONS: BoardSection[] = [
  {
    title: '14 Café owner',
    note: 'Hina owns Grove Coffee and is signed in on her own phone. No PIN here.',
    boards: [
      board(
        '14.1 Manage café',
        async () => {
          await asHina();
          await secondDraftAsks();
        },
        () => owner(),
      ),
      board('14.1 Manage café: an owner of two cafés', asTariq, () =>
        owner('', { cafeId: 'lantern' }),
      ),
      board(
        '14.1 Manage café: two requests waiting',
        async () => {
          await asHina();
          await secondDraftAsks();
          await tuesdayBoardsAsks();
        },
        () => owner(),
      ),
      board(
        '14.2 Manage café: first week',
        async () => {
          await asHina();
          await groveJustAdded();
        },
        () => owner(),
      ),
      (() => {
        let eventId = '';
        return board(
          '14.3 Event request',
          async () => {
            await asHina();
            eventId = await secondDraftAsks();
          },
          () => owner('/request/[eventId]', { eventId }),
        );
      })(),
      (() => {
        let eventId = '';
        return board(
          '14.3 Event request: declining, a reason chosen',
          async () => {
            await asHina();
            eventId = await secondDraftAsks();
          },
          () => owner('/request/[eventId]', { eventId, decline: '1' }),
        );
      })(),
      (() => {
        let eventId = '';
        return board(
          '14.3 Event request: already answered on the counter phone',
          async () => {
            await asHina();
            eventId = await secondDraftAsks();
            await hinaAccepted(eventId);
          },
          () => owner('/request/[eventId]', { eventId }),
        );
      })(),
      board(
        "14.4 Your café's reviews",
        async () => {
          await asHina();
          await hiraReported();
        },
        () => owner('/reviews'),
      ),
      board('14.5 Reply to a review', asHina, () =>
        owner('/reviews/[reviewId]/reply', {
          reviewId: USMAN,
          draft:
            'Thank you, Usman. There is free parking behind the plaza after 5, next to the bank.',
        }),
      ),
      board('14.6 Report a review', asHina, () =>
        owner('/reviews/[reviewId]/report', { reviewId: HIRA_REVIEW }),
      ),
      board(
        '14.7 Report sent',
        async () => {
          await asHina();
          await hiraReported();
        },
        () => owner('/reviews/[reviewId]/report', { reviewId: HIRA_REVIEW, sent: '1' }),
      ),
      board('14.8 Icon and colour', asHina, () => owner('/look')),
      board('14.8 Icon and colour: a new look picked', asHina, () =>
        owner('/look', { building: 'roundCafe', paint: 'denim' }),
      ),
      board(
        '14.9 Icon and colour: saved',
        async () => {
          await asHina();
          await savedGardenCafe();
        },
        () => owner('/look', { saved: '1' }),
      ),
    ],
  },
];
