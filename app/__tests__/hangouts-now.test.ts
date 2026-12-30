// Hangouts that are on now (docs/LAUNCH-FLOWS.md, flows 3, 9, 11 and 13), in the simulated world: who is
// told where, how one begins and ends, and what it does to the check-in it was started from.
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE, ZAIN_PAGE } from '../src/data/invented';
import { withoutPlaces } from '../src/data/copies';
import { nearLine } from '../src/data/near';
import { noticesOf } from '../src/data/sim/read/notifications';
import {
  checkIn,
  checkInOf,
  friendsAtCafesOf,
  leaveCafe,
  shareCheckIn,
} from '../src/data/sim/rules/checkIns';
import {
  answerRequest,
  askHangout,
  blockInHangouts,
  endOwnNow,
  hangoutPageFor,
  leaveHangout,
  nearOf,
  requestsFor,
  shownAreaOf,
  startHangout,
  startNow,
  tabOf,
  withdrawRequest,
  type HangoutAct,
} from '../src/data/sim/rules/hangouts';
import { nowId, together } from '../src/data/sim/rules/hangoutTie';
import { SIM_MEETING_TERMS } from '../src/data/sim/rules/pages';
import { seedWorld } from '../src/data/sim/seed';
import {
  CHESS,
  DRAFTS,
  FILMS,
  FRIEND_NOW,
  READING,
  SKETCHING,
  STRANGER_NOW,
  WALK,
  WINDOW,
  WOMEN_NOW,
  ZARA_NOW,
} from '../src/data/sim/seed/hangouts';
import { NOT_STARTED } from '../src/data/sim/seed/verification';
import { HOUR_MS, MINUTE_MS } from '../src/data/sim/time';
import type { SimVerification, World } from '../src/data/sim/types';
import { BOARD_START } from '../testing/world';

const me = AYESHA.id;
const NOW = BOARD_START;
const HERE = 'check-in-1';

const as = (world: World, id: string, how: Partial<SimVerification>): World => ({
  ...world,
  verification: {
    ...world.verification,
    people: { ...world.verification.people, [id]: { ...NOT_STARTED, ...how } },
  },
});
const woman = { state: 'approved', verified: true, saysWoman: true } as const;
const man = { ...woman, saysWoman: false } as const;

/** Everybody is checked and has accepted the rules. */
function ready(): World {
  const people = [me, HIRA.id, OMAR_PAGE, BILAL_PAGE, MAHAM_PAGE, ZAIN_PAGE];
  const men = [OMAR_PAGE, BILAL_PAGE, ZAIN_PAGE];
  const world = seedWorld(NOW, 0);
  return people.reduce((w, id) => as(w, id, men.includes(id) ? man : woman), {
    ...world,
    pages: {
      ...world.pages,
      terms: Object.fromEntries(people.map((id) => [id, SIM_MEETING_TERMS])),
    },
  });
}
function after<T>(world: World, act: HangoutAct<T>): World {
  expect(act.result).toMatchObject({ ok: true });
  return { ...world, ...act.patch };
}
/** Ayesha is at a café; `share`: her answer about friends. */
function here(world = ready(), share = false, cafeId = 'fernhouse', at = NOW): World {
  const made = checkIn(world, me, cafeId, HERE, at);
  const there = { ...world, checkIns: made.part! };
  return { ...there, checkIns: shareCheckIn(there, me, HERE, share, at).part! };
}
const NEW = {
  id: 'new-one',
  checkInId: HERE,
  title: 'Coffee and a chat',
  people: 3,
  womenOnly: false,
};
const MADE = 'hangout-new-one';
const on = (world = here(), some: Partial<typeof NEW> = {}, at = NOW): World =>
  after(world, startNow(world, me, { ...NEW, ...some }, at));
const left = (world: World, at = NOW): World => ({
  ...world,
  ...endOwnNow(world, me, at),
  checkIns: leaveCafe(world.checkIns, me, HERE, at),
});
const friendsSee = (world: World, id: string, at = NOW) =>
  friendsAtCafesOf(world, id, at).find((f) => f.person.id === me) ?? null;
const everything = (world: World, id: string, at = NOW) =>
  JSON.stringify([
    tabOf(world, id, at),
    nearOf(world, id, at),
    hangoutPageFor(world, id, MADE, at),
    noticesOf(world, id, at),
    friendsAtCafesOf(world, id, at),
  ]);

describe('who sees what (flow 13)', () => {
  const page = (world: World, name: string, id = me) =>
    hangoutPageFor(world, id, nowId(world, name, NOW), NOW);
  const listed = (world: World, id = me) => tabOf(world, id, NOW).onNow.map((h) => h.id);

  it('gives a friend the café while it is on now, checked by the team or not', () => {
    const world = ready();
    expect(page(world, FRIEND_NOW)).toMatchObject({
      now: true,
      status: 'on',
      locked: false,
      where: 'Fernhouse',
      place: { kind: 'cafe', cafe: { id: 'fernhouse' } },
      mine: 'none',
      button: 'ask',
      chatId: null,
      coming: null,
    });
    expect(page(as(world, me, {}), FRIEND_NOW)).toMatchObject({
      locked: false,
      where: 'Fernhouse',
      place: { kind: 'cafe', cafe: { id: 'fernhouse' } },
      starter: { name: 'Omar' },
      guests: [],
      button: 'verify',
    });
    // Planned: the area, for a friend too, and no more than the day while not checked.
    expect(hangoutPageFor(world, me, WALK, NOW)).toMatchObject({ where: null, place: null });
    expect(hangoutPageFor(as(world, me, {}), me, WALK, NOW)).toMatchObject({
      locked: true,
      starter: null,
      startsAt: null,
    });
  });

  it('gives a stranger the area alone, and the end only to somebody who is checked', () => {
    const world = ready();
    const theirs = page(world, STRANGER_NOW);
    expect(theirs).toMatchObject({
      now: true,
      where: null,
      place: null,
      area: 'Gulberg II',
      starter: { name: 'Bilal' },
      button: 'ask',
      placesLeft: 1,
    });
    expect(theirs?.until).not.toBeNull();
    expect(page(as(world, me, {}), STRANGER_NOW)).toMatchObject({
      now: true,
      status: 'on',
      locked: true,
      until: null,
      startsAt: null,
      starter: null,
      where: null,
      place: null,
      area: 'Gulberg II',
      button: 'verify',
    });
    expect(JSON.stringify([tabOf(world, me, NOW), nearOf(world, me, NOW)])).not.toContain(
      'Larkspur',
    );
  });

  it('says a planned one by its day to somebody who is not checked: nothing moves as it begins', () => {
    const world = as(ready(), me, {});
    const start = Date.parse(world.hangouts.hangouts.find((h) => h.id === WALK)!.startsAt);
    const at = start + HOUR_MS;
    expect(hangoutPageFor(world, me, WALK, at)).toMatchObject({
      status: 'coming',
      button: 'verify',
    });
    expect(nearOf(world, me, at).hangouts.map((h) => h.id)).toContain(WALK);
    expect(hangoutPageFor(world, me, WALK, start + 12 * HOUR_MS)).toMatchObject({ status: 'over' });
    expect(nearOf(ready(), me, at).hangouts.map((h) => h.id)).not.toContain(WALK);
  });

  it.each([
    ['a verified man', man],
    ['somebody who is not checked', {}],
  ])('has nothing of one for women for %s', (_, how) => {
    const world = as(ready(), me, how);
    expect(page(world, WOMEN_NOW)).toBeNull();
    expect(hangoutPageFor(world, me, SKETCHING, NOW)).toBeNull();
    const all = JSON.stringify([tabOf(world, me, NOW), nearOf(world, me, NOW)]);
    expect(all).not.toMatch(/slow hour|Sketching/);
    expect(page(ready(), WOMEN_NOW)).toMatchObject({ womenOnly: true, button: 'ask' });
  });

  it('has nothing of somebody who blocked them, or whom they hid', () => {
    const world = ready();
    expect(page(world, ZARA_NOW)).toBeNull();
    expect(hangoutPageFor(world, me, WINDOW, NOW)).toBeNull();
    const all = JSON.stringify([tabOf(world, me, NOW), nearOf(world, me, NOW)]);
    expect(all).not.toMatch(/Zara|Cake for three|by the window/);
    const hid = { ...world, pages: { ...world.pages, hidden: { [me]: [OMAR_PAGE] } } };
    expect(page(hid, FRIEND_NOW)).toBeNull();
    expect(listed(world)).toHaveLength(3);
    expect(listed(hid)).toHaveLength(2);
  });

  it('says the area only where it hides the café', () => {
    expect(['Gulberg III', 'Model Town', 'DHA Phase 5'].map(shownAreaOf)).toEqual([
      'Gulberg III',
      'Model Town',
      'DHA Phase 5',
    ]);
    // Two cafés: the city alone. And "Gulberg" would say that it is in none of its big parts.
    expect(shownAreaOf('Garden Town')).toBeNull();
    expect(shownAreaOf('Gulberg V')).toBeNull();
    expect(hangoutPageFor(ready(), me, DRAFTS, NOW)).toMatchObject({ area: null, city: 'Lahore' });
  });
});

describe('the line above the map and its list (flow 3)', () => {
  const ids = (world: World, area: string | null = 'Gulberg III') =>
    nearLine(nearOf(world, me, NOW), area).rows.map((row) =>
      row.kind === 'hangout' ? row.hangout.id : row.event.id,
    );

  it('counts what they could still join, on now first, then the soonest', () => {
    const world = ready();
    const line = nearLine(nearOf(world, me, NOW), 'Gulberg III');
    expect(line).toMatchObject({ now: 2, week: 4, events: 0, group: 'Gulberg' });
    expect(ids(world)).toEqual([
      nowId(world, FRIEND_NOW, NOW),
      nowId(world, STRANGER_NOW, NOW),
      WALK,
      SKETCHING,
    ]);
    // Not one they go to, and not one next week.
    expect(ids(world, null)).not.toContain(CHESS);
    expect(ids(world, null)).not.toContain(FILMS);
    expect(ids(world, null)).toEqual(expect.arrayContaining([DRAFTS, READING]));
  });

  it('leaves out one they asked for, a full one and their own', () => {
    let world = after(ready(), askHangout(ready(), me, WALK, NOW));
    expect(ids(world)).not.toContain(WALK);
    world = on(here());
    expect(ids(world)).not.toContain(MADE);
    expect(tabOf(world, me, NOW)).toMatchObject({ ownNow: MADE, own: null });
    expect(tabOf(world, me, NOW).onNow[0]).toMatchObject({ id: MADE, where: 'Fernhouse' });
    const h = world.hangouts.hangouts.at(-1)!;
    const full = { ...world.hangouts, hangouts: [{ ...h, guests: [OMAR_PAGE, BILAL_PAGE, me] }] };
    expect(nearOf({ ...world, hangouts: full }, MAHAM_PAGE, NOW).hangouts).not.toContainEqual(
      expect.objectContaining({ id: MADE }),
    );
  });

  it('is titles, days and areas for somebody who is not checked, with the events', () => {
    const session = { userId: me } as World['auth']['session'];
    const signedIn = { ...ready(), auth: { ...ready().auth, session } };
    const near = nearOf(as(signedIn, me, {}), me, NOW);
    expect(near.access).toBe('verify');
    const { rows, events, week } = nearLine(near, 'Gulberg III');
    expect(events).toBeGreaterThan(0);
    expect(rows).toHaveLength(events + week);
    near.events.forEach((event) =>
      expect(Object.keys(event).sort()).toEqual(
        ['area', 'community', 'day', 'group', 'id', 'title'].sort(),
      ),
    );
    const strangers = near.hangouts.filter((h) => h.where === null);
    expect(strangers.every((h) => h.locked && !h.starter && !h.startsAt && !h.placesLeft)).toBe(
      true,
    );
    // The friend's that is on now, and nothing else, says where.
    expect(near.hangouts.filter((h) => h.where).map((h) => h.where)).toEqual(['Fernhouse']);
    expect(nearOf(signedIn, me, NOW).events).toEqual([]);
  });
});

describe('starting one now (flow 9)', () => {
  it('is on at once at the café, for two hours, and the check-in lasts as long', () => {
    const later = NOW + 40 * MINUTE_MS;
    const world = on(here(), {}, later);
    const until = new Date(later + 2 * HOUR_MS).toISOString();
    expect(hangoutPageFor(world, me, MADE, later)).toMatchObject({
      now: true,
      status: 'on',
      mine: 'starter',
      until,
      where: 'Fernhouse',
      coming: [],
      waiting: 0,
      people: 3,
      button: null,
    });
    expect(checkInOf(world, me, later)).toMatchObject({
      until,
      hangout: { id: MADE, title: NEW.title, waiting: 0 },
    });
    // A second try after a lost connection is the same one, and nobody is told twice.
    const again = startNow(world, me, NEW, later);
    expect(again.result).toMatchObject({ ok: true, data: { id: MADE } });
    expect({ ...world, ...again.patch }.inbox).toBe(world.inbox);
  });

  it('is refused by the check, the terms, the team, and where they are not', () => {
    const refusal = (world: World, some: Partial<typeof NEW> = {}, at = NOW) =>
      startNow(world, me, { ...NEW, ...some }, at).result;
    const no = (reason: string) => expect.objectContaining({ ok: false, reason });
    expect(refusal(as(here(), me, {}))).toEqual(no('verify'));
    expect(refusal({ ...here(), pages: { ...here().pages, terms: {} } })).toEqual(no('terms'));
    expect(refusal(ready())).toEqual(no('not_here'));
    expect(refusal(here(), { checkInId: 'another' })).toEqual(no('not_here'));
    expect(refusal(here(), {}, NOW + 2 * HOUR_MS)).toEqual(no('not_here'));
    expect(refusal(here(), { title: 'See you at Fernhouse' })).toEqual(no('place_in_title'));
    expect(refusal(here(), { people: 1 })).toEqual(no('refused'));
    expect(refusal(as(here(), me, man), { womenOnly: true })).toEqual(no('women'));
    expect(refusal(on(), { id: 'second' })).toEqual({
      ok: false,
      reason: 'hangout_on',
      hangoutId: MADE,
    });
  });

  it('counts not against the one they planned, nor that one against it', () => {
    const draft = {
      title: 'Coffee on Sunday',
      startsAt: new Date(NOW + 50 * HOUR_MS).toISOString(),
      people: 2,
      womenOnly: false,
      place: { kind: 'cafe', cafeId: 'juniper', name: 'Juniper', area: 'Gulberg III' },
    } as const;
    const both = on(here(after(ready(), startHangout(ready(), me, draft, NOW))));
    expect(tabOf(both, me, NOW)).toMatchObject({ own: 'hangout-1', ownNow: MADE });
    expect(startHangout(on(), me, draft, NOW).result).toMatchObject({ ok: true });
  });

  it('tells friends the café, at most three times a day, and only while it is true', () => {
    const world = on();
    const [notice] = noticesOf(world, HIRA.id, NOW);
    expect(notice).toMatchObject({
      kind: 'friend_hangout',
      title: 'Ayesha started a hangout',
      body: 'Coffee and a chat, now at Fernhouse',
      target: { screen: 'hangout', hangoutId: MADE },
    });
    const sent = (w: World) => w.inbox.pushes.filter((p) => p.kind === 'friend_hangout').length;
    expect(sent(world)).toBeGreaterThan(0);
    const hers = (w: World, at = NOW) =>
      noticesOf(w, HIRA.id, at).filter((n) => n.kind === 'friend_hangout');
    expect(hers(left(world))).toEqual([]);
    expect(hers(world, NOW + 2 * HOUR_MS)).toEqual([]);
    expect(hers({ ...world, friends: { ...world.friends, friendships: [] } })).toEqual([]);

    let many = world;
    for (const id of ['two', 'three', 'four']) {
      many = on({ ...many, ...endOwnNow(many, me, NOW) }, { id });
      expect(hers(many)).toHaveLength(id === 'four' ? 0 : 1);
    }
  });

  it('of one for women tells and shows only friends who are verified women', () => {
    const forWomen = on(here(), { womenOnly: true });
    expect(noticesOf(forWomen, HIRA.id, NOW)[0]?.kind).toBe('friend_hangout');
    expect(friendsSee(forWomen, HIRA.id)).toMatchObject({ cafe: { id: 'fernhouse' } });
    expect(noticesOf(forWomen, OMAR_PAGE, NOW)).toEqual([]);
    expect(everything(forWomen, OMAR_PAGE)).not.toContain(NEW.title);
    expect(friendsSee(forWomen, OMAR_PAGE)).toBeNull();
    const hiraNot = on(here(as(ready(), HIRA.id, {})), { womenOnly: true });
    expect(everything(hiraNot, HIRA.id)).not.toContain(NEW.title);
    expect(friendsSee(hiraNot, HIRA.id)).toBeNull();
  });

  it('of one for women keeps its longer end from friends who may not see it', () => {
    const at = NOW + HOUR_MS;
    const world = on(here(ready(), true), { womenOnly: true }, at);
    const until = (ms: number) => ({ until: new Date(ms).toISOString() });
    expect(friendsSee(world, HIRA.id, at)).toMatchObject(until(at + 2 * HOUR_MS));
    expect(friendsSee(world, OMAR_PAGE, at)).toMatchObject(until(NOW + 2 * HOUR_MS));
    expect(friendsSee(world, OMAR_PAGE, NOW + 2 * HOUR_MS)).toBeNull();
  });

  it('after "Not now" shows them to friends while it is on, and no longer', () => {
    const quiet = here();
    expect(friendsSee(quiet, HIRA.id)).toBeNull();
    const world = on(quiet);
    expect(friendsSee(world, HIRA.id)).toMatchObject({
      cafe: { id: 'fernhouse' },
      until: new Date(NOW + 2 * HOUR_MS).toISOString(),
    });
    expect(friendsSee(left(world), HIRA.id)).toBeNull();
    expect(friendsSee(world, HIRA.id, NOW + 2 * HOUR_MS)).toBeNull();
    expect(friendsSee(world, BILAL_PAGE)).toBeNull();
  });
});

describe('asking and answering while it is on (flow 11)', () => {
  const theirs = () => nowId(ready(), STRANGER_NOW, NOW);

  it('gives the café and the chat with the yes, and takes them back when they go', () => {
    let world = after(ready(), askHangout(ready(), me, theirs(), NOW));
    expect(hangoutPageFor(world, me, theirs(), NOW)).toMatchObject({
      mine: 'asked',
      button: 'requestSent',
      place: null,
    });
    expect(tabOf(world, me, NOW).onNow[0]).toMatchObject({ id: theirs(), mine: 'asked' });
    expect(together(world, me, BILAL_PAGE, NOW)).toBe(true);
    const back = after(world, withdrawRequest(world, me, theirs(), NOW));
    expect(hangoutPageFor(back, me, theirs(), NOW)).toMatchObject({ mine: 'none', button: 'ask' });

    world = after(world, answerRequest(world, BILAL_PAGE, theirs(), me, true, NOW));
    const page = hangoutPageFor(world, me, theirs(), NOW)!;
    expect(page).toMatchObject({ mine: 'going', where: 'Larkspur', button: 'youAreGoing' });
    expect(world.chats.chats.find((c) => c.id === page.chatId)?.members).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: me, out: false })]),
    );
    const gone = after(world, leaveHangout(world, me, theirs(), NOW));
    expect(hangoutPageFor(gone, me, theirs(), NOW)).toMatchObject({ place: null, chatId: null });
    expect(JSON.stringify([tabOf(gone, me, NOW), nearOf(gone, me, NOW)])).not.toContain('Larkspur');
  });

  it('can come in until it ends, and the starter answers until then', () => {
    let world = on();
    const at = NOW + HOUR_MS;
    world = after(world, askHangout(world, HIRA.id, MADE, at));
    world = after(world, askHangout(world, BILAL_PAGE, MADE, at));
    expect(checkInOf(world, me, at)?.hangout?.waiting).toBe(2);
    expect(requestsFor(world, me, MADE, at)).toMatchObject({
      now: true,
      status: 'on',
      waiting: [{ id: HIRA.id }, { id: BILAL_PAGE }],
    });
    world = after(world, answerRequest(world, me, MADE, HIRA.id, true, at));
    expect(hangoutPageFor(world, me, MADE, at)).toMatchObject({ coming: ['Hira'], going: 1 });
    expect(hangoutPageFor(world, HIRA.id, MADE, at)).toMatchObject({ coming: null });
    const end = NOW + 2 * HOUR_MS;
    // She was not in it: for her it is gone.
    expect(askHangout(world, MAHAM_PAGE, MADE, end).result).toMatchObject({ reason: 'not_found' });
    expect(answerRequest(world, me, MADE, BILAL_PAGE, true, end).result.ok).toBe(false);
  });

  it('is told when somebody else took the last place at that moment', () => {
    const world = ready();
    const hangouts = world.hangouts.hangouts.map((h) =>
      h.id === READING ? { ...h, people: 2, lastPlaceGoes: true as const } : h,
    );
    const before = { ...world, hangouts: { ...world.hangouts, hangouts } };
    expect(hangoutPageFor(before, me, READING, NOW)).toMatchObject({
      placesLeft: 1,
      button: 'ask',
    });
    const { patch, result } = askHangout(before, me, READING, NOW);
    expect(result).toEqual({ ok: false, reason: 'full' });
    expect(hangoutPageFor({ ...before, ...patch }, me, READING, NOW)).toMatchObject({
      placesLeft: 0,
      button: 'full',
    });
  });

  it('a block takes them out of one that is on, and the café with it', () => {
    let world = on();
    world = after(world, askHangout(world, HIRA.id, MADE, NOW));
    world = after(world, answerRequest(world, me, MADE, HIRA.id, true, NOW));
    const blocked: World = {
      ...world,
      ...blockInHangouts(world, me, HIRA.id, NOW),
      pages: { ...world.pages, blocks: [{ by: me, id: HIRA.id }] },
    };
    expect(everything(blocked, HIRA.id)).not.toContain('Fernhouse');
    expect(hangoutPageFor(blocked, HIRA.id, MADE, NOW)).toBeNull();
    expect(friendsSee(blocked, HIRA.id)).toBeNull();
    expect(hangoutPageFor(blocked, me, MADE, NOW)).toMatchObject({ going: 0 });
  });
});

describe('how it ends', () => {
  const withTwo = () => {
    let world = on();
    for (const id of [BILAL_PAGE, HIRA.id]) world = after(world, askHangout(world, id, MADE, NOW));
    return after(world, answerRequest(world, me, MADE, BILAL_PAGE, true, NOW));
  };
  const about = (world: World, id: string, at: number) =>
    noticesOf(world, id, at).filter(
      (n) => n.kind === 'hangout' && n.title === 'The hangout has ended',
    );

  it('after two hours by itself: nobody is told, and the place is gone for all but the starter', () => {
    const world = withTwo();
    const end = NOW + 2 * HOUR_MS;
    expect(about(world, BILAL_PAGE, end)).toEqual([]);
    expect(everything(world, BILAL_PAGE, end)).not.toContain('Fernhouse');
    expect(hangoutPageFor(world, BILAL_PAGE, MADE, end)).toMatchObject({
      status: 'over',
      button: 'over',
      place: null,
      chatId: expect.any(String),
    });
    expect(hangoutPageFor(world, me, MADE, end)).toMatchObject({ where: 'Fernhouse' });
    expect(tabOf(world, me, end)).toMatchObject({ ownNow: null });
    expect(checkInOf(world, me, end)).toBeNull();
  });

  it('when the starter leaves: who is in it or waits is told once, and not where', () => {
    const at = NOW + 30 * MINUTE_MS;
    const world = left(withTwo(), at);
    for (const id of [BILAL_PAGE, HIRA.id]) {
      const told = about(world, id, at);
      expect(told).toHaveLength(1);
      expect(JSON.stringify(told)).not.toMatch(/Fernhouse|Gulberg|left/);
      expect(everything(world, id, at)).not.toContain('Fernhouse');
    }
    // Who was in it has its chat for the rest of the day. Who only waited has none: the hangout's page.
    expect(about(world, BILAL_PAGE, at)[0]).toMatchObject({
      body: expect.stringMatching(/^Coffee and a chat\. The chat stays open until /),
      target: { screen: 'chat', chatId: hangoutPageFor(world, BILAL_PAGE, MADE, at)!.chatId },
    });
    expect(about(world, HIRA.id, at)[0]).toMatchObject({
      body: 'Coffee and a chat. There are others in the app.',
      target: { screen: 'hangout', hangoutId: MADE },
    });
    expect(checkInOf(world, me, at)).toBeNull();
    const { chatId } = hangoutPageFor(world, BILAL_PAGE, MADE, at)!;
    const chat = world.chats.chats.find((c) => c.id === chatId);
    expect(Date.parse(chat!.closesAt!)).toBe(NOW + 24 * HOUR_MS);
  });

  it('checking in elsewhere asks first; at the same café nothing changes', () => {
    const world = on();
    expect(checkIn(world, me, 'juniper', 'next', NOW).result).toEqual({
      ok: false,
      reason: 'hangout_on',
      hangoutId: MADE,
    });
    expect(checkIn(world, me, 'fernhouse', 'next', NOW).result).toMatchObject({
      ok: true,
      checkIn: { id: HERE, hangout: { id: MADE } },
    });
    expect(checkIn(world, me, 'juniper', 'next', NOW, true).result).toMatchObject({
      ok: true,
      checkIn: { id: 'next', hangout: null },
    });
  });
});

it('keeps nothing of one that is on now, or of where any is, on the phone', () => {
  const kept = JSON.stringify(withoutPlaces(tabOf(on(), me, NOW)));
  expect(kept).not.toMatch(/Fernhouse|Coffee and a chat|Grove|best of three|slow hour/i);
  expect(JSON.parse(kept)).toMatchObject({ ownNow: null, onNow: [] });
  expect(kept).toContain('Coffee and chess');
});
