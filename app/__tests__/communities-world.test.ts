// The communities and events part of the simulated world (pages 12, 13 and 17, 9.4, 11.2): the
// seed matches the boards, and every rule in CLAUDE.md under Communities and Events holds.
import {
  communitiesTabOf,
  communityBoardOf,
  communityPageOf,
  eventCheckInOf,
  eventPageOf,
  eventRequestsAt,
  exploreOf,
  homeOf,
  joinRequestsOf,
  type View,
} from '../src/data/sim/read';
import { recordAt, undoAt } from '../src/data/sim/counter';
import { planDay, WORLD_EVENTS } from '../src/data/invented';
import { inviteMarkOf } from '../src/data/sim/read';
import {
  announce,
  answerEvent,
  answerNameAsk,
  answerRequest,
  cancelEvent,
  cancelRsvp,
  changeEvent,
  editPage,
  eventOf,
  eventScanOf,
  eventState,
  follow,
  goingCount,
  join,
  joinFromInvite,
  leave,
  needsNameAsk,
  openRequestsAt,
  placesLeft,
  postEvent,
  rsvp,
  setAlerts,
  setShowName,
  showsName,
  waitlistPosition,
  welcomeShown,
  type EventInput,
} from '../src/data/sim/rules/communities';
import { mayAttend } from '../src/data/sim/rules/eventAccess';
import { passPayload } from '../src/data/sim/rules/loyalty';
import { HOUR_MS, MINUTE_MS, windowOf } from '../src/data/sim/time';
import type { CommunitiesPart, World } from '../src/data/sim/types';
import { lahore, lahoreMoment } from '../src/lib/lahore';
import { wholeEvent } from '../testing/wholeEvent';
import { BOARD_START, homeView } from '../testing/world';

const at = (hour: number, minute = 0, days = 0) => lahoreMoment(2026, 11, 15 + days, hour, minute);

const MN = 'margin-notes';
const TONIGHT = 'margin-notes';
const view: View = homeView('ayesha');
const part0 = view.world.communities;

/** A rule's part, or a failure naming its reason. */
function ok<T extends { part: CommunitiesPart; result: { ok: boolean } }>(done: T): T {
  if (!done.result.ok)
    throw new Error(`refused: ${(done.result as unknown as { reason: string }).reason}`);
  return done;
}

const reasonOf = (done: { result: { ok: boolean } }) =>
  done.result.ok ? 'ok' : (done.result as unknown as { reason: string }).reason;

describe('the seed matches the boards', () => {
  test('12.1: Margin Notes tonight on top, three communities, and the rest of the week of everyone', () => {
    const tab = communitiesTabOf(view);
    expect(tab.mine.map((r) => r.community.name)).toEqual([
      'Margin Notes',
      'Night Shift Runners',
      'Open Verse',
    ]);
    expect(tab.top!.id).toBe(TONIGHT);
    expect(tab.week.map((e) => e.id)).toEqual([
      'night-sketch-tonight',
      'tuesday-boards',
      'womens-drawing',
      'garden-writing-1',
    ]);
    const boards = tab.week[1]!;
    expect(boards.mine).toEqual({ status: 'waitlist', position: 2 });
    expect(tab.mine[1]!.next!.going).toBe(31);
    expect(tab.discover.map((r) => r.community.name)).toContain('Second Draft');
  });

  test('12.3: Margin Notes, 86 members, its organisers, past events with counts only', () => {
    const page = communityPageOf(view, MN)!;
    expect(page.members).toBe(86);
    expect(page.organisers.map((o) => o.name)).toEqual(['Zara Iqbal', 'Omar Siddiqui']);
    expect(page.me.kind).toBe('member');
    expect(page.nextEvent!.going).toBe(14);
    expect(page.nextEvent!.capacity).toBe(20);
    expect(page.past.map((p) => p.attended)).toEqual([22, 18, 19]);
    expect(page.past[0]).not.toHaveProperty('people');
    expect(page.meetsAt.map((m) => m.cafe.name)).toEqual(['Juniper', 'Grove Coffee']);
    expect(page.announcements[0]!.author).toBe('Zara Iqbal');
  });

  test('12.6: who is going shows only names chosen, the double punch, and Ayesha going', () => {
    const page = wholeEvent(eventPageOf(view, TONIGHT));
    // Zara and Omar run it: hosts take no place.
    expect(page.shown.map((p) => p.name)).toEqual([
      'Fatima Malik',
      'Saad Chaudhry',
      'Haris Javed',
      'Mahnoor Khan',
    ]);
    expect(page.hiddenGoing).toBe(10);
    expect(page.perk).toBe('double_punch');
    expect(page.button).toEqual({ kind: 'youAreGoing' });
    expect(page.askName).toBe(false);
  });

  test('a place can be given back until the start, also in the half hour before it', () => {
    const buttonAt = (now: number) => wholeEvent(eventPageOf({ ...view, now }, TONIGHT)).button;
    expect(buttonAt(at(20, 45))).toEqual({ kind: 'youAreGoing' });
    expect(buttonAt(at(21))).toBeNull();
  });

  test('Home and the map read the same events', () => {
    expect(homeOf(view)!.event).toMatchObject({
      id: TONIGHT,
      community: { id: 'margin-notes' },
      cafe: { id: 'juniper' },
      hosting: false,
    });
    const map = exploreOf(view).events;
    expect(map.find((e) => e.id === TONIGHT)).toMatchObject({ day: 0, going: 14, capacity: 20 });
    expect(map.find((e) => e.id === 'tuesday-boards')).toMatchObject({ going: 16, capacity: 16 });
    // Past, requested and declined events are not on the map.
    expect(
      map.some((e) => ['book-swap', 'late-reading', 'margin-notes-past-1'].includes(e.id)),
    ).toBe(false);
  });

  test('11.2: ranked by attendances this season, Night Shift Runners first', () => {
    const board = communityBoardOf(view);
    expect(board.rows.map((r) => [r.community.name, r.attended, r.events])).toEqual([
      ['Night Shift Runners', 212, 9],
      ['Tuesday Boards', 168, 8],
      ['Open Verse', 94, 5],
      ['Margin Notes', 61, 4],
      ['Second Draft', 38, 3],
    ]);
    expect(board.rows.filter((r) => r.yours).length).toBe(3);
  });

  test('13.10 and 17.1: three people waiting, one request for Juniper', () => {
    expect(
      joinRequestsOf(view.world, 'womens-reading', BOARD_START).map((r) => [r.name, r.cameTo]),
    ).toEqual([
      ['Fatima Malik', 3],
      ['Hira Javed', 0],
      ['Zainab Qureshi', 1],
    ]);
    const requests = eventRequestsAt(view.world, 'juniper', BOARD_START);
    expect(requests.map((r) => r.title)).toEqual(['Book swap evening']);
    expect(requests[0]!.community.pastEvents).toBe(11);
  });
});

describe('following, joining and names', () => {
  test('follow then join keeps the alert settings; organisers cannot leave', () => {
    let part = ok(follow(part0, 'tuesday-boards', 'ayesha', BOARD_START)).part;
    part = ok(setAlerts(part, 'tuesday-boards', 'ayesha', { announcements: false })).part;
    part = ok(join(part, 'tuesday-boards', 'ayesha', BOARD_START)).part;
    const m = part.memberships.find((x) => x.communityId === 'tuesday-boards')!;
    expect(m.kind).toBe('member');
    expect(m.alerts).toEqual({ events: true, announcements: false });
    expect(
      ok(leave(part, 'tuesday-boards', 'ayesha')).part.memberships.some(
        (x) => x.communityId === 'tuesday-boards',
      ),
    ).toBe(false);
    expect(reasonOf(leave(part0, MN, 'p:zara'))).toBe('organiser');
  });

  test('leaving keeps places at events', () => {
    const part = ok(leave(part0, MN, 'ayesha')).part;
    expect(part.rsvps.find((r) => r.eventId === TONIGHT && r.userId === 'ayesha')!.status).toBe(
      'going',
    );
  });

  test('hidden until asked; asked once; one answer for every community', () => {
    expect(needsNameAsk(part0, 'hira')).toBe(true);
    expect(showsName(part0, 'hira')).toBe(false);
    let part = answerNameAsk(part0, 'hira', true);
    expect(needsNameAsk(part, 'hira')).toBe(false);
    expect(showsName(part, 'hira')).toBe(true);
    // A second answer changes nothing: it never asks again.
    expect(answerNameAsk(part, 'hira', false)).toBe(part);
    // The settings change it at any time.
    part = setShowName(part, 'hira', false);
    expect(showsName(part, 'hira')).toBe(false);
  });

  test('an invite link joins, and the welcome line shows once', () => {
    let part = ok(joinFromInvite(part0, MN, 'hira', BOARD_START)).part;
    expect(part.memberships.some((m) => m.userId === 'hira' && m.kind === 'member')).toBe(true);
    expect(part.welcome.hira).toEqual([MN]);
    part = welcomeShown(part, MN, 'hira');
    expect(part.welcome.hira).toEqual([]);
    expect(reasonOf(joinFromInvite(part0, 'nope', 'hira', BOARD_START))).toBe('not_found');
  });
});

describe('RSVP and the waitlist', () => {
  /** An open event with four places, accepted, at Lantern in five days. */
  function smallEvent(part = part0) {
    const input: EventInput = {
      communityId: MN,
      cafeId: 'lantern',
      title: 'Small read',
      description: '',
      startsAt: at(18, 0, 5),
      endsAt: at(20, 0, 5),
      capacity: 4,
      audience: 'open',
      repeat: 'none',
      note: '',
    };
    const proposed = ok(postEvent(part, input, 'p:zara', BOARD_START));
    const id = proposed.result.ok ? proposed.result.eventIds[0]! : '';
    const accepted = ok(
      answerEvent(
        proposed.part,
        view.world.inbox,
        id,
        { accept: true, perk: 'none' },
        'tariq',
        BOARD_START,
      ),
    );
    return { part: accepted.part, id };
  }

  test('going until full, then the waitlist in order of joining', () => {
    let { part, id } = smallEvent();
    for (const u of ['a', 'b', 'c', 'd']) part = ok(rsvp(part, id, u, BOARD_START)).part;
    const fifth = ok(rsvp(part, id, 'e', BOARD_START + 1));
    expect(fifth.result).toMatchObject({ status: 'waitlist', position: 1 });
    part = ok(rsvp(fifth.part, id, 'f', BOARD_START + 2)).part;
    expect(waitlistPosition(part, id, 'f')).toBe(2);
    expect(goingCount(part, eventOf(part, id)!)).toBe(4);
  });

  test('a cancelled place goes to the first on the waitlist, with a push; until the start', () => {
    let { part, id } = smallEvent();
    for (const u of ['a', 'b', 'c', 'd', 'e', 'f']) part = ok(rsvp(part, id, u, BOARD_START)).part;
    const done = ok(cancelRsvp(part, view.world.inbox, id, 'b', BOARD_START + HOUR_MS));
    expect(done.part.rsvps.find((r) => r.userId === 'e')!.status).toBe('going');
    expect(waitlistPosition(done.part, id, 'f')).toBe(1);
    expect(done.inbox!.pushes.at(-1)).toMatchObject({ userId: 'e', title: 'You have a place' });
    expect(reasonOf(cancelRsvp(part, view.world.inbox, id, 'a', at(18, 0, 5)))).toBe('started');
  });

  test('approval events: requests, approve while there is room, then waitlist or decline', () => {
    let part = part0;
    expect(ok(rsvp(part, 'womens-reading', 'ayesha', BOARD_START)).result).toMatchObject({
      status: 'pending',
    });
    const inbox = view.world.inbox;
    const approved = ok(
      answerRequest(part, inbox, 'womens-reading', 'p:fatima', 'approve', 'p:zara', BOARD_START),
    );
    part = approved.part;
    expect(
      part.rsvps.find((r) => r.userId === 'p:fatima' && r.eventId === 'womens-reading')!.status,
    ).toBe('going');
    expect(approved.inbox!.pushes.at(-1)!.userId).toBe('p:fatima');
    // Only organisers answer.
    expect(
      reasonOf(
        answerRequest(part, inbox, 'womens-reading', 'hira', 'approve', 'ayesha', BOARD_START),
      ),
    ).toBe('not_organiser');
    const declined = ok(
      answerRequest(part, inbox, 'womens-reading', 'hira', 'decline', 'p:zara', BOARD_START),
    );
    expect(
      declined.part.rsvps.find((r) => r.userId === 'hira' && r.eventId === 'womens-reading')!
        .status,
    ).toBe('declined');
  });

  test('a full approval event: Approve is refused, Waitlist goes in the order approved', () => {
    const full = {
      ...part0,
      events: part0.events.map((e) =>
        e.id === 'womens-reading' ? { ...e, others: { ...e.others, going: 20 } } : e,
      ),
    };
    const inbox = view.world.inbox;
    expect(
      reasonOf(
        answerRequest(full, inbox, 'womens-reading', 'p:zainab', 'approve', 'p:zara', BOARD_START),
      ),
    ).toBe('full');
    let part = ok(
      answerRequest(full, inbox, 'womens-reading', 'p:zainab', 'waitlist', 'p:zara', BOARD_START),
    ).part;
    part = ok(
      answerRequest(
        part,
        inbox,
        'womens-reading',
        'p:fatima',
        'waitlist',
        'p:zara',
        BOARD_START + 1,
      ),
    ).part;
    expect(waitlistPosition(part, 'womens-reading', 'p:zainab')).toBe(1);
    expect(waitlistPosition(part, 'womens-reading', 'p:fatima')).toBe(2);
  });
});

describe('proposing, answering, changing and cancelling', () => {
  const base: EventInput = {
    communityId: MN,
    cafeId: 'juniper',
    title: 'Poetry and tea',
    description: 'A short read.',
    startsAt: at(18, 0, 3),
    endsAt: at(20, 0, 3),
    capacity: 12,
    audience: 'open',
    repeat: 'none',
    note: '',
  };

  test('4 to 60 places, partner cafés only, inside their hours, organisers only', () => {
    expect(reasonOf(postEvent(part0, { ...base, capacity: 3 }, 'p:zara', BOARD_START))).toBe(
      'capacity',
    );
    expect(reasonOf(postEvent(part0, { ...base, capacity: 61 }, 'p:zara', BOARD_START))).toBe(
      'capacity',
    );
    expect(
      reasonOf(postEvent(part0, { ...base, cafeId: 'not-a-partner' }, 'p:zara', BOARD_START)),
    ).toBe('not_partner');
    // Juniper opens at 9 am.
    expect(
      reasonOf(postEvent(part0, { ...base, startsAt: at(7, 0, 3) }, 'p:zara', BOARD_START)),
    ).toBe('cafe_closed');
    expect(reasonOf(postEvent(part0, base, 'ayesha', BOARD_START))).toBe('not_organiser');
    expect(ok(postEvent(part0, { ...base, capacity: 60 }, 'p:zara', BOARD_START)).result.ok).toBe(
      true,
    );
  });

  test('no answer in 48 hours lapses; the first answer counts', () => {
    const proposed = ok(postEvent(part0, base, 'p:zara', BOARD_START));
    const id = (proposed.result as { eventIds: string[] }).eventIds[0]!;
    const event = eventOf(proposed.part, id)!;
    expect(eventState(event, BOARD_START + 47 * HOUR_MS)).toBe('requested');
    expect(eventState(event, BOARD_START + 48 * HOUR_MS)).toBe('lapsed');
    const inbox = view.world.inbox;
    expect(
      reasonOf(
        answerEvent(
          proposed.part,
          inbox,
          id,
          { accept: true, perk: 'none' },
          'nadia',
          BOARD_START + 49 * HOUR_MS,
        ),
      ),
    ).toBe('lapsed');
    const first = ok(
      answerEvent(
        proposed.part,
        inbox,
        id,
        { accept: true, perk: 'double_punch' },
        'nadia',
        BOARD_START + HOUR_MS,
      ),
    );
    expect(eventOf(first.part, id)).toMatchObject({ status: 'confirmed', perk: 'double_punch' });
    expect(first.inbox!.pushes.slice(-2).map((p) => p.userId)).toEqual(['p:zara', 'p:omar']);
    const second = answerEvent(
      first.part,
      inbox,
      id,
      { accept: false, reason: '' },
      'nadia',
      BOARD_START + 2 * HOUR_MS,
    );
    expect(second.result).toMatchObject({ ok: true, already: { by: 'nadia' } });
    expect(eventOf(second.part, id)!.status).toBe('confirmed');
  });

  test('a repeating event is one request for the run', () => {
    const proposed = ok(postEvent(part0, { ...base, repeat: 'weekly' }, 'p:zara', BOARD_START));
    const ids = (proposed.result as { eventIds: string[] }).eventIds;
    expect(ids).toHaveLength(4);
    expect(
      eventRequestsAt({ ...view.world, communities: proposed.part }, 'juniper', BOARD_START).filter(
        (r) => r.title === base.title,
      ),
    ).toHaveLength(1);
    const accepted = ok(
      answerEvent(
        proposed.part,
        view.world.inbox,
        ids[0]!,
        { accept: true, perk: 'none' },
        'nadia',
        BOARD_START,
      ),
    );
    expect(ids.every((id) => eventOf(accepted.part, id)!.status === 'confirmed')).toBe(true);
    // Cancelling the rest of the run.
    const cancelled = ok(
      cancelEvent(accepted.part, view.world.inbox, ids[1]!, 'p:zara', '', 'rest', BOARD_START),
    );
    expect(ids.map((id) => eventOf(cancelled.part, id)!.status)).toEqual([
      'confirmed',
      'cancelled',
      'cancelled',
      'cancelled',
    ]);
  });

  test('places change at once, never below those going; more places move the waitlist up', () => {
    const inbox = view.world.inbox;
    expect(
      reasonOf(
        changeEvent(part0, inbox, 'tuesday-boards', { capacity: 15 }, 'p:kamran', BOARD_START),
      ),
    ).toBe('below_going');
    const more = ok(
      changeEvent(part0, inbox, 'tuesday-boards', { capacity: 17 }, 'p:kamran', BOARD_START),
    );
    expect(more.part.rsvps.find((r) => r.userId === 'p:ali')!.status).toBe('going');
    expect(waitlistPosition(more.part, 'tuesday-boards', 'ayesha')).toBe(1);
  });

  test('a new time is a new request: the old stands until the café says yes; locked in the last 3 hours', () => {
    const inbox = view.world.inbox;
    const changed = ok(
      changeEvent(
        part0,
        inbox,
        'runners-saturday',
        { startsAt: at(8, 0, 11), endsAt: at(9, 0, 11) },
        'p:danish',
        BOARD_START,
      ),
    );
    const event = eventOf(changed.part, 'runners-saturday')!;
    expect(event.startsAt).toBe(new Date(at(6, 0, 11)).toISOString());
    expect(event.change!.startsAt).toBe(new Date(at(8, 0, 11)).toISOString());
    const yes = ok(
      answerEvent(
        changed.part,
        inbox,
        'runners-saturday',
        { accept: true, perk: 'none' },
        'rehan',
        BOARD_START,
      ),
    );
    expect(eventOf(yes.part, 'runners-saturday')!.startsAt).toBe(
      new Date(at(8, 0, 11)).toISOString(),
    );
    // Margin Notes starts at 9 pm: from 6 pm time and café are locked, but cancelling works.
    expect(
      reasonOf(
        changeEvent(part0, inbox, TONIGHT, { cafeId: 'grove-coffee' }, 'p:zara', at(18, 30)),
      ),
    ).toBe('locked');
    expect(
      ok(changeEvent(part0, inbox, TONIGHT, { capacity: 22 }, 'p:zara', at(18, 30))).result.ok,
    ).toBe(true);
    const cancelled = ok(
      cancelEvent(part0, inbox, TONIGHT, 'p:zara', 'Juniper lost power', 'one', at(18, 30)),
    );
    expect(eventOf(cancelled.part, TONIGHT)!.status).toBe('cancelled');
    expect(
      cancelled.inbox!.pushes.filter((p) => p.about === TONIGHT).map((p) => p.userId),
    ).toContain('ayesha');
  });

  test('only an owner of the café asked may answer, for a request and for a new time', () => {
    const inbox = view.world.inbox;
    const proposed = ok(postEvent(part0, base, 'p:zara', BOARD_START));
    const id = (proposed.result as { eventIds: string[] }).eventIds[0]!;
    const yes = { accept: true, perk: 'none' } as const;
    for (const staff of ['juniper-barista', 'hina', 'tariq', 'p:zara', 'nobody']) {
      expect(reasonOf(answerEvent(proposed.part, inbox, id, yes, staff, BOARD_START))).toBe(
        'not_owner',
      );
    }
    expect(ok(answerEvent(proposed.part, inbox, id, yes, 'nadia', BOARD_START)).result.ok).toBe(
      true,
    );
    // Tonight's event at Juniper moves to Lantern: Lantern's owner answers, not Juniper's.
    const moved = ok(
      changeEvent(
        part0,
        inbox,
        TONIGHT,
        { cafeId: 'lantern', startsAt: at(21, 0, 2), endsAt: at(23, 0, 2) },
        'p:zara',
        BOARD_START,
      ),
    );
    expect(reasonOf(answerEvent(moved.part, inbox, TONIGHT, yes, 'nadia', BOARD_START))).toBe(
      'not_owner',
    );
    expect(ok(answerEvent(moved.part, inbox, TONIGHT, yes, 'tariq', BOARD_START)).result.ok).toBe(
      true,
    );
  });

  test('a request lapses at its start when that comes before its 48 hours', () => {
    const inbox = view.world.inbox;
    // Proposed at 5 pm for 6 pm tomorrow: 25 hours, under 48.
    const soon = { ...base, startsAt: at(18, 0, 1), endsAt: at(20, 0, 1) };
    const proposed = ok(postEvent(part0, soon, 'p:zara', BOARD_START));
    const id = (proposed.result as { eventIds: string[] }).eventIds[0]!;
    const event = eventOf(proposed.part, id)!;
    const start = at(18, 0, 1);
    expect(eventState(event, start - 1)).toBe('requested');
    expect(eventState(event, start)).toBe('lapsed');
    expect(
      reasonOf(
        answerEvent(proposed.part, inbox, id, { accept: true, perk: 'none' }, 'nadia', start + 1),
      ),
    ).toBe('lapsed');
    const open = (now: number) => openRequestsAt(proposed.part, 'juniper', now).map((e) => e.id);
    expect(open(start - 1)).toContain(id);
    expect(open(start)).not.toContain(id);
    // Even with an old answer-by stored past the start, the start still ends it.
    const stored = { ...event, answerBy: new Date(start + 40 * HOUR_MS).toISOString() };
    expect(eventState(stored, start)).toBe('lapsed');
  });

  test('a new time lapses at the earliest of its 48 hours, the old start and the new start', () => {
    const inbox = view.world.inbox;
    // At 3 pm tonight's 9 pm event moves to 6 pm tomorrow: the old start, 6 hours away, comes first.
    const later = ok(
      changeEvent(
        part0,
        inbox,
        TONIGHT,
        { cafeId: 'lantern', startsAt: at(18, 0, 1), endsAt: at(20, 0, 1) },
        'p:zara',
        BOARD_START - 2 * HOUR_MS,
      ),
    );
    const oldStart = at(21, 0);
    const open = (part: CommunitiesPart, cafe: string, now: number) =>
      openRequestsAt(part, cafe, now).map((e) => e.id);
    expect(open(later.part, 'lantern', oldStart - 1)).toContain(TONIGHT);
    expect(open(later.part, 'lantern', oldStart)).not.toContain(TONIGHT);
    expect(
      reasonOf(
        answerEvent(later.part, inbox, TONIGHT, { accept: true, perk: 'none' }, 'tariq', oldStart),
      ),
    ).toBe('lapsed');
    // Saturday's run moves earlier, to Thursday 9 am: the new start comes first.
    const earlier = ok(
      changeEvent(
        part0,
        inbox,
        'runners-saturday',
        { startsAt: at(9, 0, 2), endsAt: at(10, 0, 2) },
        'p:danish',
        BOARD_START,
      ),
    );
    const newStart = at(9, 0, 2);
    expect(open(earlier.part, 'oakline', newStart - 1)).toContain('runners-saturday');
    expect(open(earlier.part, 'oakline', newStart)).not.toContain('runners-saturday');
  });
});

describe('announcements and the page', () => {
  test('one a day from organisers; it reaches members and followers with alerts on', () => {
    const inbox = view.world.inbox;
    expect(reasonOf(announce(part0, inbox, MN, 'Hello', null, 'ayesha', BOARD_START))).toBe(
      'not_organiser',
    );
    expect(reasonOf(announce(part0, inbox, MN, 'x'.repeat(301), null, 'p:zara', BOARD_START))).toBe(
      'length',
    );
    const posted = ok(
      announce(part0, inbox, MN, 'We start at 9 sharp tonight.', TONIGHT, 'p:zara', BOARD_START),
    );
    expect(posted.result).toMatchObject({ members: 86, followers: 41 });
    expect(posted.inbox!.pushes.at(-1)).toMatchObject({ userId: 'ayesha', kind: 'community' });
    expect(
      reasonOf(announce(posted.part, inbox, MN, 'Again', null, 'p:zara', BOARD_START + HOUR_MS)),
    ).toBe('one_a_day');
    // The next day it may post again.
    expect(
      ok(announce(posted.part, inbox, MN, 'Next day', null, 'p:zara', at(9, 0, 1))).result.ok,
    ).toBe(true);
    // A message about a changed or cancelled event does not count.
    const changeNote = {
      ...part0,
      announcements: [
        {
          ...part0.announcements[0]!,
          id: 'c',
          kind: 'event_change' as const,
          at: new Date(BOARD_START).toISOString(),
        },
      ],
    };
    expect(ok(announce(changeNote, inbox, MN, 'Fine', null, 'p:zara', BOARD_START)).result.ok).toBe(
      true,
    );
  });

  test('About 400 characters, 6 photos, a real WhatsApp group link', () => {
    expect(reasonOf(editPage(part0, MN, { about: 'x'.repeat(401) }, 'p:zara'))).toBe('about');
    const seven = Array.from({ length: 7 }, () => ({ path: null, uri: null }));
    expect(reasonOf(editPage(part0, MN, { photos: seven }, 'p:zara'))).toBe('photos');
    expect(reasonOf(editPage(part0, MN, { whatsapp: 'https://example.com/x' }, 'p:zara'))).toBe(
      'whatsapp',
    );
    expect(
      ok(
        editPage(part0, MN, { about: 'New about.', whatsapp: null }, 'p:zara'),
      ).part.communities.find((c) => c.id === MN)!.about,
    ).toBe('New about.');
  });

  test('photos keep their order, and nobody undoes what another organiser saved', () => {
    const photosOf = (part: typeof part0) => part.communities.find((c) => c.id === MN)!.photos;
    const had = photosOf(part0).map((p) => p.path);
    const photos = [{ path: null, uri: 'new.jpg' }, ...photosOf(part0).slice(1)];
    const { part } = ok(editPage(part0, MN, { photos, had }, 'p:zara'));
    expect(photosOf(part)[0]).toMatchObject({ uri: 'new.jpg' });
    expect(photosOf(part)[0]!.path).toBeTruthy();
    expect(photosOf(part).slice(1)).toEqual(photosOf(part0).slice(1));
    expect(reasonOf(editPage(part, MN, { photos: [], had }, 'p:omar'))).toBe('changed');
  });
});

describe('being there: the scan at the host café', () => {
  /** Ayesha's world at a moment, with her pass for that moment. */
  function at9(now: number, change?: (w: World) => World) {
    const v = homeView('ayesha', BOARD_START);
    const world = change ? change(v.world) : v.world;
    const device = world.auth.devices.find((d) => d.userId === 'ayesha')!;
    return { world, pass: (t: number) => passPayload(device, windowOf(t)), now };
  }
  const JUNIPER = { cafeId: 'juniper', staffId: 'juniper-barista' };
  const apply = (world: World, patch: Partial<World>): World => ({ ...world, ...patch });
  /** What a scan made for the event on now means for this person. */
  const scanFor = (world: World, cafeId: string, userId: string, now: number) =>
    eventScanOf(world.communities, cafeId, userId, now, (e) => mayAttend(world, e, userId));

  test('only a scan made for the event counts: any other is an ordinary visit', () => {
    const { world, pass } = at9(0);
    const now = at(21, 12);
    const act = recordAt(world, JUNIPER, pass(now), 1, now);
    expect(act.result).toMatchObject({ status: 'recorded', punches_added: 1 });
    expect(act.result).not.toHaveProperty('event');
    expect(apply(world, act.patch).communities.attendance).toEqual(world.communities.attendance);
    expect(() => recordAt(world, JUNIPER, pass(now), 0, now)).toThrow();
  });

  test('counts from 30 minutes before the start to the end, and only then', () => {
    const { world } = at9(0);
    expect(scanFor(world, 'juniper', 'ayesha', at(20, 29))).toBeNull();
    expect(scanFor(world, 'juniper', 'ayesha', at(20, 30))!.kind).toBe('listed');
    expect(scanFor(world, 'juniper', 'ayesha', at(22, 59))).not.toBeNull();
    expect(scanFor(world, 'juniper', 'ayesha', at(23))).toBeNull();
  });

  test('on the list: checked in with the visit, +30 XP, double punch; undo takes it all back', () => {
    const { world, pass } = at9(0);
    const now = at(21, 12);
    const act = recordAt(world, JUNIPER, pass(now), 1, now, true);
    expect(act.result).toMatchObject({
      status: 'recorded',
      punches_added: 2,
      xp: { drinks: 10, event: 30 },
      event: { walk_in: false, xp: 30, bonus_punches: 1 },
    });
    const after = apply(world, act.patch);
    const visitId = act.result.visit_id as string;
    expect(eventCheckInOf(after, visitId, now)).toMatchObject({
      xp: 30,
      bonusPunches: 1,
      perk: 'double_punch',
    });
    expect(wholeEvent(eventPageOf({ world: after, now, position: null }, TONIGHT)).checkedIn).toBe(
      true,
    );
    // A second scan for more drinks is a normal visit, no second check-in.
    const again = recordAt(after, JUNIPER, pass(now + MINUTE_MS), 1, now + MINUTE_MS, true);
    expect(again.result).not.toHaveProperty('event');
    // Undo: no attendance, no event XP, no extra punch.
    const undone = apply(after, undoAt(after, JUNIPER, visitId, now + 2 * MINUTE_MS).patch);
    expect(undone.communities.attendance).toHaveLength(0);
    const xp = undone.loyalty.xp
      .filter((r) => r.visitId === visitId)
      .reduce((s, r) => s + r.delta, 0);
    expect(xp).toBe(0);
  });

  test('no drinks only at an event; elsewhere refused', () => {
    const { world, pass } = at9(0);
    const now = at(21, 5);
    expect(recordAt(world, JUNIPER, pass(now), 0, now, true).result).toMatchObject({
      status: 'recorded',
      drinks: 0,
      event: { xp: 30 },
    });
    expect(() =>
      recordAt(world, { cafeId: 'grove-coffee', staffId: 'bilal' }, pass(at(16)), 0, at(16), true),
    ).toThrow();
  });

  test('walk-ins count while there is room; full is a normal visit with no perk or event XP', () => {
    const notGoing = (w: World): World => ({
      ...w,
      communities: {
        ...w.communities,
        rsvps: w.communities.rsvps.filter((r) => r.userId !== 'ayesha'),
      },
    });
    const { world, pass } = at9(0, notGoing);
    const now = at(21, 10);
    expect(scanFor(world, 'juniper', 'ayesha', now)).toMatchObject({
      kind: 'walkIn',
    });
    expect(placesLeft(world.communities, eventOf(world.communities, TONIGHT)!)).toBe(7);
    const walked = recordAt(world, JUNIPER, pass(now), 1, now, true);
    expect(walked.result).toMatchObject({ event: { walk_in: true } });
    const full = (w: World): World => {
      const n = notGoing(w);
      return {
        ...n,
        communities: {
          ...n.communities,
          events: n.communities.events.map((e) =>
            e.id === TONIGHT ? { ...e, others: { ...e.others, going: 16 } } : e,
          ),
        },
      };
    };
    const f = at9(0, full);
    expect(scanFor(f.world, 'juniper', 'ayesha', now)).toMatchObject({
      kind: 'notOnList',
      checksIn: false,
      xp: 0,
      perk: 'none',
    });
    const visit = recordAt(f.world, JUNIPER, f.pass(now), 1, now, true);
    expect(visit.result).toMatchObject({ punches_added: 1 });
    expect(visit.result).not.toHaveProperty('event');
  });

  test('+30 XP at most two events a day; organisers get no event XP', () => {
    const { world } = at9(0);
    const now = at(21, 10);
    const twoToday = {
      ...world.communities,
      attendance: ['x1', 'x2'].map((eventId) => ({
        eventId,
        userId: 'ayesha',
        visitId: eventId,
        walkIn: false,
        xp: 30,
        noXp: null,
        at: new Date(at(12)).toISOString(),
      })),
    };
    expect(scanFor({ ...world, communities: twoToday }, 'juniper', 'ayesha', now)).toMatchObject({
      xp: 0,
      noXp: 'daily_limit',
      checksIn: true,
    });
    const organiser = {
      ...world.communities,
      roles: [
        ...world.communities.roles,
        { communityId: MN, userId: 'ayesha', role: 'cohost' as const },
      ],
    };
    expect(scanFor({ ...world, communities: organiser }, 'juniper', 'ayesha', now)).toMatchObject({
      xp: 0,
      noXp: 'organiser',
    });
  });

  test('an approval event: someone not on the list is a normal visit', () => {
    const { world } = at9(0);
    const now = at(18, 30, 11);
    const scan = scanFor(world, 'lantern', 'ayesha', now)!;
    expect(scan).toMatchObject({ kind: 'notOnList', checksIn: false });
  });

  test('the community board counts attendances from scans', () => {
    const { world, pass } = at9(0);
    const now = at(21, 12);
    const after = apply(world, recordAt(world, JUNIPER, pass(now), 1, now, true).patch);
    const row = communityBoardOf({ world: after, now, position: null }).rows.find(
      (r) => r.community.id === MN,
    )!;
    expect(row).toMatchObject({ attended: 62, events: 5 });
  });
});

describe('the event button', () => {
  test('its states follow the RSVP', () => {
    const v = homeView('hira');
    const page = (part: CommunitiesPart, id: string) =>
      wholeEvent(eventPageOf({ ...v, world: { ...v.world, communities: part } }, id));
    expect(page(v.world.communities, 'open-verse-friday').button).toEqual({
      kind: 'going',
      placesLeft: 19,
    });
    expect(page(v.world.communities, 'tuesday-boards').button).toEqual({ kind: 'joinWaitlist' });
    expect(page(v.world.communities, 'womens-reading').button).toEqual({ kind: 'requestSent' });
    const left = ok(
      cancelRsvp(v.world.communities, v.world.inbox, 'womens-reading', 'hira', BOARD_START),
    ).part;
    expect(page(left, 'womens-reading').button).toEqual({ kind: 'request' });
    const waiting = ok(rsvp(v.world.communities, 'tuesday-boards', 'hira', BOARD_START)).part;
    expect(page(waiting, 'tuesday-boards').button).toEqual({ kind: 'onWaitlist', position: 3 });
    const cancelled = ok(
      cancelEvent(
        v.world.communities,
        v.world.inbox,
        'tuesday-boards',
        'p:kamran',
        '',
        'one',
        BOARD_START,
      ),
    ).part;
    expect(page(cancelled, 'tuesday-boards').button).toEqual({ kind: 'cancelled' });
    expect(page(v.world.communities, 'open-verse-friday').askName).toBe(true);
  });

  test('over: how many came, and "We did not see you" for someone going and not scanned', () => {
    const after = wholeEvent(eventPageOf({ ...view, now: at(23, 30) }, TONIGHT));
    expect(after.phase).toBe('over');
    expect(after.button).toBeNull();
    expect(after.missed).toBe(true);
    expect(after.attended).toBe(0);
  });
});

describe('invite links (6.8)', () => {
  test('a code reads its community; an unknown code reads nothing', () => {
    const { world } = homeView();
    expect(inviteMarkOf(world, 'margin-notes')).toMatchObject({
      id: 'margin-notes',
      name: 'Margin Notes',
      initials: 'MN',
    });
    expect(inviteMarkOf(world, 'no-such-code')).toBeNull();
  });
});

describe('events fall on their weekday', () => {
  test('runners on a Saturday, Second Draft on a Sunday, Open Verse on a Friday, whatever the start', () => {
    for (let offset = 0; offset < 7; offset++) {
      const start = new Date(BOARD_START + offset * 24 * HOUR_MS);
      const day = (id: string) => planDay(WORLD_EVENTS.find((e) => e.id === id)!.day, start);
      const weekday = (id: string) => lahore(start.getTime() + day(id) * 24 * HOUR_MS).day;
      expect(weekday('runners-saturday')).toBe(6);
      expect(weekday('second-draft-sunday')).toBe(0);
      expect(weekday('open-verse-friday')).toBe(5);
      expect(
        lahore(start.getTime() + day('open-verse-friday') * 24 * HOUR_MS).date,
      ).toBeLessThanOrEqual(7);
      // After this week, so the map's Events board (5.6) keeps its two cafés.
      expect(day('runners-saturday')).toBeGreaterThanOrEqual(7);
      expect(day('second-draft-sunday')).toBeGreaterThanOrEqual(7);
    }
  });

  test('Tuesday Boards on the next Tuesday, except from a Tuesday start, when it stays this week', () => {
    const tuesdayBoards = WORLD_EVENTS.find((e) => e.id === 'tuesday-boards')!.day;
    // A Tuesday start (the tests' and pictures'): day 3, so 5.6 keeps it later this week.
    expect(lahore(BOARD_START).day).toBe(2);
    expect(planDay(tuesdayBoards, new Date(BOARD_START))).toBe(3);
    // A Thursday start: the Tuesday five days on.
    const thursday = new Date(BOARD_START + 2 * 24 * HOUR_MS);
    const day = planDay(tuesdayBoards, thursday);
    expect(day).toBe(5);
    expect(lahore(thursday.getTime() + day * 24 * HOUR_MS).day).toBe(2);
  });
});
