// The person page's pure parts: the simulated rules, the photo's frame, the order of photos and
// what the server's answers become.
import {
  AYESHA,
  OMAR_PAGE,
  BILAL_PAGE,
  HIRA_PAGE,
  LEFT_PAGE,
  MARGIN_NOTES_EVENT,
} from '../src/data/invented';
import { answerOf, myPageOf, personPageOf as livePageOf } from '../src/data/live/people';
import {
  acceptMeetingTerms,
  accessOf,
  addPhoto,
  arrangePhotos,
  blockedBy,
  blockPerson,
  forgetPages,
  hasContact,
  hidePerson,
  myPageOf as simMyPage,
  personPageOf,
  removePhoto,
  restorePhoto,
  setAudience,
  setPrompt,
  SIM_MEETING_TERMS,
  unblockPerson,
} from '../src/data/sim/rules/pages';
import { seedWorld } from '../src/data/sim/seed/world';
import type { PagesPart, World } from '../src/data/sim/types';
import { lahoreMoment } from '../src/lib/lahore';
import { CENTRED, coverSize, cropOf, keepFilled, largeEnough } from '../src/lib/photoCrop';

const ME = AYESHA.id;
const NOW = Date.parse('2026-12-23T12:00:00Z');
const world = seedWorld(NOW, 0);
const none = () => null;
const withPages = (pages: PagesPart): World => ({ ...world, pages });
const open = (w: World, id: string) => personPageOf(w, ME, id, NOW, none);

describe('the person page rules', () => {
  it('opens a page with everything, and leaves out what is private', () => {
    const omar = open(world, OMAR_PAGE);
    expect(omar).toMatchObject({
      state: 'open',
      name: 'Omar Farooq',
      scanned: true,
      picture: { uri: null },
      // The group, never the exact neighbourhood.
      area: 'Gulberg',
      coffee: { visits: 71, cafes: 11, newThisMonth: 4 },
      activities: { events: 14, eventsHosted: 6, hangouts: 9, hangoutsHosted: 7 },
      communities: [
        { name: 'Margin Notes', events: 8 },
        { name: 'Tuesday Boards', events: 6 },
      ],
      since: '2026-06',
      shared: [],
    });
    expect(omar.state === 'open' && omar.photos.map((p) => p.pile)).toEqual([
      ...['coffee', 'coffee', 'coffee'],
      ...['activities', 'activities', 'activities'],
    ]);
    expect(JSON.stringify(omar)).not.toMatch(/xp|rank|season/);
    expect(JSON.stringify(omar)).not.toContain('+92');
    expect(open(world, LEFT_PAGE)).toEqual({ state: 'left' });
    expect(open(world, 'nobody')).toEqual({ state: 'unavailable' });
  });

  it('is private to people outside their hangouts, and always opens for yourself', () => {
    const closed = withPages(setAudience(world.pages, HIRA_PAGE, 'hangouts').part);
    expect(open(closed, HIRA_PAGE)).toEqual({
      state: 'private',
      name: 'Hira Javed',
      initials: 'HJ',
    });
    const mine = withPages(setAudience(world.pages, ME, 'hangouts').part);
    expect(open(mine, ME)).toMatchObject({ state: 'open', you: true });
  });

  it('closes both pages when either blocked or hid the other, and a block can be undone', () => {
    const blocked = withPages(blockPerson(world, ME, OMAR_PAGE).part);
    expect(open(blocked, OMAR_PAGE)).toEqual({ state: 'unavailable' });
    expect(personPageOf(blocked, OMAR_PAGE, ME, NOW, none)).toEqual({ state: 'unavailable' });
    const two = withPages(blockPerson(blocked, ME, BILAL_PAGE).part);
    expect(blockedBy(two, ME).map((p) => p.name)).toEqual(['Bilal', 'Omar']);
    const undone = withPages(unblockPerson(two.pages, ME, OMAR_PAGE).part);
    expect(open(undone, OMAR_PAGE).state).toBe('open');
    expect(open(withPages(hidePerson(world, ME, OMAR_PAGE).part), OMAR_PAGE).state).toBe(
      'unavailable',
    );
    expect(blockPerson(world, ME, ME).result).toEqual({ ok: false, reason: 'yourself' });
  });

  it('counts up to yesterday on your own page: a check-in or a scan of today moves no number', () => {
    const before = open(world, ME);
    const visit = { userId: ME, cafeId: 'juniper', until: '', leftAt: null, share: false };
    const at = (ms: number) => ({ ...visit, id: `c-${ms}`, at: new Date(NOW - ms).toISOString() });
    const checkedIn = (ms: number): World => ({
      ...world,
      checkIns: { checkIns: [...world.checkIns.checkIns, at(ms)] },
    });
    expect(open(checkedIn(60_000), ME)).toEqual(before);
    const visits = (w: World) => {
      const page = open(w, ME);
      return page.state === 'open' && page.coffee.visits;
    };
    expect(visits(checkedIn(24 * 3_600_000))).toBe(Number(visits(world)) + 1);
  });

  it('counts an event that is over, on the day of the scan, and none that was cancelled', () => {
    const event = world.communities.events.find((e) => e.id === MARGIN_NOTES_EVENT)!;
    const page = (how: 'scan' | 'hand', change: object = {}, now = NOW + 7 * 24 * 3_600_000) => {
      const startsAt = '2026-12-24T18:30:00Z';
      const been: World = {
        ...world,
        communities: {
          ...world.communities,
          events: [{ ...event, startsAt, endsAt: '2026-12-24T20:30:00Z', ...change }],
          attendance: [
            {
              eventId: event.id,
              userId: ME,
              how,
              setBy: 'p:zara',
              tryId: how === 'scan' ? 'one' : null,
              // Half an hour after midnight.
              at: '2026-12-24T19:30:00Z',
            },
          ],
        },
      };
      const open = personPageOf(been, ME, ME, now, none);
      if (open.state !== 'open') throw new Error('not open');
      return [open.coffee.visits, open.activities.events];
    };
    const never = page('scan', {}, NOW);
    const [visits, events] = never as [number, number];
    expect(page('scan')).toEqual([visits + 1, events + 1]);
    expect(page('hand')).toEqual([visits + 1, events + 1]);
    // On the 25th: by hand it was yesterday's, and the scan is still today's.
    const christmas = Date.parse('2026-12-25T12:00:00Z');
    expect(page('hand', {}, christmas)).toEqual([visits + 1, events + 1]);
    expect(page('scan', {}, christmas)).toEqual([visits, events]);
    expect(page('scan', { status: 'cancelled' })[1]).toBe(events);
  });

  it('counts for others up to the end of Sunday, from Monday at six', () => {
    const at = new Date(lahoreMoment(2026, 11, 22, 15));
    const visit = { userId: ME, cafeId: 'juniper', until: '', leftAt: null, share: false };
    const out: World = {
      ...world,
      checkIns: {
        checkIns: [...world.checkIns.checkIns, { ...visit, id: 'c', at: at.toISOString() }],
      },
    };
    const page = (w: World, day: number, hour: number) =>
      personPageOf(w, OMAR_PAGE, ME, lahoreMoment(2026, 11, day, hour), none);
    // Out on Tuesday: nothing to see on Wednesday or on Sunday, nor on Monday before six.
    for (const [day, hour] of [
      [23, 9],
      [27, 23],
      [28, 5],
    ] as const) {
      expect(page(out, day, hour)).toEqual(page(world, day, hour));
      expect(page(out, day, hour).state).toBe('open');
    }
    expect(page(out, 28, 6)).not.toEqual(page(world, 28, 6));
  });

  it('asks for the terms before a first photo, and keeps to three in a pile', () => {
    expect(accessOf(world.pages, ME).terms).toBe(SIM_MEETING_TERMS);
    expect(addPhoto(world.pages, ME, 'a', 'coffee').result).toEqual({ ok: false, reason: 'terms' });
    let part = acceptMeetingTerms(world.pages, ME, SIM_MEETING_TERMS).part;
    expect(accessOf(part, ME).terms).toBeNull();
    // Two coffee photos and one of the activities are there.
    part = addPhoto(part, ME, 'a', 'coffee').part;
    expect(addPhoto(part, ME, 'b', 'coffee').result).toEqual({ ok: false, reason: 'pile_full' });
    for (const id of ['b', 'c']) part = addPhoto(part, ME, id, 'activities').part;
    expect(addPhoto(part, ME, 'd', 'coffee').result).toEqual({ ok: false, reason: 'six_photos' });
  });

  it('puts a removed photo back in its place, and arranges every photo once', () => {
    const ids = (part: PagesPart) =>
      simMyPage(withPages(part), ME, none).photos.map((p) => p.id.slice(-1));
    const id = (n: number) => `${ME}-photo-${n}`;
    const gone = removePhoto(world.pages, ME, id(2)).part;
    expect(ids(gone)).toEqual(['1', '3']);
    expect(ids(restorePhoto(gone, ME, id(2)).part)).toEqual(['1', '2', '3']);
    const moved = arrangePhotos(world.pages, ME, { coffee: [id(3), id(1)], activities: [id(2)] });
    expect(simMyPage(withPages(moved.part), ME, none).photos).toEqual([
      { id: id(3), uri: null, pile: 'coffee' },
      { id: id(1), uri: null, pile: 'coffee' },
      { id: id(2), uri: null, pile: 'activities' },
    ]);
    expect(arrangePhotos(world.pages, ME, { coffee: [id(1)], activities: [] }).result).toEqual({
      ok: false,
      reason: 'changed',
    });
  });

  it('refuses phone numbers and links in an answer, and a fourth prompt', () => {
    expect(hasContact('Call 0300 1234567')).toBe(true);
    expect(hasContact('+92-300-1234567')).toBe(true);
    expect(hasContact('see example.com')).toBe(true);
    expect(hasContact('Two flat whites at 11, table 4')).toBe(false);
    expect(setPrompt(world.pages, ME, 'ask_me', 'www.example.org').result).toEqual({
      ok: false,
      reason: 'contact',
    });
    const three = setPrompt(world.pages, ME, 'ask_me', 'Parathas').part;
    expect(setPrompt(three, ME, 'sunday', 'Asleep').result).toEqual({
      ok: false,
      reason: 'three_prompts',
    });
    expect(setPrompt(three, ME, 'ask_me', 'Chai').result.ok).toBe(true);
  });

  it('forgets a deleted account', () => {
    const part = forgetPages(blockPerson(world, ME, OMAR_PAGE).part, ME);
    expect(part.pages[ME]).toBeUndefined();
    expect(part.blocks).toEqual([]);
    expect(open(withPages(part), ME)).toEqual({ state: 'left' });
  });
});

describe('the frame of a photo', () => {
  const frame = { width: 320, height: 400 };
  it('fills the frame, and cuts the middle when nothing was moved', () => {
    const wide = { width: 2000, height: 1000 };
    const cover = coverSize(wide, frame);
    expect(cover).toEqual({ width: 800, height: 400 });
    expect(cropOf(CENTRED, cover, frame)).toEqual({ left: 0.3, top: 0, width: 0.4, height: 1 });
  });
  it('never leaves a gap, and never grows past the largest', () => {
    const cover = { width: 800, height: 400 };
    expect(keepFilled({ scale: 0.5, x: 900, y: 50 }, cover, frame, 2)).toEqual({
      scale: 1,
      x: 240,
      y: 0,
    });
    const moved = keepFilled({ scale: 5, x: -9000, y: -9000 }, cover, frame, 2);
    expect(moved).toEqual({ scale: 2, x: -640, y: -200 });
    const crop = cropOf(moved, cover, frame);
    expect(crop.left + crop.width).toBeCloseTo(1);
    expect(crop.top + crop.height).toBeCloseTo(1);
  });
  it('asks for a larger photo when it would look blurred', () => {
    expect(largeEnough({ width: 479, height: 2000 })).toBe(false);
    expect(largeEnough({ width: 480, height: 600 })).toBe(true);
  });
});

describe('the server answers', () => {
  it('turns pages into what the screens read', () => {
    const page = livePageOf(
      {
        state: 'open',
        you: false,
        name: 'Example Person',
        initials: 'EP',
        scanned: true,
        area: null,
        city: null,
        photos: [
          { id: '1', path: 'a.jpg', pile: 'coffee' },
          { id: '2', path: 'b.jpg', pile: 'activities' },
        ],
        prompts: [],
        communities: [],
        shared: [],
        picture: null,
        since: '2026-06',
        coffee: { visits: 4, cafes: 2, new_this_month: 1 },
        activities: { events: 3, events_hosted: 1, hangouts: 2, hangouts_hosted: 0 },
      },
      (path) => (path === 'a.jpg' ? 'https://files/a' : null),
    );
    expect(page).toMatchObject({
      coffee: { visits: 4, cafes: 2, newThisMonth: 1 },
      activities: { events: 3, eventsHosted: 1, hangouts: 2, hangoutsHosted: 0 },
      photos: [
        { id: '1', uri: 'https://files/a' },
        { id: '2', uri: null },
      ],
    });
    expect(
      myPageOf(
        {
          visibility: 'private',
          picture: null,
          photos: [],
          prompts: [],
          choices: [],
          area: null,
          communities: [],
        },
        none,
      ).audience,
    ).toBe('hangouts');
  });
  it('knows a refusal by its word, and throws what is not one', () => {
    expect(answerOf(null)).toEqual({ ok: true });
    expect(answerOf({ code: 'CF074', details: 'contact' })).toEqual({
      ok: false,
      reason: 'contact',
    });
    expect(answerOf({ code: '55000', details: 'removed' })).toEqual({
      ok: false,
      reason: 'removed',
    });
    expect(answerOf({ code: 'CF122', details: 'day' })).toEqual({ ok: false, reason: 'day' });
    expect(() => answerOf({ code: '', details: 'TypeError: Network request failed' })).toThrow();
  });
});
