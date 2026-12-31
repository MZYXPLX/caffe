// The rules of hangouts in the simulated world (docs/contracts/hangouts.md): who sees one, who gets
// in, and who is ever given the place.
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import { fromCopy, withoutPlaces } from '../src/data/copies';
import {
  answerRequest,
  askHangout,
  blockInHangouts,
  cancelHangout,
  changeHangout,
  forgetHangouts,
  hangoutPageFor,
  leaveHangout,
  removeGuest,
  requestsFor,
  startHangout,
  tabOf,
  withdrawRequest,
  type HangoutAct,
} from '../src/data/sim/rules/hangouts';
import { personPageOf, SIM_MEETING_TERMS } from '../src/data/sim/rules/pages';
import { seedWorld } from '../src/data/sim/seed';
import { CHESS, daysAfter, SKETCHING, WALK } from '../src/data/sim/seed/hangouts';
import { NOT_STARTED } from '../src/data/sim/seed/verification';
import { DAY_MS, HOUR_MS } from '../src/data/sim/time';
import type { SimVerification, World } from '../src/data/sim/types';
import type { HangoutDraft } from '../src/data/types/hangouts';
import { NOT_AVAILABLE, refusalText } from '../src/lib/hangouts';
import { BOARD_START } from '../testing/world';

const me = AYESHA.id;
const NOW = BOARD_START;
const SECRET = 'The gate by the old banyan tree';

/** Everybody who plays here is checked and has accepted the rules. */
function ready(): World {
  const world = seedWorld(NOW, 0);
  const all = [me, HIRA.id, OMAR_PAGE, BILAL_PAGE, MAHAM_PAGE];
  const men = [OMAR_PAGE, BILAL_PAGE];
  const checked = (id: string): SimVerification => ({
    ...NOT_STARTED,
    state: 'approved',
    verified: true,
    saysWoman: !men.includes(id),
  });
  return {
    ...world,
    pages: { ...world.pages, terms: Object.fromEntries(all.map((id) => [id, SIM_MEETING_TERMS])) },
    verification: {
      ...world.verification,
      people: Object.fromEntries(all.map((id) => [id, checked(id)])),
    },
  };
}
const as = (world: World, id: string, how: Partial<SimVerification>): World => ({
  ...world,
  verification: {
    ...world.verification,
    people: { ...world.verification.people, [id]: { ...NOT_STARTED, ...how } },
  },
});
/** The world after something that was done, not refused. */
function after<T>(world: World, act: HangoutAct<T>): World {
  expect(act.result).toMatchObject({ ok: true });
  return { ...world, ...act.patch };
}
const noted = (world: World, id: string) =>
  world.inbox.pushes.filter((p) => p.userId === id && p.kind === 'hangout');
const draft: HangoutDraft = {
  title: 'Coffee on Sunday',
  startsAt: daysAfter(NOW, 3, 17),
  people: 2,
  womenOnly: false,
  place: { kind: 'cafe', cafeId: 'grove-coffee', name: 'Grove Coffee', area: 'Gulberg III' },
};
const started = (world = ready(), some: Partial<HangoutDraft> = {}) => {
  const act = startHangout(world, me, { ...draft, ...some }, NOW);
  const next = after(world, act);
  return { world: next, id: next.hangouts.hangouts.at(-1)!.id };
};

describe('the place', () => {
  const everything = (world: World, id: string) =>
    JSON.stringify([
      tabOf(world, id, NOW),
      hangoutPageFor(world, id, WALK, NOW),
      requestsFor(world, id, WALK, NOW),
      noted(world, id),
      personPageOf(world, id, OMAR_PAGE, NOW, () => null),
    ]);

  it('is known to nobody until the starter says yes, and to nobody who is out again', () => {
    let world = ready();
    expect(everything(world, me)).not.toContain(SECRET);
    expect(hangoutPageFor(world, me, WALK, NOW)).toMatchObject({
      area: 'Gulberg III',
      place: null,
      chatId: null,
      button: 'ask',
    });

    world = after(world, askHangout(world, me, WALK, NOW));
    expect(hangoutPageFor(world, me, WALK, NOW)).toMatchObject({ mine: 'asked', place: null });
    expect(everything(world, me)).not.toContain(SECRET);

    world = after(world, answerRequest(world, OMAR_PAGE, WALK, me, true, NOW));
    expect(hangoutPageFor(world, me, WALK, NOW)).toMatchObject({
      mine: 'going',
      place: { kind: 'elsewhere', name: SECRET },
    });
    // The page and its row in Yours: no notice says it, and none says the area.
    expect(tabOf(world, me, NOW).yours.find((h) => h.id === WALK)).toMatchObject({ where: SECRET });
    expect(JSON.stringify(noted(world, me))).not.toMatch(new RegExp(`${SECRET}|Gulberg`));
    expect(JSON.stringify(withoutPlaces(tabOf(world, me, NOW)))).not.toContain(SECRET);

    const left = after(world, leaveHangout(world, me, WALK, NOW));
    expect(everything(left, me)).not.toContain(SECRET);
    const out = after(world, removeGuest(world, OMAR_PAGE, WALK, me, NOW));
    expect(hangoutPageFor(out, me, WALK, NOW)).toMatchObject({ mine: 'declined', button: null });
    expect(everything(out, me)).not.toContain(SECRET);
    const cancelled = after(world, cancelHangout(world, OMAR_PAGE, WALK, NOW));
    expect(everything(cancelled, me)).not.toContain(SECRET);
  });

  it('is in no copy the phone keeps, not even of a page it was shown on', () => {
    const world = ready();
    const page = hangoutPageFor(world, me, CHESS, NOW)!;
    expect(page.place).toMatchObject({ cafe: { name: 'Grove Coffee' } });
    const kept = JSON.stringify(withoutPlaces(page));
    expect(kept).not.toContain('Grove Coffee');
    expect(kept).not.toContain(page.chatId!);

    const copy = fromCopy(withoutPlaces(tabOf(world, me, NOW)), false);
    expect(copy.yours[0]).toMatchObject({
      title: 'Coffee and chess',
      area: 'Gulberg III',
      startsAt: null,
      starter: null,
      mine: null,
      placesLeft: null,
      button: null,
    });
    // One for women only is not in it at all.
    expect(copy.open.map((h) => h.id)).toContain(WALK);
    expect(copy.open.map((h) => h.id)).not.toContain(SKETCHING);
  });

  it('may not be in the title, which everybody reads', () => {
    const inTitle = startHangout(ready(), me, { ...draft, title: 'Tea at grove coffee' }, NOW);
    expect(inTitle.result).toEqual({ ok: false, reason: 'place_in_title' });
    expect(refusalText('place_in_title', undefined, new Date(NOW))).not.toContain('Grove');
  });
});

describe('who sees one', () => {
  it('locks everything but the title, the day and the area until the team has checked somebody', () => {
    const world = as(ready(), me, {});
    const tab = tabOf(world, me, NOW);
    expect(tab.access).toBe('verify');
    expect(tab.open.find((h) => h.id === WALK)).toMatchObject({
      locked: true,
      startsAt: null,
      starter: null,
      button: 'verify',
    });
    expect(askHangout(world, me, WALK, NOW).result).toEqual({ ok: false, reason: 'verify' });
    expect(startHangout(world, me, draft, NOW).result).toEqual({ ok: false, reason: 'verify' });
  });

  it('keeps one for women from everybody else, as if it were not there', () => {
    const world = ready();
    expect(hangoutPageFor(world, me, SKETCHING, NOW)).toMatchObject({ womenOnly: true });
    for (const who of [
      as(world, me, { state: 'approved', verified: true, saysWoman: false }),
      as(world, me, {}),
    ]) {
      expect(hangoutPageFor(who, me, SKETCHING, NOW)).toBeNull();
      expect(tabOf(who, me, NOW).open.map((h) => h.id)).not.toContain(SKETCHING);
    }
    expect(askHangout(world, OMAR_PAGE, SKETCHING, NOW).result).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect(NOT_AVAILABLE).toBe("This hangout isn't available. It may be over.");
  });

  it('shows two who are apart nothing of each other', () => {
    const world = ready();
    const blocked = {
      ...world,
      pages: { ...world.pages, blocks: [{ by: OMAR_PAGE, id: me }] },
    };
    expect(hangoutPageFor(blocked, me, WALK, NOW)).toBeNull();
    expect(tabOf(blocked, me, NOW).open.map((h) => h.id)).not.toContain(WALK);
  });
});

describe('starting one', () => {
  it('is one at a time, for 2 to 8 people, up to 14 days ahead', () => {
    const { world, id } = started();
    expect(startHangout(world, me, draft, NOW).result).toEqual({
      ok: false,
      reason: 'one_open',
      hangoutId: id,
    });
    const no = (some: Partial<HangoutDraft>) =>
      startHangout(ready(), me, { ...draft, ...some }, NOW).result;
    expect(no({ startsAt: new Date(NOW - 1).toISOString() })).toMatchObject({
      reason: 'starts_at',
    });
    expect(no({ startsAt: daysAfter(NOW, 15, 0) })).toMatchObject({ reason: 'starts_at' });
    expect(no({ startsAt: daysAfter(NOW, 14, 23, 30) })).toMatchObject({ ok: true });
    expect(no({ people: 1 })).toMatchObject({ ok: false });
    expect(no({ people: 9 })).toMatchObject({ ok: false });
    expect(no({ title: 'Call 0300 1234567' })).toMatchObject({ reason: 'contact' });
    const man = as(ready(), me, { state: 'approved', verified: true, saysWoman: false });
    expect(startHangout(man, me, { ...draft, womenOnly: true }, NOW).result).toEqual({
      ok: false,
      reason: 'women',
    });
  });

  it('can be started again once the last one is cancelled', () => {
    const { world, id } = started();
    const free = after(world, cancelHangout(world, me, id, NOW));
    expect(startHangout(free, me, draft, NOW).result).toMatchObject({ ok: true });
  });
});

describe('requests', () => {
  const asked = () => {
    const { world, id } = started();
    return {
      id,
      world: [OMAR_PAGE, MAHAM_PAGE, BILAL_PAGE].reduce(
        (now, who) => after(now, askHangout(now, who, id, NOW)),
        world,
      ),
    };
  };

  it('come in order, and are answered until it is full', () => {
    const { id, world: start } = asked();
    let world = start;
    expect(requestsFor(world, me, id, NOW)!.waiting.map((p) => p.id)).toEqual([
      OMAR_PAGE,
      MAHAM_PAGE,
      BILAL_PAGE,
    ]);
    expect(requestsFor(world, OMAR_PAGE, id, NOW)).toBeNull();
    world = after(world, answerRequest(world, me, id, OMAR_PAGE, true, NOW));
    world = after(world, answerRequest(world, me, id, MAHAM_PAGE, true, NOW));
    expect(requestsFor(world, me, id, NOW)).toMatchObject({ full: true, going: 2 });
    expect(answerRequest(world, me, id, BILAL_PAGE, true, NOW).result).toEqual({
      ok: false,
      reason: 'full',
    });
    world = after(world, answerRequest(world, me, id, BILAL_PAGE, false, NOW));
    expect(askHangout(world, BILAL_PAGE, id, NOW).result).toEqual({
      ok: false,
      reason: 'declined',
    });
    // Somebody who asks a full one is told so.
    expect(askHangout(world, HIRA.id, id, NOW).result).toEqual({ ok: false, reason: 'full' });
    // The chat has the starter and the two who are in.
    const chat = world.chats.chats.find((c) => c.hangoutId === id)!;
    expect(chat.members.filter((m) => !m.out).map((m) => m.id)).toEqual([
      me,
      OMAR_PAGE,
      MAHAM_PAGE,
    ]);
  });

  it('can be taken back, and lapse when it starts', () => {
    const { id, world } = asked();
    const back = after(world, withdrawRequest(world, OMAR_PAGE, id, NOW));
    expect(requestsFor(back, me, id, NOW)!.waiting).toHaveLength(2);
    expect(answerRequest(back, me, id, OMAR_PAGE, true, NOW).result).toMatchObject({
      reason: 'not_found',
    });
    const begun = Date.parse(draft.startsAt) + HOUR_MS;
    expect(requestsFor(world, me, id, begun)).toMatchObject({ status: 'on', waiting: [] });
    expect(answerRequest(world, me, id, OMAR_PAGE, true, begun).result).toMatchObject({
      reason: 'started',
    });
    expect(hangoutPageFor(world, OMAR_PAGE, id, begun)).toMatchObject({ button: 'over' });
  });
});

describe('changing it', () => {
  it('tells everybody going of a new time or place alone, and never says the place', () => {
    const { id, world: start } = started();
    let world = after(start, askHangout(start, OMAR_PAGE, id, NOW));
    world = after(world, answerRequest(world, me, id, OMAR_PAGE, true, NOW));
    const before = noted(world, OMAR_PAGE).length;
    const quiet = after(world, changeHangout(world, me, id, { title: 'Tea', people: 5 }, NOW));
    expect(noted(quiet, OMAR_PAGE)).toHaveLength(before);
    const moved = after(
      world,
      changeHangout(
        world,
        me,
        id,
        {
          place: {
            kind: 'elsewhere',
            name: SECRET,
            area: 'Model Town',
            near: { lat: 0, lon: 0 },
          },
        },
        NOW,
      ),
    );
    expect(noted(moved, OMAR_PAGE)).toHaveLength(before + 1);
    expect(JSON.stringify(noted(moved, OMAR_PAGE))).not.toMatch(/banyan|Model Town/);
    expect(noted(moved, OMAR_PAGE).at(-1)).toMatchObject({
      title: 'A hangout has changed',
      body: expect.stringMatching(
        /^Coffee on Sunday, .+, 5\spm\. The place has changed\. You keep/,
      ),
    });
    const later = after(
      world,
      changeHangout(world, me, id, { startsAt: daysAfter(NOW, 4, 18) }, NOW),
    );
    expect(noted(later, OMAR_PAGE).at(-1)).toMatchObject({
      title: 'A hangout has changed',
      body: expect.stringMatching(/, 6\spm\. The time has changed\. You keep/),
    });
    expect(changeHangout(world, me, id, { womenOnly: true }, NOW).result).toMatchObject({
      reason: 'who',
    });
  });

  it('keeps room for those who are going', () => {
    const { id, world: start } = started(ready(), { people: 3 });
    const world = [OMAR_PAGE, MAHAM_PAGE, BILAL_PAGE].reduce((now, who) => {
      const asked = after(now, askHangout(now, who, id, NOW));
      return after(asked, answerRequest(asked, me, id, who, true, NOW));
    }, start);
    expect(changeHangout(world, me, id, { people: 2 }, NOW).result).toMatchObject({
      reason: 'going',
    });
  });
});

describe('parting', () => {
  it('takes a blocked guest out of yours, and yourself out of one you both go to', () => {
    const { id, world: start } = started();
    const asked = after(start, askHangout(start, OMAR_PAGE, id, NOW));
    const world = after(asked, answerRequest(asked, me, id, OMAR_PAGE, true, NOW));
    const guests = (patch: ReturnType<typeof blockInHangouts>, which: string) =>
      patch.hangouts.hangouts.find((h) => h.id === which)!.guests;
    expect(guests(blockInHangouts(world, me, OMAR_PAGE, NOW), id)).toEqual([]);
    // Ayesha and Maham both go to Bilal's: whoever blocks leaves.
    expect(guests(blockInHangouts(world, me, MAHAM_PAGE, NOW), CHESS)).toEqual([MAHAM_PAGE]);
    expect(guests(blockInHangouts(world, me, BILAL_PAGE, NOW), CHESS)).toEqual([MAHAM_PAGE]);
  });

  it('lets somebody leave, and take a request back, after hiding who started it', () => {
    const { pages, ...world } = ready();
    const hid = (id: string): World => ({
      ...world,
      pages: { ...pages, hidden: { ...pages.hidden, [me]: [id] } },
    });
    const left = leaveHangout(hid(BILAL_PAGE), me, CHESS, NOW);
    // Hidden, there is nothing of it to see after.
    expect(left.result).toEqual({ ok: true, data: null });
    expect(after(hid(BILAL_PAGE), left).hangouts.hangouts[0]!.guests).toEqual([MAHAM_PAGE]);
    const asked = after(ready(), askHangout(ready(), me, WALK, NOW));
    const hidden = { ...asked, pages: hid(OMAR_PAGE).pages };
    expect(withdrawRequest(hidden, me, WALK, NOW).result).toEqual({ ok: true, data: null });
  });

  it('cancels the hangouts of an account that is gone', () => {
    const { id, world } = started();
    const part = forgetHangouts(world, me, NOW);
    expect(part.hangouts.find((h) => h.id === id)!.cancelledAt).not.toBeNull();
    expect(part.hangouts.find((h) => h.id === CHESS)!.guests).toEqual([MAHAM_PAGE]);
  });

  it('cannot be done once it is over, a day after it began', () => {
    const over = Date.parse(daysAfter(NOW, 1, 16)) + DAY_MS;
    const world = ready();
    expect(leaveHangout(world, me, CHESS, over).result).toMatchObject({ reason: 'over' });
    expect(tabOf(world, me, over).yours).toEqual([]);
  });
});
