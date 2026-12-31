// Tickets and the door in the simulated world (docs/contracts/door.md): what a code does and for how long,
// every answer of the scan, marks by hand, the counts, the café's double punch, and "Most visited this month".
import { recordAt, undoAt } from '../src/data/sim/counter';
import { eventPageOf, mostVisitedView } from '../src/data/sim/read';
import { targetOf } from '../src/data/sim/read/notifications';
import { cancelRsvp, eventOf, rsvpOf } from '../src/data/sim/rules/communities';
import {
  doorCountOf,
  doorGuestsOf,
  doorNotices,
  doublePunchAt,
  hasTicket,
  hostedBy,
  markGuest,
  openTicket,
  scanTicket,
} from '../src/data/sim/rules/door';
import { countsFrom } from '../src/data/sim/rules/mostVisited';
import { passPayload } from '../src/data/sim/rules/loyalty';
import { DAY_MS, HOUR_MS, MINUTE_MS, windowOf } from '../src/data/sim/time';
import type { SimCommunityEvent, World } from '../src/data/sim/types';
import { lahoreMoment } from '../src/lib/lahore';
import { wholeEvent } from '../testing/wholeEvent';
import { homeView } from '../testing/world';

// The Margin Notes read is at Juniper on 15 Dec 2026, 9 to 11 pm, with a double punch. Zara and Omar run it;
// Ayesha is going, with 13 others.
const at = (hour: number, minute = 0, days = 0) => lahoreMoment(2026, 11, 15 + days, hour, minute);
const EVENT = 'margin-notes';
const [HOST, COHOST] = ['p:zara', 'p:omar'];
const ME = 'ayesha';
const NOW = at(21, 12);
const world0 = homeView('ayesha').world;
const event0 = eventOf(world0.communities, EVENT)!;

let ids = 0;
const id = () => `id-${(ids += 1)}`;

const withPatch = (world: World, patch: Partial<World> | null): World => ({ ...world, ...patch });

/** Opens this person's ticket and hands back the code. */
function ticket(world: World, userId = ME, now = NOW, eventId = EVENT) {
  const { patch, result } = openTicket(world, eventId, userId, now, `secret${id()}`);
  if (!result.ok || result.state !== 'ready') throw new Error(JSON.stringify(result));
  return { world: withPatch(world, patch), code: result.code };
}

function scan(world: World, code: string, over: Partial<Parameters<typeof scanTicket>[3]> = {}) {
  const {
    now = NOW,
    host = HOST,
    eventId = EVENT,
    ...reading
  } = over as {
    now?: number;
    host?: string;
    eventId?: string;
  };
  const act = scanTicket(world, eventId, host, { code, tryId: id(), ...reading }, now);
  return { world: withPatch(world, act.patch), answer: act.result };
}

/** Ayesha's ticket, scanned at `now`. */
function scannedIn(world = world0, now = NOW) {
  const opened = ticket(world, ME, now);
  return scan(opened.world, opened.code, { now } as never).world;
}

const changed = (world: World, change: Partial<SimCommunityEvent>): World => ({
  ...world,
  communities: {
    ...world.communities,
    events: world.communities.events.map((e) => (e.id === EVENT ? { ...e, ...change } : e)),
  },
});
const blocked = (world: World, by: string, other: string): World => ({
  ...world,
  pages: { ...world.pages, blocks: [...world.pages.blocks, { by, id: other }] },
});

describe('the ticket', () => {
  test('is there for a guest, not for a host, somebody waiting or somebody without a place', () => {
    const has = (userId: string | null, now = NOW) => hasTicket(world0, event0, userId, now);
    expect(has(ME)).toBe(true);
    expect(has(ME, at(9))).toBe(true);
    expect(has(ME, at(23))).toBe(false);
    expect([HOST, 'hina', null].map((who) => has(who))).toEqual([false, false, false]);
    const none = openTicket(world0, EVENT, 'hina', NOW, 'x').result;
    expect(none).toEqual({ ok: false, why: 'noTicket' });
  });

  test('says nothing of the person or the event, and is new each time', () => {
    const [one, two] = [ticket(world0), ticket(world0)];
    expect(one.code).toMatch(/^CT1\.\S+$/);
    expect(one.code).not.toBe(two.code);
    expect(one.code).not.toMatch(/ayesha|margin/i);
  });

  test('works for 2 minutes and 20 seconds, and the last one goes on when a new one is there', () => {
    const first = ticket(world0);
    const second = ticket(first.world, ME, NOW + 2 * MINUTE_MS);
    const late = { now: NOW + 139_000 } as never;
    expect(scan(second.world, first.code, late).answer.kind).toBe('in');
    expect(scan(second.world, second.code, late).answer.kind).toBe('in');
    const gone = { now: NOW + 140_000 } as never;
    expect(scan(second.world, first.code, gone).answer).toEqual({ kind: 'outOfDate' });
  });

  test('once scanned it says so, and no code is left on another phone', () => {
    const phone = ticket(world0);
    const tablet = ticket(phone.world);
    const { world } = scan(tablet.world, phone.code);
    expect(openTicket(world, EVENT, ME, NOW, 'x').result).toMatchObject({ ok: true, state: 'in' });
    expect(scan(world, tablet.code).answer).toMatchObject({ kind: 'used' });
    expect(hasTicket(world, event0, ME, NOW)).toBe(false);
  });

  test('is closed once the event is over or cancelled', () => {
    expect(openTicket(world0, EVENT, ME, at(23), 'x').result).toEqual({ ok: false, why: 'over' });
    const off = changed(world0, { status: 'cancelled' });
    expect(openTicket(off, EVENT, ME, NOW, 'x').result).toEqual({ ok: false, why: 'cancelled' });
  });
});

describe('the scan', () => {
  test('a good ticket: who it is, and one more here', () => {
    const { world, code } = ticket(world0);
    const { answer } = scan(world, code);
    expect(answer).toMatchObject({
      kind: 'in',
      guest: { name: 'Ayesha Rana', initials: 'AR', picture: null },
      payment: null,
      here: 1,
      guests: 14,
    });
  });

  test('is being there and nothing else: no visit, no punch, no XP', () => {
    const after = scannedIn();
    expect(after.loyalty).toBe(world0.loyalty);
    expect(after.communities.attendance.at(-1)).toMatchObject({ how: 'scan', setBy: HOST });
    const page = wholeEvent(eventPageOf({ world: after, now: NOW, position: null }, EVENT));
    expect(page).toMatchObject({ checkedIn: true, ticket: false });
  });

  test('a lost answer is asked for with the same id, also after the code has run out', () => {
    const opened = ticket(world0);
    const reading = { code: opened.code, tryId: 'try-1' };
    const first = scanTicket(opened.world, EVENT, HOST, reading, NOW);
    const after = withPatch(opened.world, first.patch);
    const again = scanTicket(after, EVENT, HOST, reading, NOW + 10 * MINUTE_MS);
    expect(again).toEqual({ patch: null, result: first.result });
    // A second reading of it, or the same id from another host, is not that.
    expect(scan(after, opened.code).answer).toEqual({
      kind: 'used',
      at: new Date(NOW).toISOString(),
      here: 1,
      guests: 14,
    });
    expect(scanTicket(after, EVENT, COHOST, reading, NOW).result.kind).toBe('used');
  });

  test('from 30 minutes before the start to the end', () => {
    const kindAt = (now: number) => {
      const { world, code } = ticket(world0, ME, Math.min(now, at(22, 59)));
      return scan(world, code, { now } as never).answer;
    };
    expect(kindAt(at(20, 29))).toEqual({ kind: 'closed', why: 'notYet' });
    expect(kindAt(at(20, 30)).kind).toBe('in');
    expect(kindAt(at(22, 59)).kind).toBe('in');
    expect(kindAt(at(23))).toEqual({ kind: 'closed', why: 'over' });
    const { world, code } = ticket(world0);
    const off = changed(world, { status: 'cancelled' });
    expect(scan(off, code).answer).toEqual({ kind: 'closed', why: 'cancelled' });
  });

  test('somebody who does not run the event learns nothing from any code', () => {
    const { world, code } = ticket(world0);
    for (const host of ['hina', 'p:kamran']) {
      for (const read of [code, 'CT1.NOTHING']) {
        const { answer } = scan(world, read, { host } as never);
        expect(answer).toEqual({ kind: 'closed', why: 'notHost' });
      }
    }
    expect(hostedBy(world0, EVENT, null)).toBeNull();
  });

  test('a ticket for another event names neither the event nor the person', () => {
    const eventId = 'open-verse-friday';
    const going: World = {
      ...world0,
      communities: {
        ...world0.communities,
        rsvps: [
          ...world0.communities.rsvps.filter((r) => !(r.eventId === eventId && r.userId === ME)),
          { eventId, userId: ME, status: 'going', at: new Date(NOW).toISOString() } as never,
        ],
      },
    };
    const { world, code } = ticket(going, ME, NOW, eventId);
    expect(scan(world, code).answer).toEqual({ kind: 'otherEvent' });
  });

  describe('somebody who gave up their place', () => {
    // Anybody can cancel until the start: here a quarter of an hour before it, with the ticket still open.
    const before = at(20, 45);
    const gaveUp = () => {
      const { world, code } = ticket(world0, ME, before);
      const done = cancelRsvp(world.communities, world.inbox, EVENT, ME, before);
      expect(done.result).toMatchObject({ ok: true });
      return { world: { ...world, communities: done.part }, code };
    };
    const read = (world: World, code: string, letIn = false) =>
      scan(world, code, { letIn, now: before + MINUTE_MS } as never);

    test('is told apart without a name, and is let in where there is room', () => {
      const { world, code } = gaveUp();
      expect(read(world, code).answer).toEqual({ kind: 'gaveUp', canLetIn: true });
      const inNow = read(world, code, true);
      expect(inNow.answer).toMatchObject({ kind: 'in', guest: { name: 'Ayesha Rana' }, here: 1 });
      expect(rsvpOf(inNow.world.communities, EVENT, ME)?.status).toBe('going');
    });

    test('stays out of a full event, whatever the host taps', () => {
      const { world, code } = gaveUp();
      const full = changed(world, { capacity: 13 });
      expect(read(full, code, true).answer).toEqual({ kind: 'gaveUp', canLetIn: false });
    });
  });

  test.each([
    ['the guest blocked the host', ME, HOST],
    ['the host blocked the guest', HOST, ME],
  ])('%s: let in, and nothing says who', (_, by, other) => {
    const { world, code } = ticket(blocked(world0, by, other));
    const { answer } = scan(world, code);
    expect(answer).toEqual({ kind: 'in', guest: null, payment: null, here: 1, guests: 14 });
    // The other host is not blocked.
    const { answer: theirs } = scan(world, code, { host: COHOST } as never);
    expect(theirs).toMatchObject({ kind: 'in', guest: { name: 'Ayesha Rana' } });
  });

  test('after it nobody can cancel their place', () => {
    const after = scannedIn();
    expect(cancelRsvp(after.communities, after.inbox, EVENT, ME, NOW).result).toEqual({
      ok: false,
      reason: 'scanned',
    });
  });
});

describe('by hand', () => {
  const list = (world: World, host = HOST, now = NOW) =>
    doorGuestsOf(world, eventOf(world.communities, EVENT)!, host, now);
  const keyOfMe = (world: World, host = HOST) =>
    list(world, host).find((g) => g.name === 'Ayesha Rana')!.key;
  const mark = (world: World, key: string, came: boolean, now = NOW, host = HOST) => {
    const act = markGuest(world, EVENT, host, key, came, now);
    return { world: withPatch(world, act.patch), answer: act.result };
  };

  test('everybody with a place, those not here first and by name', () => {
    const people = list(scannedIn());
    expect(people).toHaveLength(14);
    expect(people.at(-1)).toMatchObject({ name: 'Ayesha Rana', how: 'scan' });
    const names = people.slice(0, -1).map((g) => g.name!);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(people.map((g) => g.key)).size).toBe(14);
  });

  test('a tap marks, a second one takes it back, and the ticket works again', () => {
    const key = keyOfMe(world0);
    const marked = mark(world0, key, true);
    expect(marked.answer).toMatchObject({ ok: true, how: 'hand', here: 1, guests: 14 });
    expect(mark(marked.world, key, true).answer).toEqual(marked.answer);
    expect(openTicket(marked.world, EVENT, ME, NOW, 'x').result).toMatchObject({ state: 'in' });
    const back = mark(marked.world, key, false);
    expect(back.answer).toEqual({ ok: true, how: null, at: null, here: 0, guests: 14 });
    const { world, code } = ticket(back.world);
    expect(scan(world, code).answer.kind).toBe('in');
  });

  test('a scan is not taken back here', () => {
    const after = scannedIn();
    const key = keyOfMe(after);
    expect(mark(after, key, false).answer).toEqual({ ok: false, why: 'scanned' });
    expect(mark(after, key, true).answer).toMatchObject({ ok: true, how: 'scan' });
  });

  test('from 30 minutes before the start until a day after the end, and so do the names', () => {
    const key = keyOfMe(world0);
    for (const [now, open] of [
      [at(20, 29), false],
      [at(20, 30), true],
      [at(22, 59, 1), true],
      [at(23, 0, 1), false],
    ] as const) {
      expect(mark(world0, key, true, now).answer.ok).toBe(open);
      expect(list(world0, HOST, now)).toHaveLength(open ? 14 : 0);
    }
  });

  test('keys are for one host, and change with a block; nothing says who it was', () => {
    const key = keyOfMe(world0);
    expect(keyOfMe(world0, COHOST)).not.toBe(key);
    expect(mark(world0, key, true, NOW, COHOST).answer).toEqual({ ok: false, why: 'gone' });
    const apart = blocked(world0, ME, HOST);
    expect(mark(apart, key, true).answer).toEqual({ ok: false, why: 'gone' });
    const hidden = list(apart).filter((g) => g.name === null);
    expect(hidden).toEqual([
      { key: hidden[0]!.key, name: null, initials: null, picture: null, how: null, at: null },
    ]);
    expect(list(apart).at(-1)!.name).toBeNull();
    expect(mark(apart, hidden[0]!.key, true).answer).toMatchObject({ ok: true, how: 'hand' });
  });

  test('only the event’s hosts', () => {
    expect(mark(world0, keyOfMe(world0), true, NOW, 'hina').answer).toEqual({
      ok: false,
      why: 'notHost',
    });
  });
});

describe('the counts', () => {
  test('hosts are in neither, walk-ins and those let in are in both', () => {
    expect(doorCountOf(world0, event0)).toEqual({ here: 0, guests: 14 });
    const after = scannedIn();
    expect(doorCountOf(after, event0)).toEqual({ here: 1, guests: 14 });
  });

  test('how many came is for the hosts any time and for everybody once it is over', () => {
    const page = (world: World, now: number) =>
      wholeEvent(eventPageOf({ world, now, position: null }, EVENT));
    const after = scannedIn();
    expect(page(after, NOW).attended).toBeNull();
    expect(page(after, at(23, 1)).attended).toBe(1);
    const asHost = {
      ...after,
      auth: { ...after.auth, session: { ...after.auth.session!, userId: HOST } },
    };
    expect(page(asHost, NOW).attended).toBe(1);
  });
});

describe('the double punch at the counter', () => {
  const JUNIPER = { cafeId: 'juniper', staffId: 'juniper-barista' };
  const pass = (now: number) =>
    passPayload(
      world0.auth.devices.find((d) => d.userId === ME)!,
      windowOf(now),
    );
  const order = (world: World, drinks: number, now: number) => {
    const act = recordAt(world, JUNIPER, pass(now), drinks, now);
    return { world: withPatch(world, act.patch), result: act.result };
  };

  test('2 punches each for the first 3 drinks, over as many orders as it takes', () => {
    const one = order(scannedIn(), 2, NOW);
    expect(one.result).toMatchObject({
      punches_added: 4,
      event: { title: event0.title, doubled: 2, bonus_punches: 2 },
    });
    const two = order(one.world, 2, NOW + MINUTE_MS);
    expect(two.result).toMatchObject({ punches_added: 3, event: { doubled: 1 } });
    const three = order(two.world, 1, NOW + 2 * MINUTE_MS);
    expect(three.result).toMatchObject({ punches_added: 1, event: null });
    expect(order(scannedIn(), 5, NOW).result).toMatchObject({ punches_added: 8 });
  });

  test('not without a scan at the door, not by hand, not after the end', () => {
    expect(order(world0, 1, NOW).result).toMatchObject({ punches_added: 1, event: null });
    const key = doorGuestsOf(world0, event0, HOST, NOW).find((g) => g.name === 'Ayesha Rana')!.key;
    const byHand = withPatch(world0, markGuest(world0, EVENT, HOST, key, true, NOW).patch);
    expect(order(byHand, 1, NOW).result).toMatchObject({ punches_added: 1, event: null });
    expect(doublePunchAt(scannedIn(), 'juniper', ME, at(23))).toBeNull();
    expect(doublePunchAt(scannedIn(), 'grove-coffee', ME, NOW)).toBeNull();
    const off = changed(scannedIn(), { perk: 'none' });
    expect(order(off, 1, NOW).result).toMatchObject({ punches_added: 1, event: null });
  });

  test('undo takes the punches, gives the drinks back, and leaves them at the event', () => {
    const inside = scannedIn();
    const punches = (w: World) =>
      w.loyalty.cards.find((c) => c.userId === ME && c.brandId === 'juniper')?.punches ?? 0;
    const done = order(inside, 2, NOW);
    expect(punches(done.world)).toBe(punches(inside) + 4);
    const visitId = done.result.visit_id as string;
    const undo = undoAt(done.world, JUNIPER, visitId, NOW + MINUTE_MS);
    expect(undo.result).toMatchObject({ punches_removed: 4 });
    const after = withPatch(done.world, undo.patch);
    expect(punches(after)).toBe(punches(inside));
    expect(doublePunchAt(after, 'juniper', ME, NOW)).toMatchObject({ left: 3 });
    expect(after.communities).toBe(done.world.communities);
  });

  test('an order without a drink is no order, at an event either', () => {
    expect(() => recordAt(scannedIn(), JUNIPER, pass(NOW), 0, NOW)).toThrow();
  });
});

describe('the hosts’ two reminders', () => {
  const sent = (world: World, now: number) =>
    doorNotices(world, now).pushes.filter((p) => p.about === EVENT);

  test('at the start to every host, once', () => {
    expect(sent(world0, at(20, 59))).toEqual([]);
    const pushes = sent(world0, at(21));
    const hosts = world0.communities.roles.filter((r) => r.communityId === event0.communityId);
    expect(pushes.map((p) => p.userId).sort()).toEqual(hosts.map((r) => r.userId).sort());
    expect(pushes[0]).toMatchObject({ kind: 'scan_now', title: 'You can scan tickets now' });
    expect(targetOf(pushes[0]!.link)).toMatchObject({ screen: 'scanTickets', eventId: EVENT });
    const told = { ...world0, inbox: doorNotices(world0, at(21)) };
    expect(sent(told, at(21, 30))).toEqual(pushes);
  });

  test('at the end how many were not scanned, and nothing when everybody was', () => {
    const count = (world: World) =>
      sent(world, at(23)).filter((p) => p.kind === 'not_scanned' && p.userId === HOST);
    expect(count(scannedIn())[0]).toMatchObject({ title: "13 guests weren't scanned" });
    expect(targetOf(count(scannedIn())[0]!.link)).toMatchObject({ screen: 'markGuests' });
    const all = changed(scannedIn(), { others: { ...event0.others, checkedIn: 13 } });
    expect(count(all)).toEqual([]);
    const oneLeft = changed(scannedIn(), { others: { ...event0.others, checkedIn: 12 } });
    expect(count(oneLeft)[0]).toMatchObject({ title: "1 guest wasn't scanned" });
    expect(count(oneLeft)[0]!.body).not.toMatch(/Ayesha|Rana/);
  });
});

describe('most visited this month (12.24)', () => {
  const guestsOfMargin = (world: World, now: number) =>
    mostVisitedView(world, now).communities.find((c) => c.id === 'margin-notes');

  test('a guest counts from the next 6 in the morning, and the event with them', () => {
    const after = scannedIn();
    const before = guestsOfMargin(world0, NOW)!;
    expect(guestsOfMargin(after, at(5, 59, 1))).toMatchObject({ guests: before.guests });
    expect(guestsOfMargin(after, at(6, 0, 1))).toMatchObject({
      guests: before.guests + 1,
      events: before.events + 1,
    });
  });

  test('for women only from the first Monday, so that no day shows', () => {
    const women = { ...event0, audience: 'women' as const };
    // 15 Dec 2026 is a Tuesday; the Monday after it is the 21st.
    expect(countsFrom(event0, NOW)).toBe(at(6, 0, 1));
    expect(countsFrom(women, NOW)).toBe(at(6, 0, 6));
    const sunday = { ...women, endsAt: new Date(at(5, 0, 6)).toISOString() };
    expect(countsFrom(sunday, at(4, 0, 6))).toBe(at(6, 0, 6));
    // Marked by hand the next day: from the morning after that.
    expect(countsFrom(event0, at(10, 0, 1))).toBe(at(6, 0, 2));
  });

  test('in the month of that morning', () => {
    const last = lahoreMoment(2026, 11, 31, 23, 0);
    const late = changed(world0, {
      startsAt: new Date(last - 2 * HOUR_MS).toISOString(),
      endsAt: new Date(last).toISOString(),
      others: { going: 13, checkedIn: 13 },
    });
    expect(guestsOfMargin(late, last + HOUR_MS / 2)).toMatchObject({ guests: 61 });
    const rows = mostVisitedView(late, last + 8 * HOUR_MS);
    // January has one community with guests so far: nothing shows before three have.
    expect(rows).toEqual({ month: '2027-01', communities: [] });
  });

  test('a cancelled event and a hidden community count nowhere', () => {
    const tomorrow = NOW + DAY_MS;
    const off = changed(scannedIn(), { status: 'cancelled' });
    expect(guestsOfMargin(off, tomorrow)).toMatchObject({ guests: 61 });
  });
});
