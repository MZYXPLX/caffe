// The season and challenges of the simulated world (page 11, N8): the board and its order, hidden
// people, challenges that pay once and close with their season, past seasons and the result that
// opens by itself once. Run on the seeded world of the boards: 5 pm on 15 Dec 2026.
import {
  challengeDetailOf,
  pastSeasonsOf,
  resultToOpenOf,
  seasonChallengesOf,
  seasonPeopleOf,
  seasonResultOf,
  type View,
} from '../src/data/sim/read';
import {
  passPayload,
  seasonBoard,
  staffRecordVisit,
  staffUndoVisit,
  type People,
  type Shift,
} from '../src/data/sim/rules/loyalty';
import { HIDDEN_NAME, markResultShown, nameOnBoard } from '../src/data/sim/rules/season';
import { POSITION } from '../src/data/invented';
import { cityOf, exploreOf, rankedOf } from '../src/data/sim/read';
import { mapOrder } from '../src/lib/map/cafes';
import { seedWorld } from '../src/data/sim/seed';
import { signInAs } from '../src/data/sim/rules/auth';
import { seasonKey, windowOf } from '../src/data/sim/time';
import type { LoyaltyPart, World } from '../src/data/sim/types';
import { lahore, lahoreMoment } from '../src/lib/lahore';
import { BOARD_START } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const START = BOARD_START;
const seeded = seedWorld(START, 0);
const people: People = { accounts: seeded.auth.accounts, devices: seeded.auth.devices };

const GROVE: Shift = { cafeId: 'grove-coffee', staffId: 'bilal' };
const JUNIPER: Shift = { cafeId: 'juniper', staffId: 'juniper-barista' };
const SALTBOX: Shift = { cafeId: 'saltbox', staffId: 'saltbox-barista' };
const TIDEWATER: Shift = { cafeId: 'tidewater', staffId: 'tidewater-barista' };

const deviceOf = (userId: string) =>
  people.devices.find((d) => d.userId === userId && d.revokedAt === null)!;
const record = (loyalty: LoyaltyPart, shift: Shift, drinks: number, at: number, who = 'ayesha') =>
  staffRecordVisit(loyalty, people, shift, passPayload(deviceOf(who), windowOf(at)), drinks, at);
const later = (windows: number) => START + windows * 30_000;

const view = (world: World = seeded, now = START): View => ({ world, now, position: null });
/** Where the boards stand Ayesha, in Gulberg III. */
const here = (world: World = seeded): View => ({ ...view(world), position: POSITION });
const withLoyalty = (loyalty: LoyaltyPart): World => ({ ...seeded, loyalty });
const as = (world: World, userId: string): World => ({
  ...world,
  auth: signInAs(world.auth, userId, START),
});
const xpOf = (loyalty: LoyaltyPart, userId: string, at = START) =>
  seasonBoard(loyalty, seasonKey('Lahore', at), at).find((t) => t.userId === userId)?.xp ?? 0;

/** 10 am on a day of January 2027. */
const jan = (day: number, hour = 10) => lahoreMoment(2027, 0, day, hour, 0);

describe('11.1 the board', () => {
  const board = seasonPeopleOf(view());

  it('is this month in Lahore, with the days left', () => {
    expect(board).toMatchObject({ id: '2026-12', city: 'Lahore', month: 'December', daysLeft: 16 });
  });

  it('shows the top three, then the people above and below you', () => {
    expect(board.top.map((p) => [p.rank, p.name, p.xp])).toEqual([
      [1, 'Hamza Butt', 2480],
      [2, 'Mahnoor Sheikh', 2315],
      [3, 'Usman Tariq', 2190],
    ]);
    expect(board.list[0]!.rank).toBe(4);
    expect(board.list.slice(42, 45).map((p) => [p.rank, p.name, p.xp, p.you])).toEqual([
      [46, 'Fatima Malik', 920, false],
      [47, 'Ayesha Rana', 890, true],
      [48, 'Saad Chaudhry', 875, false],
    ]);
    expect(board.you).toMatchObject({ kind: 'ranked', ahead: { rank: 46, xp: 30 } });
  });

  it('still shows a hidden person to themselves, and hides them from everyone else', () => {
    const accounts = seeded.auth.accounts.map((a) =>
      a.id === 'ayesha' ? { ...a, hiddenFromBoards: true } : a,
    );
    const hiding: World = { ...seeded, auth: { ...seeded.auth, accounts } };
    expect(seasonPeopleOf(view(hiding)).you).toMatchObject({
      kind: 'ranked',
      place: { name: 'Ayesha Rana', xp: 890, hidden: false },
    });
    expect(nameOnBoard(accounts, 'ayesha', 'hira')).toEqual({ name: HIDDEN_NAME, hidden: true });
    expect(nameOnBoard(accounts, 'ayesha', null)).toEqual({ name: HIDDEN_NAME, hidden: true });
    expect(HIDDEN_NAME).toBe('A Commotion member');
  });

  it('says "Check in once to join" to someone with no XP yet', () => {
    const hina = seasonPeopleOf(view(as(seeded, 'hina')));
    expect(hina.you).toEqual({ kind: 'notYet', name: 'Hina Saleem' });
    expect(hina.list.some((p) => p.you)).toBe(false);
  });

  it('keeps the place and XP of people who hide, without their names', () => {
    const all = seasonBoard(seeded.loyalty, seasonKey('Lahore', START), START);
    expect(all[4]).toMatchObject({ userId: 'field-5' });
    expect(all[4]!.xp).toBeGreaterThan(0);
    expect(nameOnBoard(seeded.auth.accounts, 'field-5', 'ayesha')).toEqual({
      name: HIDDEN_NAME,
      hidden: true,
    });
    // 86 invented people, Ayesha and Hira.
    expect(board.people).toBe(88);
  });
});

describe('the order of the board', () => {
  it('puts the most XP first, and on a tie whoever reached it first', () => {
    const loyalty: LoyaltyPart = {
      ...seeded.loyalty,
      field: {
        season: 'Lahore:2026-12',
        entries: [
          ['field-1', 500, 3000],
          ['field-2', 500, 1000],
          ['field-3', 700, 5000],
        ],
      },
      xp: [],
    };
    expect(seasonBoard(loyalty, 'Lahore:2026-12').map((t) => t.userId)).toEqual([
      'field-3',
      'field-2',
      'field-1',
    ]);
  });

  it('moves you up as your XP passes the place above', () => {
    // 4 drinks at Grove: 3 count today, 30 XP, which ties #46 on 920 but reaches it later.
    const tie = record(seeded.loyalty, GROVE, 4, START).loyalty;
    expect(xpOf(tie, 'ayesha')).toBe(920);
    const board = seasonPeopleOf(view(withLoyalty(tie)));
    expect(board.you).toMatchObject({ place: { rank: 47 }, ahead: { rank: 45, xp: 15 } });
  });
});

describe('11.3 challenges', () => {
  it('starts as board 11.3 draws it: one complete, 80 XP earned, finished ones last', () => {
    const list = seasonChallengesOf(view())!;
    expect(list.xpEarned).toBe(80);
    expect(list.challenges.map((c) => [c.id, c.done, c.goal, c.completedAt !== null])).toEqual([
      ['neighbourhoods', 3, 5, false],
      ['three-cafes', 1, 3, false],
      ['early-bird', 4, 4, true],
    ]);
  });

  it('pays a challenge once, in the visit that completes it', () => {
    // Ferrow is Ayesha's first new café this month: Juniper is the second, Saltbox the third.
    const second = record(seeded.loyalty, JUNIPER, 1, START);
    expect((second.result.xp as Record<string, number>).challenge).toBeUndefined();
    const third = record(second.loyalty, SALTBOX, 1, later(2));
    expect(third.result).toMatchObject({ xp: { challenge: 100 } });
    const fourth = record(third.loyalty, TIDEWATER, 1, later(4));
    expect(fourth.result).toMatchObject({ xp: { drinks: 10, first_visit: 40 } });
    expect((fourth.result.xp as Record<string, number>).challenge).toBeUndefined();
    const paid = fourth.loyalty.xp.filter((r) => r.source === 'challenge');
    expect(paid.map((r) => r.challenge)).toEqual(['early-bird', 'three-cafes']);
  });

  it('takes the XP back when the visit that completed it is undone, and pays again later', () => {
    const second = record(seeded.loyalty, JUNIPER, 1, START);
    const third = record(second.loyalty, SALTBOX, 1, later(2));
    const undone = staffUndoVisit(
      third.loyalty,
      people,
      SALTBOX,
      third.result.visit_id as string,
      later(3),
    );
    expect(undone.result).toMatchObject({ status: 'undone', xp_removed: 150 });
    expect(seasonChallengesOf(view(withLoyalty(undone.loyalty)))!.xpEarned).toBe(80);
    const again = record(undone.loyalty, SALTBOX, 1, later(4));
    expect(again.result).toMatchObject({ xp: { challenge: 100 } });
  });

  it('closes an unfinished challenge with its season: the next starts from zero', () => {
    // Ayesha reaches her fourth neighbourhood on 2 January: December stays at 3 of 5, unpaid.
    const january = record(seeded.loyalty, TIDEWATER, 1, jan(2));
    const inJanuary = seasonChallengesOf(view(withLoyalty(january.loyalty), jan(2)))!;
    expect(inJanuary.challenges.find((c) => c.id === 'neighbourhoods')).toMatchObject({ done: 1 });
    expect(inJanuary.xpEarned).toBe(0);
    expect(january.loyalty.xp.filter((r) => r.source === 'challenge')).toHaveLength(1);
  });
});

describe('11.4 one challenge', () => {
  it('lists each step, where it was earned, and the cafés that still count', () => {
    const detail = challengeDetailOf(here(), 'neighbourhoods')!;
    expect(detail.steps).toEqual([
      { label: 'Gulberg III', earned: 'Grove · 2 Dec' },
      { label: 'Garden Town', earned: 'Kiln House · 3 Dec' },
      { label: 'Model Town', earned: 'Ferrow · 9 Dec' },
      // The two nearest neighbourhoods not visited yet.
      { label: 'Cantt', earned: null },
      { label: 'Johar Town', earned: null },
    ]);
    // The nearest café in each of them.
    expect(detail.cafes.map((c) => [c.cafe.name, c.cafe.area])).toEqual([
      ['Owlet', 'Cantt'],
      ['Cinderwick', 'Johar Town'],
    ]);
  });

  it('lists no cafés for a challenge that is complete', () => {
    const done = challengeDetailOf(view(), 'early-bird')!;
    expect(done.challenge.completedAt).not.toBeNull();
    expect(done.cafes).toEqual([]);
    expect(done.steps).toHaveLength(4);
  });

  it('is nothing for a challenge that does not exist', () => {
    expect(challengeDetailOf(view(), 'nothing')).toBeNull();
  });
});

describe('a season is one calendar month, and XP starts again at 0', () => {
  it('gives January its own board, with nothing from December', () => {
    const january = record(seeded.loyalty, GROVE, 1, jan(2));
    expect(xpOf(january.loyalty, 'ayesha', jan(2))).toBe(10);
    expect(xpOf(january.loyalty, 'ayesha', START)).toBe(890);
  });

  it('lets the others earn through the month: few on the 1st, more by the 16th', () => {
    const early = seasonBoard(seeded.loyalty, 'Lahore:2027-01', jan(1, 0) + 60_000);
    const mid = seasonBoard(seeded.loyalty, 'Lahore:2027-01', jan(16));
    expect(early.reduce((s, t) => s + t.xp, 0)).toBeLessThan(mid.reduce((s, t) => s + t.xp, 0));
    expect(mid[0]!.xp).toBeGreaterThan(900);
    expect(mid[0]!.xp).toBeLessThan(2000);
  });
});

describe('11.5 past seasons and 11.6 the result', () => {
  it("starts with November, Ayesha's first season", () => {
    const past = pastSeasonsOf(view())!;
    expect(past.seasons.map((s) => [s.month, s.rank, s.xp, s.topXp])).toEqual([
      ['November', 52, 760, 2610],
    ]);
    expect(past).toMatchObject({ bestRank: 52, challengesDone: 4 });
    expect(lahore(new Date(past.joinedOn!)).date).toBe(3);
    expect(past.current.month).toBe('December');
  });

  it("opens December's result by itself once, the first time after the month ends", () => {
    expect(resultToOpenOf(view())).toBeNull();
    const opened = resultToOpenOf(view(seeded, jan(1)));
    expect(opened).toBe('2026-12');
    const shown: World = {
      ...seeded,
      season: markResultShown(seeded.season, 'ayesha', 'Lahore:2026-12'),
    };
    expect(resultToOpenOf(view(shown, jan(1)))).toBeNull();
    // It still lives in Past seasons.
    expect(pastSeasonsOf(view(shown, jan(1)))!.seasons.map((s) => s.month)).toEqual([
      'December',
      'November',
    ]);
  });

  it('does not open for someone with no XP last month', () => {
    expect(resultToOpenOf(view(as(seeded, 'hina'), jan(1)))).toBeNull();
  });

  it('gives the place and XP, the month before, what you did and the top three', () => {
    const result = seasonResultOf(view(seeded, jan(1)), '2026-12')!;
    expect(result).toMatchObject({
      month: 'December',
      rank: 47,
      xp: 890,
      before: { month: 'November', rank: 52 },
      best: true,
      cafes: 4,
      challenges: 1,
      events: 0,
      nextMonth: 'January',
    });
    expect(result.top.map((p) => p.name)).toEqual(['Hamza Butt', 'Mahnoor Sheikh', 'Usman Tariq']);
  });

  it('counts the events attended from scans, with or without XP', () => {
    const scanned = (eventId: string, at: number, xp: number) => ({
      eventId,
      userId: 'ayesha',
      visitId: `v-${eventId}`,
      walkIn: false,
      xp,
      noXp: xp ? null : ('organiser' as const),
      at: new Date(at).toISOString(),
    });
    const went: World = {
      ...seeded,
      communities: {
        ...seeded.communities,
        attendance: [
          ...seeded.communities.attendance,
          scanned('ev-a', START, 30),
          scanned('ev-b', START + 3_600_000, 0),
          // January's counts in January.
          scanned('ev-c', jan(2), 30),
        ],
      },
    };
    expect(seasonResultOf(view(went, jan(5)), '2026-12')!.events).toBe(2);
  });

  it('still shows a hidden person their own result', () => {
    const hiding: World = {
      ...seeded,
      auth: {
        ...seeded.auth,
        accounts: seeded.auth.accounts.map((a) =>
          a.id === 'ayesha' ? { ...a, hiddenFromBoards: true } : a,
        ),
      },
    };
    expect(seasonResultOf(view(hiding, jan(1)), '2026-12')).toMatchObject({ rank: 47, xp: 890 });
  });

  it('has no result for a month not over yet, or one that is not a month', () => {
    expect(seasonResultOf(view(), '2026-12')).toBeNull();
    expect(seasonResultOf(view(), 'soon')).toBeNull();
  });
});

describe('the map’s cyan follows the real challenges (D107)', () => {
  const ayesha = as(seeded, 'ayesha');
  const marked = (v: View) => new Set(cityOf(v).cafes.flatMap((c) => (c.challenge ? [c.id] : [])));
  const title = (v: View, id: string) => cityOf(v).cafes.find((c) => c.id === id)!.challengeTitle;

  it('colours only as many cafés as are left to do, named by the first challenge', () => {
    // Two new cafés and two neighbourhoods. Early bird is done.
    expect([...marked(here(ayesha))].sort()).toEqual(['cinderwick', 'juniper', 'owlet', 'saltbox']);
    expect(title(here(ayesha), 'juniper')).toBe('Try 3 partner cafés you have not visited');
  });

  it('takes the best ranked with location off, one in each neighbourhood', () => {
    const off = view(ayesha);
    const been = new Set(['grove-coffee', 'lantern', 'oakline', 'ferrow', 'kiln-house']);
    const best = mapOrder(cityOf(off)).filter((c) => !been.has(c.id));
    const names = (id: string) => challengeDetailOf(off, id)!.cafes.map((c) => c.cafe.id);
    expect(names('three-cafes')).toEqual(best.slice(0, 2).map((c) => c.id));
    const areas = challengeDetailOf(off, 'neighbourhoods')!.cafes.map((c) => c.cafe.area);
    expect(new Set(areas).size).toBe(2);
  });

  it('is the list 11.4 reads, and the same on the map and the city list', () => {
    for (const v of [here(ayesha), view(ayesha)]) {
      const listed = ['three-cafes', 'neighbourhoods'].flatMap((id) =>
        challengeDetailOf(v, id)!.cafes.map((c) => c.cafe.id),
      );
      expect(new Set(listed)).toEqual(marked(v));
      const city = marked(v);
      for (const c of exploreOf(v).cafes) expect(c.challenge).toBe(city.has(c.id));
      for (const c of rankedOf(v, { kind: 'city' })!.cafes)
        expect(c.challenge).toBe(city.has(c.id));
    }
  });

  it('colours nothing for nobody signed in, and no more than is left for someone new', () => {
    const nobody: World = { ...seeded, auth: { ...seeded.auth, session: null } };
    expect(marked(here(nobody)).size).toBe(0);
    // Hina has not checked in: 5 neighbourhoods, 3 new cafés and 4 mornings are left.
    const hina = marked(here(as(seeded, 'hina')));
    expect(hina.size).toBeGreaterThanOrEqual(5);
    expect(hina.size).toBeLessThanOrEqual(12);
  });
});
