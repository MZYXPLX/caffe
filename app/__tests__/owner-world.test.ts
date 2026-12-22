// The café owner's part of the simulated world (page 14) against its rules: only the owner sees
// it, the last 7 full days against the 7 before, the first week until the first scan, one reply
// per review up to 300 characters, a report once per review that leaves it up, and the look once
// every 30 days, shown everywhere once saved.
import { exploreOf, type View } from '../src/data/sim/read';
import {
  dressLooks,
  inFirstWeek,
  lookViewOf,
  manageCafeOf,
  nextLookChange,
  ownedCafes,
  ownerOf,
  ownerReviewsOf,
  reportAsOwner,
  saveLook,
  setReply,
  weekNumbers,
} from '../src/data/sim/owner';
import { DAY_MS } from '../src/data/sim/time';
import type { SimVisit, World } from '../src/data/sim/types';
import { boardView, BOARD_START } from '../testing/world';

const NOW = BOARD_START;
const GROVE = 'grove-coffee';
const USMAN = 'rv-grove-coffee-2';
const ZAINAB = 'rv-grove-coffee-1';

const as = (world: World, userId: string): World => ({
  ...world,
  auth: { ...world.auth, session: { userId, deviceId: 'test-device' } },
});

const base = boardView().world;
const hina = as(base, 'hina');
const view = (world: World, now = NOW): View => ({ world, now, position: null });

function visitAt(at: number, drinks = 2): SimVisit {
  return {
    id: `t-${at}`,
    userId: 'ayesha',
    cafeId: GROVE,
    brandId: 'grove',
    staffId: 'bilal',
    drinks,
    method: 'pass',
    deviceId: null,
    codeWindow: null,
    at: new Date(at).toISOString(),
    undoneAt: null,
    undoneStaffId: null,
    punchesNet: drinks,
    rewardIds: [],
  };
}

const withVisits = (world: World, visits: SimVisit[]): World => ({
  ...world,
  loyalty: { ...world.loyalty, visits: [...world.loyalty.visits, ...visits] },
});

describe('who is the owner', () => {
  test('Hina owns Grove; Ayesha and the baristas do not', () => {
    expect(ownerOf('hina', GROVE)?.id).toBe('hina');
    expect(ownerOf('ayesha', GROVE)).toBeNull();
    expect(ownerOf(null, GROVE)).toBeNull();
    expect(ownedCafes('hina')).toEqual([{ id: GROVE, name: 'Grove Coffee' }]);
    expect(ownedCafes('ayesha')).toEqual([]);
  });

  test('nobody else reads Manage café, the reviews or the look', () => {
    const ayesha = view(base);
    expect(manageCafeOf(ayesha, GROVE)).toBeNull();
    expect(ownerReviewsOf(ayesha, GROVE, 'all')).toBeNull();
    expect(lookViewOf(ayesha, GROVE)).toBeNull();
    expect(manageCafeOf(view(hina), 'juniper')).toBeNull();
  });
});

describe('the numbers (14.1)', () => {
  test('on the first day they are the board’s week, against the week before', () => {
    const week = weekNumbers(hina, GROVE, NOW);
    expect(week.visits).toEqual({ now: 186, before: 172 });
    expect(week.punches).toEqual({ now: 241, before: 232 });
    expect(week.rewards).toEqual({ now: 19, before: 22 });
    expect(week.newCards).toEqual({ now: 23, before: 18 });
    expect(week.days.map((d) => d.visits)).toEqual([31, 38, 35, 19, 18, 21, 24]);
  });

  test('today counts once it is over: a scan shows the next day', () => {
    const world = withVisits(hina, [visitAt(NOW + 60_000, 3)]);
    expect(weekNumbers(world, GROVE, NOW + 2 * 60_000).visits.now).toBe(186);
    const tomorrow = NOW + DAY_MS;
    const next = weekNumbers(world, GROVE, tomorrow);
    expect(next.days.at(-1)!.visits).toBe(1);
    expect(next.punches.now).toBeGreaterThanOrEqual(3);
  });

  test('a double punch event adds its second punch per drink to Punches given', () => {
    const visit = visitAt(NOW + 60_000, 3);
    const plain = withVisits(hina, [visit]);
    const event = plain.communities.events[0]!;
    const atEvent = (perk: 'none' | 'double_punch'): World => ({
      ...plain,
      communities: {
        ...plain.communities,
        events: plain.communities.events.map((e) => (e.id === event.id ? { ...e, perk } : e)),
        attendance: [
          ...plain.communities.attendance,
          {
            eventId: event.id,
            userId: visit.userId,
            visitId: visit.id,
            walkIn: false,
            xp: 30,
            noXp: null,
            at: visit.at,
          },
        ],
      },
    });
    const tomorrow = NOW + DAY_MS;
    const drinksOnly = weekNumbers(plain, GROVE, tomorrow).punches.now;
    expect(weekNumbers(atEvent('none'), GROVE, tomorrow).punches.now).toBe(drinksOnly);
    expect(weekNumbers(atEvent('double_punch'), GROVE, tomorrow).punches.now).toBe(drinksOnly + 3);
  });

  test('an undone visit does not count', () => {
    const undone = { ...visitAt(NOW + 60_000), undoneAt: new Date(NOW + 120_000).toISOString() };
    const world = withVisits(hina, [undone]);
    expect(weekNumbers(world, GROVE, NOW + DAY_MS).days.at(-1)!.visits).toBe(0);
  });

  test('Manage café counts requests waiting, reviews without a reply and the staff', () => {
    const manage = manageCafeOf(view(hina), GROVE)!;
    expect(manage.firstWeek).toBe(false);
    expect(manage.staffId).toBe('hina');
    expect(manage.requests!.count).toBe(0);
    expect(manage.reviews.noReply).toBe(2);
    expect(manage.staff).toEqual(['Bilal Ahmed', 'Sana Javed']);
    expect(manage.punchCard).toMatch(/^6 punches = /);
  });
});

describe('the first week (14.2)', () => {
  const added: World = { ...hina, owner: { ...hina.owner, justAdded: [GROVE] } };

  test('a café just added has no numbers until its first scan', () => {
    expect(inFirstWeek(added, GROVE)).toBe(true);
    expect(manageCafeOf(view(added), GROVE)!.firstWeek).toBe(true);
  });

  test('the first scan ends it', () => {
    const scanned = withVisits(added, [visitAt(NOW + 60_000)]);
    expect(inFirstWeek(scanned, GROVE)).toBe(false);
  });
});

describe('replies (14.5)', () => {
  test('one reply per review, up to 300 characters, editable and removable', () => {
    const posted = setReply(hina, USMAN, '  Thank you, Usman.  ', NOW);
    expect('reason' in posted).toBe(false);
    if ('reason' in posted) return;
    const after = posted.reviews.reviews.find((r) => r.id === USMAN)!;
    expect(after.reply).toBe('Thank you, Usman.');
    expect(posted.reviews.reviews.filter((r) => r.id === USMAN)).toHaveLength(1);

    const world = { ...hina, reviews: posted.reviews };
    const edited = setReply(world, USMAN, 'Thanks again.', NOW);
    if ('reason' in edited) throw new Error(edited.reason);
    expect(edited.reviews.reviews.find((r) => r.id === USMAN)!.reply).toBe('Thanks again.');

    const removed = setReply({ ...world, reviews: edited.reviews }, USMAN, null, NOW);
    if ('reason' in removed) throw new Error(removed.reason);
    expect(removed.reviews.reviews.find((r) => r.id === USMAN)!.reply).toBeNull();
  });

  test('too long, empty or not the owner: refused', () => {
    expect(setReply(hina, USMAN, 'x'.repeat(301), NOW)).toEqual({ reason: 'length' });
    expect(setReply(hina, USMAN, '   ', NOW)).toEqual({ reason: 'length' });
    expect('reason' in setReply(hina, USMAN, 'x'.repeat(300), NOW)).toBe(false);
    expect(setReply(base, USMAN, 'Hello', NOW)).toEqual({ reason: 'not_owner' });
  });

  test('a customer in the world gets a push; an invented reviewer has no phone', () => {
    const withAyesha: World = {
      ...hina,
      reviews: {
        ...hina.reviews,
        reviews: hina.reviews.reviews.map((r) =>
          r.id === USMAN ? { ...r, authorId: 'ayesha' } : r,
        ),
      },
    };
    const done = setReply(withAyesha, USMAN, 'Thank you.', NOW);
    if ('reason' in done) throw new Error(done.reason);
    const push = done.inbox.pushes.at(-1)!;
    expect(push).toMatchObject({ userId: 'ayesha', kind: 'review', body: 'Thank you.' });
    const quiet = setReply(hina, USMAN, 'Thank you.', NOW);
    if ('reason' in quiet) throw new Error(quiet.reason);
    expect(quiet.inbox).toBe(hina.inbox);
  });
});

describe('reports (14.6)', () => {
  test('once per review; the review stays up and shows as reported', () => {
    const owner = reportAsOwner(hina, ZAINAB, 'Fake or spam', 'note', NOW);
    if ('reason' in owner) throw new Error(owner.reason);
    const world = { ...hina, owner };
    const all = ownerReviewsOf(view(world), GROVE, 'all')!;
    expect(all.reviews.find((r) => r.id === ZAINAB)?.reported).toBe(true);
    expect(ownerReviewsOf(view(world), GROVE, 'reported')!.reviews.map((r) => r.id)).toEqual([
      ZAINAB,
    ]);
    expect(reportAsOwner(world, ZAINAB, 'Fake or spam', '', NOW)).toEqual({ reason: 'already' });
  });

  test('a reason from the list only, and only the owner', () => {
    expect(reportAsOwner(hina, ZAINAB, 'Low score' as never, '', NOW)).toEqual({
      reason: 'no_reason',
    });
    expect(reportAsOwner(base, ZAINAB, 'Fake or spam', '', NOW)).toEqual({ reason: 'not_owner' });
  });

  test('the filters: no reply yet first, then the newest', () => {
    const reviews = ownerReviewsOf(view(hina), GROVE, 'all')!;
    expect(reviews.counts).toEqual({ noReply: 2, all: 5, reported: 0 });
    expect(reviews.reviews[0]!.reply).toBeNull();
    expect(ownerReviewsOf(view(hina), GROVE, 'noReply')!.reviews.every((r) => !r.reply)).toBe(true);
  });
});

describe('the look (14.8, 14.9)', () => {
  const garden = { building: 'gardenCafe', paint: 'bottle' } as const;

  test('saved, it shows everywhere, the map included', () => {
    const done = saveLook(hina, 'hina', GROVE, garden, NOW);
    if ('reason' in done) throw new Error(done.reason);
    const world = { ...hina, owner: done.part };
    const explore = dressLooks(exploreOf(view(world)), done.part.looks)!;
    expect(explore.cafes.find((c) => c.id === GROVE)?.look).toEqual(garden);
    expect(explore.cafes.find((c) => c.id === 'juniper')?.look).not.toEqual(garden);
    expect(lookViewOf(view(world), GROVE)!.look).toEqual(garden);
  });

  test('once every 30 days for the owner, with the next date', () => {
    const done = saveLook(hina, 'hina', GROVE, garden, NOW);
    if ('reason' in done) throw new Error(done.reason);
    expect(done.nextChangeAt).toBe(new Date(NOW + 30 * DAY_MS).toISOString());
    const world = { ...hina, owner: done.part };
    const kiosk = { building: 'kiosk', paint: 'denim' } as const;
    expect(saveLook(world, 'hina', GROVE, kiosk, NOW + 29 * DAY_MS)).toEqual({
      reason: 'too_soon',
    });
    expect('reason' in saveLook(world, 'hina', GROVE, kiosk, NOW + 30 * DAY_MS)).toBe(false);
  });

  test('the Commotion team’s change does not hold the owner back', () => {
    const team: World = {
      ...hina,
      owner: {
        ...hina.owner,
        looks: { [GROVE]: { look: garden, at: new Date(NOW).toISOString(), by: 'team' } },
      },
    };
    expect(nextLookChange(team, GROVE, NOW)).toBeNull();
  });

  test('the same look, an unknown one, or not the owner: refused', () => {
    expect(saveLook(hina, 'hina', GROVE, { building: 'cornerShop', paint: 'bottle' }, NOW)).toEqual(
      { reason: 'same_look' },
    );
    expect(
      saveLook(hina, 'hina', GROVE, { building: 'castle', paint: 'bottle' } as never, NOW),
    ).toEqual({ reason: 'no_such_look' });
    expect(saveLook(base, 'ayesha', GROVE, garden, NOW)).toEqual({ reason: 'not_owner' });
  });

  test('dressing leaves values without a saved look alone', () => {
    const value = { cafes: [{ id: GROVE, look: { building: 'kiosk', paint: 'brick' } }] };
    expect(dressLooks(value, {})).toBe(value);
  });
});
