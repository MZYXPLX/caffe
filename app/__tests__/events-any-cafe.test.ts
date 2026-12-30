// Events at any café in the simulated world, as docs/contracts/posting-events.md and events-access.md have
// them for the server: posting with the price, moving, who runs it, who may not know where it is, and
// the team's cancelling. Fernhouse is the café without a punch card, and it never confirmed its hours.
import type { PostInput } from '../src/data/communityTypes';
import { CITY_CAFES } from '../src/data/invented';
import {
  communitiesTabOf,
  communityPageOf,
  eventPageOf,
  eventRequestsAt,
  nearEventsOf,
  organiserViewOf,
  type View,
} from '../src/data/sim/read';
import {
  answerEvent,
  cancelEvent,
  changeEvent,
  eventOf,
  goingCount,
  hostGivesUp,
  POSTS_A_DAY,
  rsvp,
  TEAM,
  waitlistPosition,
  walkIn,
} from '../src/data/sim/rules/communities';
import { post } from '../src/data/sim/rules/posting';
import { HOUR_MS } from '../src/data/sim/time';
import type { World } from '../src/data/sim/types';
import type { EventPage } from '../src/data/types';
import { hasCard } from '../src/lib/cafe';
import { lahoreMoment } from '../src/lib/lahore';
import { wholeEvent } from '../testing/wholeEvent';
import { BOARD_START, homeView } from '../testing/world';

const NOW = BOARD_START;
const at = (hour: number, minute = 0, days = 0) => lahoreMoment(2026, 11, 15 + days, hour, minute);

const MN = 'margin-notes';
const TONIGHT = 'margin-notes';
const NO_CARD = 'fernhouse';
const ZARA = 'p:zara';
const world0: World = homeView('ayesha').world;
const pushesOf = (world: World, from: World = world0) =>
  world.inbox.pushes.slice(from.inbox.pushes.length);

/** The world as this person has it on their phone. */
const asPerson = (userId: string, world: World = world0, now = NOW): View => ({
  world: { ...world, auth: { ...world.auth, session: { userId } } } as World,
  now,
  position: null,
});
const unverified = (world: World = world0): World => ({
  ...world,
  verification: { ...world.verification, people: {} },
});

const base: PostInput = {
  id: 'form-1',
  communityId: MN,
  cafeId: NO_CARD,
  title: 'Poetry and tea',
  description: 'A short read.',
  startsAt: at(18, 0, 3),
  endsAt: at(20, 0, 3),
  capacity: 12,
  audience: 'open',
  approval: false,
  walkIns: false,
  repeat: 'none',
  note: '',
  price: null,
};
const price: NonNullable<PostInput['price']> = {
  rs: 500,
  refundRule: 'until_24h',
  refundText: '',
  details: { method: 'easypaisa', bank: null, name: 'Zara Example', number: '03000000000' },
};

/** Posted, and the world after it. */
function posted(input: Partial<PostInput> = {}, world: World = world0, now = NOW) {
  const { patch, result } = post(world, { ...base, ...input }, ZARA, now);
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return { world: { ...world, ...patch } as World, result };
}
const refusal = (input: Partial<PostInput>, world: World = world0, userId = ZARA) => {
  const { patch, result } = post(world, { ...base, ...input }, userId, NOW);
  // Nothing half done.
  expect(patch).toBeNull();
  return result.ok ? 'ok' : result.reason;
};

describe('posting', () => {
  test('at a café without a card it is live at once: nobody is asked, and its people hear of it', () => {
    const { world, result } = posted();
    expect(result).toEqual({ ok: true, eventIds: ['form-1'], live: true, answerBy: null });
    const event = eventOf(world.communities, 'form-1')!;
    expect(event).toMatchObject({ status: 'confirmed', asked: false, answeredBy: null });
    expect(eventRequestsAt(world, NO_CARD, NOW)).toEqual([]);
    const told = pushesOf(world);
    expect(told.map((p) => p.userId)).toContain('ayesha');
    // Not the hosts, who posted it.
    expect(told.map((p) => p.userId)).not.toContain(ZARA);
    expect(told.map((p) => p.userId)).not.toContain('p:omar');
    expect(told.find((p) => p.userId === 'ayesha')).toMatchObject({
      title: 'Margin Notes has a new event',
      body: 'Poetry and tea, Fri 18 Dec, 6\u00a0pm, in Gulberg III.',
      link: '/communities/event/form-1',
    });
  });

  test('at a café with a card it waits for the café, and its people hear after the yes', () => {
    const { world, result } = posted({ cafeId: 'juniper' });
    expect(result).toMatchObject({ eventIds: ['form-1'], live: false });
    expect(Date.parse(result.answerBy!)).toBe(NOW + 48 * HOUR_MS);
    expect(eventOf(world.communities, 'form-1')).toMatchObject({
      status: 'requested',
      asked: true,
    });
    expect(pushesOf(world)).toEqual([]);
    expect(eventRequestsAt(world, 'juniper', NOW).map((r) => r.title)).toContain('Poetry and tea');
  });

  test('the same form again is the same event, and nobody hears twice', () => {
    const { world, result } = posted();
    const again = post(world, { ...base, title: 'Changed since' }, ZARA, NOW + HOUR_MS);
    expect(again).toEqual({ patch: null, result });
    expect(world.communities.events.filter((e) => e.id === 'form-1')).toHaveLength(1);
  });

  test('a run: the first has the form’s id, all are live, one notice', () => {
    const { world, result } = posted({ repeat: 'weekly' });
    expect(result.eventIds[0]).toBe('form-1');
    expect(result.eventIds).toHaveLength(4);
    expect(result.eventIds.map((id) => eventOf(world.communities, id)!.status)).toEqual(
      Array(4).fill('confirmed'),
    );
    expect(pushesOf(world).filter((p) => p.userId === 'ayesha')).toHaveLength(1);
    expect(post(world, { ...base, repeat: 'weekly' }, ZARA, NOW).result).toEqual(result);
  });

  test('the price is part of it, for the whole run; one that is refused posts nothing', () => {
    expect(refusal({ price })).toBe('not_approved');
    const may = { ...world0, payments: { ...world0.payments, allowed: [ZARA] } };
    expect(refusal({ price: { ...price, rs: 0 } }, may)).toBe('price');
    const { world, result } = posted({ price, repeat: 'weekly' }, may);
    expect(world.payments.prices.map((p) => [p.eventId, p.rs])).toEqual(
      result.eventIds.map((id) => [id, 500]),
    );
  });

  test('its refusals', () => {
    expect(refusal({}, world0, 'ayesha')).toBe('not_organiser');
    expect(refusal({}, unverified())).toBe('verify');
    expect(refusal({ title: '  ' })).toBe('no_title');
    expect(refusal({ title: 'a'.repeat(61) })).toBe('title');
    expect(refusal({ description: 'a'.repeat(401) })).toBe('description');
    expect(refusal({ note: 'a'.repeat(301) })).toBe('note');
    expect(refusal({ capacity: 3 })).toBe('capacity');
    expect(refusal({ cafeId: 'gone' })).toBe('not_partner');
    expect(refusal({ startsAt: at(9), endsAt: at(10) })).toBe('in_the_past');
    // Juniper confirmed its hours; Fernhouse did not, so they stop nothing.
    const early = { startsAt: at(6, 0, 3), endsAt: at(8, 0, 3) };
    expect(refusal({ ...early, cafeId: 'juniper' })).toBe('cafe_closed');
    expect(posted(early).result.live).toBe(true);
  });

  test('ten in a day, a run counted once', () => {
    let { world } = posted({ id: 'run', repeat: 'weekly' });
    for (let n = 1; n < POSTS_A_DAY; n += 1) ({ world } = posted({ id: `form-${n}` }, world));
    expect(refusal({ id: 'one-more' }, world)).toBe('day');
    expect(post(world, { ...base, id: 'one-more' }, ZARA, NOW + 24 * HOUR_MS).result.ok).toBe(true);
  });
});

describe('moving', () => {
  const garden = 'garden-hour';
  const move = (id: string, edit: Parameters<typeof changeEvent>[3], world = world0) => {
    const { part, inbox, result } = changeEvent(
      world.communities,
      world.inbox,
      id,
      edit,
      ZARA,
      NOW,
    );
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    const next = { ...world, communities: part, inbox: inbox ?? world.inbox };
    return { world: next, result, event: eventOf(part, id)! };
  };
  const later = { startsAt: at(17, 0, 10), endsAt: at(19, 0, 10) };

  test('a new time at a café without a card is so at once, and who goes hears of it', () => {
    const going = rsvp(world0.communities, garden, 'p:fatima', NOW).part;
    const moved = move(garden, later, { ...world0, communities: going });
    expect(moved.result).toEqual({ ok: true, requested: false });
    expect(moved.event).toMatchObject({ status: 'confirmed', asked: false, change: null });
    expect(Date.parse(moved.event.startsAt)).toBe(later.startsAt);
    expect(pushesOf(moved.world).map((p) => p.userId)).toContain('p:fatima');
  });

  test('to a café with a card: the old one stands until the yes, and then it was asked', () => {
    const moved = move(garden, { cafeId: 'juniper' });
    expect(moved.result.requested).toBe(true);
    expect(moved.event).toMatchObject({ cafeId: NO_CARD, asked: false });
    const yes = answerEvent(
      moved.world.communities,
      moved.world.inbox,
      garden,
      { accept: true, perk: 'none' },
      'nadia',
      NOW,
    );
    expect(eventOf(yes.part, garden)).toMatchObject({ cafeId: 'juniper', asked: true });
  });

  test('from a café with a card: at once, its open request taken back and its perk gone', () => {
    const asked = move(TONIGHT, { startsAt: at(20, 0, 7), endsAt: at(22, 0, 7) });
    expect(asked.event.change).not.toBeNull();
    const moved = move(TONIGHT, { cafeId: NO_CARD }, asked.world);
    expect(moved.result.requested).toBe(false);
    expect(moved.event).toMatchObject({
      cafeId: NO_CARD,
      status: 'confirmed',
      asked: false,
      change: null,
      perk: 'none',
    });
    expect(eventRequestsAt(moved.world, 'juniper', NOW).map((r) => r.eventId)).not.toContain(
      TONIGHT,
    );
  });

  test('a request nobody answered goes live at a café without a card', () => {
    const moved = move('book-swap', { cafeId: NO_CARD });
    expect(moved.event).toMatchObject({ status: 'confirmed', asked: false });
    expect(eventRequestsAt(moved.world, 'juniper', NOW)).toEqual([]);
  });

  test('the café’s answer to a run leaves the one that moved away as it is', () => {
    const { world, result } = posted({ cafeId: 'juniper', repeat: 'weekly' });
    const [first, second] = result.eventIds;
    const moved = move(first!, { cafeId: NO_CARD }, world);
    expect(eventRequestsAt(moved.world, 'juniper', NOW).map((r) => r.eventId)).toContain(second);
    const no = answerEvent(
      moved.world.communities,
      moved.world.inbox,
      second!,
      { accept: false, reason: 'Full that month' },
      'nadia',
      NOW,
    );
    expect(result.eventIds.map((id) => eventOf(no.part, id)!.status)).toEqual([
      'confirmed',
      'declined',
      'declined',
      'declined',
    ]);
  });

  test('the last 3 hours are locked at a café without a card too', () => {
    const { world } = posted({ startsAt: at(19), endsAt: at(21) });
    const done = changeEvent(
      world.communities,
      world.inbox,
      'form-1',
      { startsAt: at(20), endsAt: at(22) },
      ZARA,
      NOW,
    );
    expect(done.result).toEqual({ ok: false, reason: 'locked' });
  });
});

describe('who runs it', () => {
  const page = (userId: string, id = TONIGHT, world = world0): EventPage =>
    wholeEvent(eventPageOf(asPerson(userId, world), id));

  test('takes no place, has no button and is in no number', () => {
    expect(rsvp(world0.communities, TONIGHT, ZARA, NOW).result).toEqual({
      ok: false,
      reason: 'host',
    });
    expect(walkIn(world0.communities, world0.inbox, TONIGHT, ZARA, 'Zara', at(21)).result).toEqual({
      ok: false,
      reason: 'host',
    });
    expect(page(ZARA)).toMatchObject({ organiser: true, button: null, going: 14 });
    expect(page('ayesha')).toMatchObject({ organiser: false, button: { kind: 'youAreGoing' } });
    const hosts = world0.communities.roles.map((r) => `${r.communityId} ${r.userId}`);
    for (const { eventId, userId } of world0.communities.rsvps) {
      const { communityId } = eventOf(world0.communities, eventId)!;
      expect(hosts).not.toContain(`${communityId} ${userId}`);
    }
  });

  test('gives up what they hold when they become a host, and the waitlist moves', () => {
    const boards = eventOf(world0.communities, 'tuesday-boards')!;
    // Full, with this one among those who go.
    const guest = 'p:saad';
    const communities = {
      ...world0.communities,
      events: world0.communities.events.map((e) =>
        e.id === boards.id ? { ...e, others: { ...e.others, going: e.others.going - 1 } } : e,
      ),
      rsvps: [
        ...world0.communities.rsvps,
        {
          eventId: boards.id,
          userId: guest,
          status: 'going' as const,
          joinedAt: new Date(NOW).toISOString(),
          queuedAt: null,
          changedAt: new Date(NOW).toISOString(),
        },
      ],
    };
    const first = communities.rsvps.find(
      (r) => r.eventId === boards.id && waitlistPosition(communities, boards.id, r.userId) === 1,
    )!.userId;
    const roles = [
      ...communities.roles,
      { communityId: boards.communityId, userId: guest, role: 'cohost' as const },
    ];
    const { part, inbox } = hostGivesUp(
      { ...communities, roles },
      world0.inbox,
      boards.communityId,
      guest,
      NOW,
    );
    const status = (userId: string) =>
      part.rsvps.find((r) => r.eventId === boards.id && r.userId === userId)!.status;
    expect([status(guest), status(first)]).toEqual(['cancelled', 'going']);
    expect(goingCount(part, eventOf(part, boards.id)!)).toBe(boards.capacity);
    expect(inbox.pushes.at(-1)!.userId).toBe(first);
  });
});

describe('cancelled by the team', () => {
  const byTeam = (id: string, scope: 'one' | 'rest' = 'one') => {
    const { communities, inbox } = world0;
    const done = cancelEvent(communities, inbox, id, TEAM, 'The café objected.', scope, NOW);
    expect(done.result.ok).toBe(true);
    return { ...world0, communities: done.part, inbox: done.inbox! };
  };

  test('says Commotion, and only the hosts read why', () => {
    const world = byTeam('garden-hour');
    const page = (userId: string) =>
      wholeEvent(eventPageOf(asPerson(userId, world), 'garden-hour')).cancelled;
    expect(page('ayesha')).toMatchObject({ by: 'Commotion', reason: null });
    expect(page(ZARA)).toMatchObject({ by: 'Commotion', reason: 'The café objected.' });
    const mine = organiserViewOf(asPerson(ZARA, world), MN)!.events;
    expect(mine.find((e) => e.id === 'garden-hour')).toMatchObject({
      state: 'cancelled',
      cancelReason: 'The café objected.',
    });
    expect(pushesOf(world).map((p) => p.userId)).toEqual([ZARA, 'p:omar']);
  });

  test('one, or the rest of a run', () => {
    const statuses = (world: World) =>
      [1, 2, 3, 4].map((n) => eventOf(world.communities, `garden-writing-${n}`)!.status);
    expect(statuses(byTeam('garden-writing-2'))).toEqual([
      'confirmed',
      'cancelled',
      'confirmed',
      'confirmed',
    ]);
    expect(statuses(byTeam('garden-writing-2', 'rest'))).toEqual([
      'confirmed',
      'cancelled',
      'cancelled',
      'cancelled',
    ]);
  });
});

describe('what the hosts read', () => {
  const view = organiserViewOf(asPerson(ZARA), MN)!;

  test('every active café, with its hours and whether it has a card', () => {
    expect(view.cafes.map((c) => c.id).sort()).toEqual(CITY_CAFES.map((c) => c.id).sort());
    const fernhouse = view.cafes.find((c) => c.id === NO_CARD)!;
    expect([hasCard(fernhouse), fernhouse.hoursConfirmed]).toEqual([false, false]);
  });

  test('posted, accepted, waiting and declined in one list', () => {
    const state = Object.fromEntries(view.events.map((e) => [e.id, [e.state, e.asked]]));
    expect(state).toMatchObject({
      'garden-hour': ['confirmed', false],
      [TONIGHT]: ['confirmed', true],
      'book-swap': ['requested', true],
      'late-reading': ['declined', true],
    });
  });
});

describe('somebody who is not verified', () => {
  const world = unverified();
  const seen = (now: number) => {
    const view = asPerson('ayesha', world, now);
    const tab = communitiesTabOf(view);
    return {
      tab: [tab.top, ...tab.week],
      next: tab.mine.map((r) => r.next ?? null),
      page: communityPageOf(view, MN)!.upcoming,
      event: eventPageOf(view, TONIGHT),
      near: nearEventsOf(view.world, now),
    };
  };

  test('reads the title, the community, the day and the area, and nothing that says more', () => {
    const { tab, near } = seen(NOW);
    const sketch = tab.find((e) => e!.id === 'night-sketch-tonight')!;
    // Its title holds the café's name.
    expect(sketch.title).toBe('An event by Night Sketch');
    expect(near.find((e) => e.id === sketch.id)!.title).toBe('An event by Night Sketch');
    for (const card of tab) {
      expect(card).toMatchObject({ dayOnly: true });
      expect(card).not.toHaveProperty('cafeHasCard');
    }
    const said = JSON.stringify(seen(NOW));
    expect(said).not.toMatch(/fernhouse|juniper/i);
    expect(tab.map((e) => e!.id)).not.toContain('womens-drawing');
  });

  test('today’s are in the order of their communities, whatever they start at', () => {
    const { tab, near } = seen(NOW);
    const today = ['Margin Notes', 'Night Sketch', 'Tuesday Boards'];
    expect(tab.slice(0, 3).map((e) => e!.community.name)).toEqual(today);
    expect(near.slice(0, 3).map((e) => e.community.name)).toEqual(today);
  });

  test('an announcement about an event waits when it says a time; one about nothing else does not', () => {
    const said = (text: string, eventId: string | null, reader = 'ayesha') => {
      const [first] = world.communities.announcements.filter((a) => a.communityId === MN);
      const announcements = [{ ...first!, authorId: ZARA, text, eventId }];
      const part = { ...world.communities, announcements };
      return communityPageOf(asPerson(reader, { ...world, communities: part }), MN)!
        .announcements[0]!;
    };
    for (const text of ['Doors at 7', 'We start 9 pm sharp', 'Come by half past eight', '19:30']) {
      expect(said(text, TONIGHT)).toMatchObject({ text: '', needsVerification: true });
      expect(said(text, null).text).toBe(text);
      // Whoever wrote it reads it, verified or not.
      expect(said(text, TONIGHT, ZARA).text).toBe(text);
    }
    for (const text of ['We read chapters 7 to 9', 'Bring 2 pens', 'See you there']) {
      expect(said(text, TONIGHT).text).toBe(text);
    }
  });

  test('nothing changes in the middle of the day', () => {
    const morning = seen(at(0, 1));
    // During it, after it, and at the end of the day.
    for (const now of [at(12), at(21, 30), at(23, 45)]) expect(seen(now)).toEqual(morning);
    expect(seen(at(0, 5, 1)).tab.map((e) => e!.id)).not.toContain(TONIGHT);
  });
});
