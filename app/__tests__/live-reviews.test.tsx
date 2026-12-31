// C3: reviews, ratings and ranks on the server's rows, through the live source and the real
// screens, against a stand-in for the server. A production build, so the source is the live one.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import OwnerReplyScreen from '../src/app/owner/[cafeId]/reviews/[reviewId]/reply';
import OwnerReportScreen from '../src/app/owner/[cafeId]/reviews/[reviewId]/report';
import ReviewsScreen from '../src/app/(tabs)/explore/reviews/[id]';
import ReportReviewScreen from '../src/app/report-review/[id]';
import WriteReviewScreen from '../src/app/write-review/[id]';
import { dataSource, ownerData, reviewsData, type CafePage, type MapCafe } from '../src/data';
import { accessOf, PAGE, withReviews, withScore, type ScoreRow } from '../src/data/live/reviews';
import { emptySource } from '../src/data/source';
import { ENOUGH_FOR_TODAY } from '../src/lib/dayLimit';
import { WORDS_REFUSED } from '../src/lib/pageRefusal';

const id = (n: number, group = 1) =>
  `${String(n).padStart(8, '0')}-1111-4111-8111-${String(group).padStart(12, '0')}`;
const ME = id(1);
const CAFE = id(2);
const OTHER_CAFE = id(3);
const review = (n: number) => id(n, 9);

type Review = {
  id: string;
  author: string;
  name: string;
  stars: number;
  coffee: number | null;
  atmosphere: number | null;
  service: number | null;
  tags: string[];
  text: string;
  reply: string | null;
  reported: boolean;
};
type Args = Record<string, unknown>;
type Failure = { code: string; message: string };

let mockUser: string | null;
let offline: boolean;
/** What the server refuses the next writes with. */
let refuse: string | null;
let access: { kind: string; visited_at?: string };
let owns: boolean;
/** The version of the review terms the person has to accept; null when there is nothing to ask. */
let terms: string | null;
let list: Review[];
let gone: Set<string>;
let hidden: Set<string>;
let scores: ScoreRow[];
let calls: { name: string; args: Args }[];

const VISIT = '2026-12-20T09:00:00Z';
const OPEN = { kind: 'open', visited_at: VISIT };

const made = (n: number, over: Partial<Review> = {}): Review => ({
  id: review(n),
  author: id(100 + n),
  name: `Reviewer ${n}`,
  stars: 4,
  coffee: null,
  atmosphere: null,
  service: null,
  tags: [],
  text: `Words ${n}`,
  reply: null,
  reported: false,
  ...over,
});

const item = (r: Review, viewer: string | null) => ({
  id: r.id,
  name: r.name,
  initials: 'RV',
  visited_at: VISIT,
  created_at: VISIT,
  edited_at: VISIT,
  stars: r.stars,
  tags: r.tags,
  text: r.text,
  reply: r.reply,
  mine: r.author === viewer,
});
const seen = () => list.filter((r) => !gone.has(r.id) && !hidden.has(r.author));
/** The averages come from the server ready made: 4.25 here whatever the stars are. */
const score = () => ({
  cafe_id: CAFE,
  count: list.length,
  rating: list.length >= 5 ? 4.25 : null,
  rank: list.length >= 5 ? { area: 'Gulberg III', in_area: 2, in_city: 14 } : null,
});
/** The café as explore_map and cafe_page give it: they know no ratings and ranks. */
const CAFE_ROW = {
  id: CAFE,
  name: 'Grove Coffee',
  short_name: 'Grove',
  area: 'Gulberg III',
  city: 'Lahore',
  lat: 31.51,
  lon: 74.35,
  building: 'cottage',
  paint: 'olive',
  hours: null,
  has_card: true,
  hours_confirmed: true,
  slots: 6,
  punches: null,
  reward_ready: false,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  events: [],
};
const slice = <T,>(rows: T[], args: Args) => {
  const from = Number(args.p_offset ?? 0);
  return rows.slice(from, from + Number(args.p_limit ?? 20));
};
const fail = (code: string): { data: null; error: Failure } => ({
  data: null,
  error: { code, message: 'refused' },
});
const ok = (data: unknown) => ({ data, error: null });

function answer(name: string, args: Args) {
  const found = list.find((r) => r.id === args.p_review_id);
  const at = args.p_cafe_id === CAFE;
  switch (name) {
    case 'explore_map':
      return ok([CAFE_ROW]);
    case 'cafe_page':
      return ok(
        at ? { cafe: CAFE_ROW, details: { address: 'MM Alam Road', reward_text: '' } } : null,
      );
    case 'cafe_reviews': {
      if (!at) return ok(null);
      const rows = seen()
        .filter((r) => args.p_sort !== 'replies' || r.reply !== null || r.author === mockUser)
        .sort((a, b) => Number(b.author === mockUser) - Number(a.author === mockUser));
      return ok({
        ...score(),
        parts: list.length >= 5 ? { coffee: 4.4, atmosphere: 4.1, service: 4 } : null,
        spread: [5, 4, 3, 2, 1].map((k) => list.filter((r) => r.stars === k).length),
        tags: [{ label: 'Quiet', count: 3 }],
        access,
        total: rows.length,
        reviews: slice(rows, args).map((r) => item(r, mockUser)),
      });
    }
    case 'review_draft': {
      const mine = list.find((r) => r.author === mockUser);
      return ok(at ? { access, mine: mine ?? null, ...(terms ? { terms } : {}) } : null);
    }
    case 'review_to_report':
      return ok(
        found && seen().includes(found)
          ? {
              id: found.id,
              cafe_id: CAFE,
              cafe_name: 'Grove Coffee',
              author: found.name,
              visited_at: VISIT,
              mine: found.author === mockUser,
            }
          : null,
      );
    case 'owner_reviews': {
      if (!owns) return fail('42501');
      const filters: Record<string, Review[]> = {
        no_reply: list.filter((r) => r.reply === null),
        all: list,
        reported: list.filter((r) => r.reported),
      };
      return ok({
        ...score(),
        counts: {
          no_reply: filters.no_reply!.length,
          all: list.length,
          reported: filters.reported!.length,
        },
        reviews: slice(filters[String(args.p_filter)]!, args).map((r) => ({
          ...item(r, null),
          reported: r.reported,
        })),
      });
    }
    case 'owner_review':
      if (!found) return fail('P0002');
      if (!owns) return fail('42501');
      return ok({
        ...item(found, null),
        reported: found.reported,
        cafe_id: CAFE,
        cafe_name: 'Grove Coffee',
      });
  }

  // The writes.
  if (refuse) return fail(refuse);
  switch (name) {
    case 'accept_review_terms':
      if (args.p_version !== terms) return fail('22023');
      terms = null;
      return ok(null);
    case 'post_review': {
      if (terms) return fail('CF025');
      const mine = list.find((r) => r.author === mockUser);
      const { p_stars, p_coffee, p_atmosphere, p_service, p_tags, p_text } = args;
      const next = made(90, {
        ...(mine ?? { author: mockUser! }),
        stars: p_stars as number,
        coffee: (p_coffee ?? null) as number | null,
        atmosphere: (p_atmosphere ?? null) as number | null,
        service: (p_service ?? null) as number | null,
        tags: p_tags as string[],
        text: p_text as string,
      });
      list = [...list.filter((r) => r !== mine), next];
      return ok({ id: next.id, edited: !!mine });
    }
    case 'report_review':
      if (!found) return fail('P0002');
      if (found.author === mockUser) return fail('CF024');
      gone.add(found.id);
      return ok({ status: 'open' });
    case 'hide_review_author':
      if (!found) return fail('P0002');
      if (found.author === mockUser) return fail('CF024');
      hidden.add(found.author);
      return ok(null);
    case 'owner_reply_review':
      found!.reply = args.p_text as string;
      return ok({ text: args.p_text });
    case 'owner_delete_reply':
      if (!found?.reply) return fail('P0002');
      found.reply = null;
      return ok(null);
    case 'owner_report_review':
      found!.reported = true;
      return ok({ status: 'open' });
  }
  throw new Error(`No stand-in for ${name}`);
}

const NETWORK = { data: null, error: { code: '', message: 'Network request failed' } };

function mockFrom(table: string) {
  expect(table).toBe('cafe_scores');
  let only: string | null = null;
  const run = () =>
    offline ? NETWORK : ok(scores.filter((s) => only === null || s.cafe_id === only));
  const query = {
    select: () => query,
    eq: (_column: string, value: string) => ((only = value), query),
    maybeSingle: async () => {
      const { data, error } = run();
      return { data: (data as ScoreRow[] | null)?.[0] ?? null, error };
    },
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(run()).then(resolve, reject),
  };
  return query;
}

const mockDb = {
  from: (table: string) => mockFrom(table),
  rpc: async (name: string, args: Args) => {
    calls.push({ name, args });
    // Signed-out people may read a café on the real server, and nothing about its reviews.
    if (!mockUser && !['cafe_page', 'explore_map'].includes(name)) return fail('42501');
    return offline ? NETWORK : answer(name, args);
  },
  auth: {
    getSession: async () => ({
      data: { session: mockUser ? { user: { id: mockUser } } : null },
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
  },
};
jest.mock('../src/lib/supabase', () => ({ getSupabase: () => mockDb }));
jest.mock('../src/data/location', () => ({
  phonePosition: async () => null,
  positionIfAllowed: async () => null,
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: mockUser ? 'signedIn' : 'signedOut' }),
  useAuthIfAny: () => ({ status: mockUser ? 'signedIn' : 'signedOut' }),
}));
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const cafe = (over: Partial<MapCafe> = {}): MapCafe => ({
  id: CAFE,
  name: 'Grove Coffee',
  shortName: 'Grove',
  area: 'Gulberg III',
  city: 'Lahore',
  lat: 31.51,
  lon: 74.35,
  opens: 480,
  closes: 1320,
  slots: 6,
  punches: null,
  challenge: false,
  walkMinutes: 4,
  rating: null,
  reviews: 0,
  rank: null,
  ...over,
});
const page = (of: MapCafe): CafePage => ({
  cafe: of,
  clock: 600,
  position: null,
  details: {
    description: null,
    address: 'MM Alam Road',
    photos: [],
    week: [],
    rewardText: '6 punches = 1 free drink',
    scores: null,
    tags: [],
    reviews: [],
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = ME;
  offline = false;
  refuse = null;
  access = OPEN;
  owns = true;
  terms = null;
  list = [1, 2, 3, 4, 5].map((n) => made(n));
  gone = new Set();
  hidden = new Set();
  scores = [];
  calls = [];
});

const data = () => reviewsData();
const names = async () => (await data().cafeReviews(CAFE, 'recent'))!.reviews.map((r) => r.name);
const last = (name: string) => calls.filter((c) => c.name === name).at(-1)?.args;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 20)));
async function show(Screen: () => React.ReactElement | null, params: Record<string, string>) {
  mockParams = params;
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}
const INPUT = { stars: 5, parts: { coffee: 4 }, tags: ['Quiet'], text: 'Calm.' };

describe('all reviews of a café', () => {
  it('gives the server’s score, rank, spread, parts and reviews', async () => {
    list[0] = made(1, { stars: 5, tags: ['Quiet'], reply: 'Thank you.' });
    expect(await data().cafeReviews(CAFE, 'highest')).toMatchObject({
      cafe: {
        name: 'Grove Coffee',
        rating: 4.25,
        reviews: 5,
        rank: { area: 'Gulberg III', inArea: 2, inCity: 14 },
      },
      spread: [1, 4, 0, 0, 0],
      parts: { coffee: 4.4, atmosphere: 4.1, service: 4 },
      access: { kind: 'open', visitedAt: VISIT },
    });
    expect((await data().cafeReviews(CAFE, 'highest'))!.reviews[0]).toEqual({
      id: review(1),
      name: 'Reviewer 1',
      initials: 'RV',
      visitedAt: VISIT,
      checkedIn: false,
      stars: 5,
      tags: ['Quiet'],
      text: 'Words 1',
      reply: 'Thank you.',
      mine: false,
    });
    expect(last('cafe_reviews')).toMatchObject({ p_cafe_id: CAFE, p_sort: 'highest' });
  });

  it('shows New under five reviews, with no score or rank', async () => {
    list = list.slice(0, 4);
    const found = await data().cafeReviews(CAFE, 'recent');
    expect(found!.cafe).toMatchObject({ rating: null, reviews: 4, rank: null });
    expect(found!.parts).toBeNull();
    await show(ReviewsScreen, { id: CAFE });
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText('4 reviews · Not ranked yet')).toBeTruthy();
  });

  it('reads on past the first page, each review once', async () => {
    list = Array.from({ length: PAGE * 2 + 3 }, (_, n) => made(n + 1));
    const found = await data().cafeReviews(CAFE, 'recent');
    expect(new Set(found!.reviews.map((r) => r.id)).size).toBe(PAGE * 2 + 3);
    expect(found!.reviews).toHaveLength(PAGE * 2 + 3);
    expect(calls.filter((c) => c.name === 'cafe_reviews').map((c) => c.args.p_offset)).toEqual([
      0,
      PAGE,
      PAGE * 2,
    ]);
  });

  it.each([
    [{ kind: 'noVisit' }, 'Get a punch here first'],
    [{ kind: 'staff' }, 'Staff cannot review their own café'],
    // The team removed this person's review: closed, and a punch would not open it.
    [{ kind: 'removed' }, 'You cannot review this café'],
  ])('closes writing for %j', async (given, label) => {
    access = given;
    await show(ReviewsScreen, { id: CAFE });
    expect(screen.getByRole('button', { name: label })).toBeDisabled();
  });

  it('is empty for nobody signed in, an unknown café and a wrong id', async () => {
    expect(await data().cafeReviews(OTHER_CAFE, 'recent')).toBeNull();
    calls = [];
    expect(await data().cafeReviews('grove-coffee', 'recent')).toBeNull();
    mockUser = null;
    expect(await data().cafeReviews(CAFE, 'recent')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('says it could not load when the read fails', async () => {
    offline = true;
    await expect(data().cafeReviews(CAFE, 'recent')).rejects.toBeTruthy();
    await show(ReviewsScreen, { id: CAFE });
    expect(screen.getByText('This did not load')).toBeTruthy();
  });
});

describe('writing a review', () => {
  it('opens empty, and later with my own review to edit', async () => {
    expect(await data().reviewDraft(CAFE)).toMatchObject({
      cafe: { name: 'Grove Coffee' },
      access: { kind: 'open', visitedAt: VISIT },
      mine: null,
    });
    expect(await data().postReview(CAFE, INPUT)).toEqual({ ok: true });
    expect(last('post_review')).toEqual({
      p_cafe_id: CAFE,
      p_stars: 5,
      p_coffee: 4,
      p_atmosphere: undefined,
      p_service: undefined,
      p_tags: ['Quiet'],
      p_text: 'Calm.',
    });
    // The parts that were not given stay out.
    expect((await data().reviewDraft(CAFE))!.mine).toEqual(INPUT);
  });

  it('edits the one review rather than adding a second', async () => {
    await data().postReview(CAFE, INPUT);
    await data().postReview(CAFE, { ...INPUT, stars: 3, text: 'Louder now.' });
    const mine = (await data().cafeReviews(CAFE, 'recent'))!.reviews.filter((r) => r.mine);
    expect(mine).toMatchObject([{ stars: 3, text: 'Louder now.' }]);
  });

  it('posts from the screen and goes back', async () => {
    await show(WriteReviewScreen, { id: CAFE });
    await tap('overall-star-4');
    await tap('review-post');
    expect(last('post_review')).toMatchObject({ p_stars: 4, p_tags: [], p_text: '' });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  describe('the terms before a first review', () => {
    const writes = () =>
      calls.map((c) => c.name).filter((n) => ['accept_review_terms', 'post_review'].includes(n));
    const FAILED = 'Your review did not post. Check your connection and try again.';

    async function write() {
      await show(WriteReviewScreen, { id: CAFE });
      await tap('overall-star-4');
      await fireEvent.changeText(screen.getByTestId('review-text'), 'Calm.');
      await tap('review-post');
    }

    it('come before anything is sent, and Not now keeps the draft', async () => {
      terms = 'v1';
      await write();
      expect(screen.getByText('Before you post')).toBeTruthy();
      expect(screen.getByText('By posting you agree to the')).toBeTruthy();
      expect(writes()).toEqual([]);
      await tap('review-terms-not-now');
      expect(screen.queryByTestId('review-terms')).toBeNull();
      expect(screen.getByTestId('review-text').props.value).toBe('Calm.');
      expect(writes()).toEqual([]);
      expect(mockRouter.back).not.toHaveBeenCalled();
    });

    it('are accepted and the review posted in one tap', async () => {
      terms = 'v1';
      await write();
      await tap('review-terms-accept');
      expect(writes()).toEqual(['accept_review_terms', 'post_review']);
      expect(last('accept_review_terms')).toEqual({ p_version: 'v1' });
      expect(last('post_review')).toMatchObject({ p_stars: 4, p_text: 'Calm.' });
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it('keep the text when there is no connection, and ask again', async () => {
      terms = 'v1';
      await write();
      offline = true;
      await tap('review-terms-accept');
      expect(screen.getByText(FAILED)).toBeTruthy();
      expect(screen.getByTestId('review-text').props.value).toBe('Calm.');
      offline = false;
      await tap('review-post');
      await tap('review-terms-accept');
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it('that changed while writing are refused, then asked with the new version', async () => {
      await show(WriteReviewScreen, { id: CAFE });
      await tap('overall-star-4');
      terms = 'v2';
      await tap('review-post');
      expect(screen.getByText(FAILED)).toBeTruthy();
      expect(mockRouter.back).not.toHaveBeenCalled();
      await tap('review-post');
      await tap('review-terms-accept');
      expect(last('accept_review_terms')).toEqual({ p_version: 'v2' });
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });
  });

  it.each(['CF021', 'CF022', 'CF023', '22023', 'P0002', '42501', '57014'])(
    'is refused with %s, in the words the screen has',
    async (code) => {
      refuse = code;
      expect(await data().postReview(CAFE, INPUT)).toEqual({
        ok: false,
        reason: expect.any(String),
      });
      await show(WriteReviewScreen, { id: CAFE });
      await tap('overall-star-4');
      await tap('review-post');
      expect(
        screen.getByText('Your review did not post. Check your connection and try again.'),
      ).toBeTruthy();
      expect(mockRouter.back).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['a word is not allowed', 'CF073', WORDS_REFUSED],
    ['it was changed often enough today', 'CF122', ENOUGH_FOR_TODAY],
  ])('says that %s, and keeps the text', async (_, code, text) => {
    refuse = code;
    await show(WriteReviewScreen, { id: CAFE });
    await tap('overall-star-4');
    await fireEvent.changeText(screen.getByTestId('review-text'), 'Calm.');
    await tap('review-post');
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByTestId('review-text').props.value).toBe('Calm.');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('closes when the visit runs out while writing', async () => {
    await show(WriteReviewScreen, { id: CAFE });
    await tap('overall-star-4');
    refuse = 'CF021';
    access = { kind: 'noVisit' };
    await tap('review-post');
    expect(screen.getByText('Get a punch here first')).toBeTruthy();
    expect(screen.queryByTestId('review-post')).toBeNull();
  });

  it('asks a signed-out person to sign in, and sends nothing', async () => {
    mockUser = null;
    expect(await data().reviewDraft(CAFE)).toMatchObject({
      access: { kind: 'signedOut' },
      mine: null,
    });
    expect(await data().postReview(CAFE, INPUT)).toEqual({ ok: false, reason: 'signed_out' });
    expect(calls.map((c) => c.name)).toEqual(['cafe_page']);
  });

  it('is not posted offline, and nothing is thrown', async () => {
    offline = true;
    expect(await data().postReview(CAFE, INPUT)).toEqual({ ok: false, reason: 'not_saved' });
    await expect(data().reviewDraft(CAFE)).rejects.toBeTruthy();
  });

  it('knows every answer of the server about who may review', () => {
    const open = { kind: 'open', visited_at: VISIT } as const;
    // A server from before check-ins says no more than this.
    const plain = { kind: 'open', visitedAt: VISIT, checkedIn: false, terms: null };
    expect(accessOf(open)).toEqual(plain);
    expect(accessOf({ ...open, checked_in: true, terms: 'v2' })).toEqual({
      ...plain,
      checkedIn: true,
      terms: 'v2',
    });
    for (const kind of ['staff', 'signedOut'] as const)
      expect(accessOf({ kind })).toEqual({ kind });
    const none = { kind: 'noVisit', needs: 'scan', lastVisitAt: null };
    expect(accessOf({ kind: 'noVisit' })).toEqual(none);
    expect(accessOf({ kind: 'noVisit', needs: 'scan', last_visit_at: VISIT })).toEqual({
      ...none,
      lastVisitAt: VISIT,
    });
    const checkIn = { kind: 'noVisit', needs: 'check_in', last_visit_at: null } as const;
    expect(accessOf(checkIn)).toEqual({ ...none, needs: 'checkIn' });
    // The team removed theirs: nothing opens it.
    expect(accessOf({ kind: 'removed' })).toEqual({ ...none, needs: null });
  });
});

describe('reporting a review and hiding a person', () => {
  it('reports, still says sent, then hides everything from the writer', async () => {
    list[1] = made(2, { author: list[0]!.author, name: 'Reviewer 1' });
    await show(ReportReviewScreen, { id: review(1) });
    await tap('reason-2');
    await fireEvent.changeText(screen.getByTestId('report-note'), 'An advert');
    await tap('report-send');
    expect(last('report_review')).toEqual({
      p_review_id: review(1),
      p_reason: 'Fake or spam',
      p_note: 'An advert',
    });
    // The server no longer gives the review; the screen still knows whose it was.
    expect(screen.getByTestId('report-sent')).toBeTruthy();
    expect(await names()).toEqual(['Reviewer 1', 'Reviewer 3', 'Reviewer 4', 'Reviewer 5']);

    await tap('report-hide');
    expect(last('hide_review_author')).toEqual({ p_review_id: review(1) });
    expect(screen.getByTestId('report-sent')).toBeTruthy();
    expect(await names()).toEqual(['Reviewer 3', 'Reviewer 4', 'Reviewer 5']);
    // It still counts.
    expect((await data().cafeReviews(CAFE, 'recent'))!.cafe.reviews).toBe(5);
  });

  it('does not tell the next person signed in about it', async () => {
    await data().reviewToReport(review(1));
    await data().reportReview(review(1), 'Fake or spam', '');
    expect(await data().reviewToReport(review(1))).toMatchObject({ author: 'Reviewer 1' });
    mockUser = id(50);
    expect(await data().reviewToReport(review(1))).toBeNull();
  });

  it('refuses my own review, one that is gone, and a signed-out person', async () => {
    list[0] = made(1, { author: ME });
    expect(await data().reviewToReport(review(1))).toMatchObject({ mine: true });
    for (const which of [review(1), review(77), 'rv-1']) {
      expect(await data().reportReview(which, 'Something else', '')).toEqual({ ok: false });
      expect(await data().hideAuthorOf(which)).toEqual({ ok: false });
    }
    expect(await data().reviewToReport(review(77))).toBeNull();
    expect(await data().reviewToReport('rv-1')).toBeNull();
    mockUser = null;
    expect(await data().reviewToReport(review(2))).toBeNull();
    expect(await data().reportReview(review(2), 'Something else', '')).toEqual({ ok: false });
    expect(await data().hideAuthorOf(review(2))).toEqual({ ok: false });
  });

  it('says the report did not send on a server error', async () => {
    await show(ReportReviewScreen, { id: review(1) });
    await tap('reason-0');
    offline = true;
    await tap('report-send');
    expect(
      screen.getByText('The report did not send. Check your connection and try again.'),
    ).toBeTruthy();
  });
});

describe('the café’s owner', () => {
  it('reads each filter with the counts, score and rank', async () => {
    list[0] = made(1, { reply: 'Thank you.' });
    list[1] = made(2, { reported: true });
    expect(await ownerData().reviews(CAFE, 'reported')).toMatchObject({
      cafe: { rating: 4.25, reviews: 5 },
      rating: 4.25,
      count: 5,
      rank: { area: 'Gulberg III', inArea: 2, inCity: 14 },
      counts: { noReply: 4, all: 5, reported: 1 },
      reviews: [{ id: review(2), reported: true, reply: null }],
    });
    expect((await ownerData().reviews(CAFE, 'noReply'))!.reviews).toHaveLength(4);
    list = Array.from({ length: PAGE + 1 }, (_, n) => made(n + 1));
    expect((await ownerData().reviews(CAFE, 'all'))!.reviews).toHaveLength(PAGE + 1);
  });

  it('replies, edits the reply and deletes it', async () => {
    const one = () => ownerData().review(review(1));
    expect(await one()).toMatchObject({ reply: null, cafeId: CAFE, cafeName: 'Grove Coffee' });
    expect(await ownerData().reply(review(1), 'Thank you.')).toEqual({ ok: true });
    // The customer reads it too.
    expect((await data().cafeReviews(CAFE, 'replies'))!.reviews).toMatchObject([
      { reply: 'Thank you.' },
    ]);
    await ownerData().reply(review(1), 'Thank you, see you soon.');
    expect(await one()).toMatchObject({ reply: 'Thank you, see you soon.' });
    expect(await ownerData().deleteReply(review(1))).toEqual({ ok: true });
    expect(await one()).toMatchObject({ reply: null });
    expect(await ownerData().deleteReply(review(1))).toEqual({ ok: false, reason: 'not_found' });
  });

  it('says that a word in the reply is not allowed, and keeps the reply', async () => {
    refuse = 'CF073';
    await show(OwnerReplyScreen, { cafeId: CAFE, reviewId: review(1) });
    await fireEvent.changeText(screen.getByTestId('reply-text'), 'Thank you.');
    await tap('reply-post');
    expect(screen.getByText(WORDS_REFUSED)).toBeTruthy();
    expect(screen.getByTestId('reply-text').props.value).toBe('Thank you.');
  });

  it('reports a review, which stays up', async () => {
    await show(OwnerReportScreen, { cafeId: CAFE, reviewId: review(1) });
    await fireEvent.press(screen.getByRole('radio', { name: 'Fake or spam' }));
    await fireEvent.changeText(screen.getByTestId('owner-report-note'), 'Not a guest');
    await tap('owner-report-send');
    expect(screen.getByTestId('owner-report-sent')).toBeTruthy();
    expect(last('owner_report_review')).toEqual({
      p_review_id: review(1),
      p_reason: 'Fake or spam',
      p_note: 'Not a guest',
    });
    expect(await ownerData().review(review(1))).toMatchObject({ reported: true });
    expect(await names()).toContain('Reviewer 1');
  });

  it.each([
    ['42501', 'not_owner'],
    ['P0002', 'not_found'],
    ['22023', 'length'],
    ['CF073', 'words'],
    ['57014', 'not_saved'],
  ])('is refused with %s', async (code, reason) => {
    refuse = code;
    expect(await ownerData().reply(review(1), 'Hello')).toEqual({ ok: false, reason });
    expect(await ownerData().report(review(1), 'Fake or spam', '')).toEqual({ ok: false, reason });
  });

  it('gives nothing to someone else, a signed-out person or a wrong id', async () => {
    owns = false;
    expect(await ownerData().reviews(CAFE, 'all')).toBeNull();
    expect(await ownerData().review(review(1))).toBeNull();
    expect(await ownerData().review(review(77))).toBeNull();
    expect(await ownerData().review('rv-1')).toBeNull();
    mockUser = null;
    expect(await ownerData().reviews(CAFE, 'all')).toBeNull();
    expect(await ownerData().review(review(1))).toBeNull();
    expect(await ownerData().reply(review(1), 'Hello')).toEqual({
      ok: false,
      reason: 'signed_out',
    });
  });

  it('throws on a server error, so the screen can say so', async () => {
    offline = true;
    await expect(ownerData().reviews(CAFE, 'all')).rejects.toBeTruthy();
    await expect(ownerData().review(review(1))).rejects.toBeTruthy();
    expect(await ownerData().reply(review(1), 'Hello')).toEqual({ ok: false, reason: 'not_saved' });
  });
});

describe('the app’s own source', () => {
  it('has the ratings on the map, the lists and the café page', async () => {
    scores = [
      {
        cafe_id: CAFE,
        reviews: 5,
        rating: 4.25,
        coffee: null,
        atmosphere: null,
        service: null,
        rank_in_area: 2,
        rank_in_city: 14,
      },
    ];
    const has = { rating: 4.25, reviews: 5, rank: { inArea: 2, inCity: 14 } };
    expect((await dataSource().explore())!.cafes).toMatchObject([has]);
    expect((await dataSource().rankedCafes({ kind: 'city' }))!.cafes).toMatchObject([has]);
    const found = await dataSource().cafePage(CAFE);
    expect(found).toMatchObject({ cafe: has });
    expect(found!.details.reviews).toHaveLength(2);
  });
});

describe('ratings and ranks on the café reads (withReviews)', () => {
  const row = (cafeId: string, over: Partial<ScoreRow> = {}): ScoreRow => ({
    cafe_id: cafeId,
    reviews: 8,
    rating: 4.5,
    coffee: 4.6,
    atmosphere: 4.3,
    service: 4.2,
    rank_in_area: 1,
    rank_in_city: 3,
    ...over,
  });
  const first = cafe({ id: id(11), name: 'Alpha' });
  const second = cafe({ id: id(12), name: 'Beta' });
  const none = cafe({ id: id(13), name: 'Gamma' });
  const few = cafe({ id: id(14), name: 'Delta' });
  const cafes = [none, few, first, second];
  const base = { clock: 600, position: null, city: 'Lahore' };
  const joined = () =>
    withReviews(
      {
        ...emptySource,
        explore: async () => ({ ...base, area: 'Gulberg III', cafes, events: [] }),
        rankedCafes: async (scope) => ({
          ...base,
          area: scope.kind === 'area' ? scope.area : null,
          cafes,
        }),
        searchCafes: async (query) => ({
          query,
          city: null,
          groups: [],
          neighbourhoods: [],
          inArea: {
            area: query === 'gulberg' ? 'Gulberg' : 'Gulberg III',
            areas: query === 'gulberg' ? ['Gulberg III', 'Gulberg II'] : ['Gulberg III'],
            total: cafes.length,
            cafes,
          },
          named: cafes,
          namedTotal: cafes.length,
          clock: 600,
        }),
        cafePage: async (cafeId) => (cafeId === CAFE ? page(cafe()) : null),
      },
      {
        client: () => mockDb as never,
        signedInUser: async () => mockUser,
      },
    );
  const order = (list: MapCafe[] | undefined) => list?.map((c) => c.name);

  beforeEach(() => {
    // First in its neighbourhood, second in the city, and the other way about.
    scores = [
      row(first.id, { rank_in_area: 1, rank_in_city: 9 }),
      row(second.id, { rank_in_area: 2, rank_in_city: 4 }),
      row(few.id, {
        reviews: 3,
        rating: null,
        coffee: null,
        atmosphere: null,
        service: null,
        rank_in_area: null,
        rank_in_city: null,
      }),
    ];
  });

  it('puts the server’s rating, count and rank on a café, and nothing on one without reviews', () => {
    expect(withScore(first, scores[0])).toMatchObject({
      rating: 4.5,
      reviews: 8,
      rank: { area: 'Gulberg III', inArea: 1, inCity: 9 },
    });
    expect(withScore(few, scores[2])).toMatchObject({ rating: null, reviews: 3, rank: null });
    expect(withScore(none, undefined)).toMatchObject({ rating: null, reviews: 0, rank: null });
  });

  it('orders the lists and search by rank, then the ones too new to rank', async () => {
    const source = joined();
    expect((await source.explore())!.cafes.map((c) => c.reviews)).toEqual([0, 3, 8, 8]);
    expect(order((await source.rankedCafes({ kind: 'area', area: 'Gulberg III' }))!.cafes)).toEqual(
      ['Alpha', 'Beta', 'Delta', 'Gamma'],
    );
    expect(order((await source.rankedCafes({ kind: 'city' }))!.cafes)).toEqual([
      'Beta',
      'Alpha',
      'Delta',
      'Gamma',
    ]);
    const found = await source.searchCafes('a');
    expect(order(found!.inArea!.cafes)).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);
    // Named ones stay as the server sent them: the best matches first.
    expect(order(found!.named)).toEqual(order((await source.explore())!.cafes));
    expect(found!.named.map((c) => c.reviews)).toEqual([0, 3, 8, 8]);
    // In a group each neighbourhood has a first place of its own, so the city's order counts.
    const group = await source.searchCafes('gulberg');
    expect(order(group!.inArea!.cafes)).toEqual(['Beta', 'Alpha', 'Delta', 'Gamma']);
  });

  it('gives the café page its scores, tags and latest two reviews', async () => {
    const found = await joined().cafePage(CAFE);
    expect(found).toMatchObject({
      cafe: { rating: 4.25, reviews: 5, rank: { inArea: 2, inCity: 14 } },
      details: {
        address: 'MM Alam Road',
        scores: { coffee: 4.4, atmosphere: 4.1, service: 4 },
        tags: [{ label: 'Quiet', count: 3 }],
      },
    });
    expect(found!.details.reviews.map((r) => r.name)).toEqual(['Reviewer 1', 'Reviewer 2']);
    expect(found!.reviewAccess).toEqual(accessOf(access as Parameters<typeof accessOf>[0]));
    expect(await joined().cafePage(OTHER_CAFE)).toBeNull();
  });

  it('gives a signed-out person the public scores and no reviews', async () => {
    mockUser = null;
    scores.push(row(CAFE));
    expect(await joined().cafePage(CAFE)).toMatchObject({
      cafe: { rating: 4.5, reviews: 8, rank: { inArea: 1, inCity: 3 } },
      details: { scores: { coffee: 4.6, atmosphere: 4.3, service: 4.2 }, reviews: [], tags: [] },
    });
    expect((await joined().explore())!.cafes[2]).toMatchObject({ rating: 4.5 });
    expect(calls).toEqual([]);
  });

  it('throws on a server error', async () => {
    offline = true;
    await expect(joined().explore()).rejects.toBeTruthy();
    await expect(joined().cafePage(CAFE)).rejects.toBeTruthy();
  });
});
