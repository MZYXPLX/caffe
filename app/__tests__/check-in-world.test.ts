// "Check in", friends at a café, and the review after a check-in, in the invented world: the server's
// rules (docs/contracts/check-in.md).
import { AYESHA, CITY_CAFES, HINA, HIRA, OMAR_PAGE } from '../src/data/invented';
import { loadWorld, simSource } from '../src/data/sim';
import { endFriendship } from '../src/data/sim/rules/friends';
import { signInAs } from '../src/data/sim/rules/auth';
import { forgetWorldForTests, resetWorld, updateWorld } from '../src/data/sim/store';
import { DAY_MS, HOUR_MS } from '../src/data/sim/time';
import type { CheckInResult } from '../src/data/types/checkIn';
import { lahore } from '../src/lib/lahore';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const FERN = 'fernhouse';
const GROVE = 'grove-coffee';
const { checkIn, friends } = simSource;
const others = CITY_CAFES.map((c) => c.id).filter((id) => id !== FERN && id !== GROVE);

const as = (id: string) =>
  updateWorld(({ auth }) => ({ auth: signInAs(auth, id, simSource.now().getTime()) }));
const later = (ms: number) =>
  updateWorld(({ clock }) => ({ clock: { offsetMs: clock.offsetMs + ms } }));
const got = (result: CheckInResult) => {
  if (!result.ok) throw new Error(result.reason);
  return result.checkIn;
};
const reason = (result: CheckInResult) => (result.ok ? null : result.reason);
/** Who this person sees, and where: "Omar at Fernhouse". */
const seen = async () =>
  (await checkIn.friends())?.map((f) => `${f.person.name} at ${f.cafe.name}`) ?? null;
const review = { stars: 4, parts: {}, tags: [], text: 'Good beans.' };

beforeEach(async () => {
  forgetWorldForTests();
  await loadWorld();
  await resetWorld();
});

describe('checking in', () => {
  it('is one at a time, asks once whether friends may see it, and ends after two hours', async () => {
    expect(await checkIn.mine()).toBeNull();
    const made = got(await checkIn.checkIn(FERN, 'a'));
    expect(made).toMatchObject({ id: 'a', cafe: { id: FERN }, share: null, on: true });
    expect(Date.parse(made.until) - Date.parse(made.at)).toBe(2 * HOUR_MS);
    // The same tap again, and one more while still here.
    expect(got(await checkIn.checkIn(FERN, 'a'))).toEqual(made);
    expect(got(await checkIn.checkIn(FERN, 'b')).id).toBe('a');
    expect(got(await checkIn.share('a', false)).share).toBe(false);
    expect((await checkIn.mine())?.share).toBe(false);
    // Elsewhere ends it, and asks again.
    expect(got(await checkIn.checkIn(GROVE, 'c')).share).toBeNull();
    expect((await checkIn.mine())?.cafe.id).toBe(GROVE);
    expect(reason(await checkIn.share('a', true))).toBe('over');
    expect(got(await checkIn.checkIn(FERN, 'a')).on).toBe(false);
    later(2 * HOUR_MS + 1);
    expect(await checkIn.mine()).toBeNull();
  });

  it('ends on "I\'ve left"', async () => {
    await checkIn.checkIn(FERN, 'a');
    expect((await checkIn.leave('not this one'))?.id).toBe('a');
    expect(await checkIn.leave('a')).toBeNull();
    expect(await checkIn.mine()).toBeNull();
  });

  it('is for five cafés a day', async () => {
    for (const [i, id] of others.slice(0, 5).entries()) got(await checkIn.checkIn(id, `c${i}`));
    expect(reason(await checkIn.checkIn(FERN, 'f'))).toBe('day_limit');
    // Back at one of the five is no sixth.
    expect(got(await checkIn.checkIn(others[0]!, 'again')).on).toBe(true);
    later(DAY_MS);
    expect(got(await checkIn.checkIn(FERN, 'f')).on).toBe(true);
  });

  it('is refused where there is no café, and for somebody signed out or suspended', async () => {
    expect(reason(await checkIn.checkIn('nowhere', 'a'))).toBe('not_found');
    updateWorld(({ chats }) => ({
      chats: { ...chats, suspended: { ...chats.suspended, [AYESHA.id]: 'Rude messages' } },
    }));
    expect(reason(await checkIn.checkIn(FERN, 'a'))).toBe('suspended');
    expect(await seen()).toEqual([]);
    updateWorld(({ auth }) => ({ auth: { ...auth, session: null } }));
    expect(reason(await checkIn.checkIn(FERN, 'a'))).toBe('signed_out');
    expect(await seen()).toBeNull();
  });

  it('gives no punch, no XP and no notification', async () => {
    const before = await loadWorld();
    await checkIn.checkIn(GROVE, 'a');
    await checkIn.share('a', true);
    const after = await loadWorld();
    for (const part of ['loyalty', 'inbox', 'season'] as const)
      expect(after[part]).toBe(before[part]);
  });
});

describe('friends at a café', () => {
  it('has one at the café without a punch card and one at Grove, at any hour', async () => {
    for (let h = 0; h < 24; h++) {
      expect(await seen()).toEqual(['Hira at Grove Coffee', 'Omar at Fernhouse']);
      for (const { until } of (await checkIn.friends())!)
        expect(Date.parse(until)).toBeGreaterThan(simSource.now().getTime());
      later(HOUR_MS);
    }
  });

  it('shows somebody after a yes, to friends only, until they leave', async () => {
    await checkIn.checkIn(FERN, 'a');
    as(HIRA.id);
    expect(await seen()).toEqual([]);
    as(AYESHA.id);
    await checkIn.share('a', true);
    as(HIRA.id);
    expect(await seen()).toEqual(['Ayesha at Fernhouse']);
    updateWorld((world) => ({ friends: endFriendship(world.friends, AYESHA.id, HIRA.id) }));
    expect(await seen()).toEqual([]);
    as(HINA.id);
    expect(await seen()).toEqual(['Ayesha at Fernhouse']);
    as(AYESHA.id);
    await checkIn.leave('a');
    as(HINA.id);
    expect(await seen()).toEqual([]);
  });

  it('ends with the friendship', async () => {
    await friends.remove(OMAR_PAGE);
    expect(await seen()).toEqual(['Hira at Grove Coffee']);
  });
});

describe('a review at a café without a punch card', () => {
  const access = async (id: string) => (await simSource.cafePage(id))!.reviewAccess;

  it('takes a check-in, and says so', async () => {
    expect(await access(FERN)).toEqual({ kind: 'noVisit', needs: 'checkIn', lastVisitAt: null });
    await checkIn.checkIn(FERN, 'a');
    const open = await access(FERN);
    expect(open).toMatchObject({ kind: 'open', checkedIn: true });
    const terms = open?.kind === 'open' ? open.terms : null;
    expect(terms).toEqual(expect.any(String));
    expect((await simSource.reviews.postReview(FERN, review, terms!)).ok).toBe(true);
    expect(await access(FERN)).toMatchObject({ kind: 'open', terms: null });
    const mine = (await simSource.reviews.cafeReviews(FERN, 'recent'))!.reviews[0]!;
    expect(mine).toMatchObject({ mine: true, checkedIn: true });
    // Only the day: noon, by the phone's clock.
    expect(lahore(new Date(mine.visitedAt)).hour).toBe(12);
    later(31 * DAY_MS);
    expect(await access(FERN)).toMatchObject({ kind: 'noVisit', needs: 'checkIn' });
  });

  it('with a card a check-in opens nothing, and punches from long ago are told apart', async () => {
    const before = await access(GROVE);
    expect(before).toEqual({ kind: 'noVisit', needs: 'scan', lastVisitAt: expect.any(String) });
    await checkIn.checkIn(GROVE, 'a');
    expect(await access(GROVE)).toEqual(before);
    expect((await simSource.reviews.postReview(GROVE, review)).ok).toBe(false);
  });
});
