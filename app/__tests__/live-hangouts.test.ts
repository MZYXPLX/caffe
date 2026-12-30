// The hangouts' calls to the server (docs/contracts/hangouts.md), with a stand-in for Supabase.
import {
  hangoutRefusalOf,
  liveHangouts,
  type HangoutPageJson,
  type HangoutRequestsJson,
} from '../src/data/live/hangouts';
import { joinAskOf } from '../src/data/useHangouts';
import type { MyPlace } from '../src/data/types/hangouts';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const ME = '11111111-1111-4111-8111-111111111111';
const ID = '22222222-2222-4222-8222-222222222222';
const SECRET = 'The gate by the old banyan tree';

const person = (id: string, picture: string | null = null) => ({
  id,
  name: id === 'omar' ? 'Omar' : 'Bilal',
  initials: id === 'omar' ? 'OF' : 'BA',
  photo: null,
  picture,
  since: '2026-06',
  communities: [{ id: 'c1', name: 'Margin Notes', kind: 'book' }],
});
const pageJson = (status: MyPlace, rest: Partial<HangoutPageJson> = {}): HangoutPageJson =>
  ({
    id: ID,
    title: 'A walk after work',
    verify: false,
    status: 'coming',
    day: '2027-01-03',
    area: 'Gulberg III',
    city: 'Lahore',
    mine: { status },
    button: status === 'starter' || status === 'declined' ? null : { kind: 'ask' },
    starts_at: '2027-01-03T13:30:00Z',
    women_only: false,
    people: 4,
    going: 1,
    places_left: 3,
    starter: person('omar', 'omar/check.jpg'),
    guests: [person('bilal', 'bilal/check.jpg')],
    place: { kind: 'elsewhere', name: SECRET, lat: 31.5, lon: 74.3 },
    chat_id: 'chat-1',
    ...rest,
  }) as HangoutPageJson;

function setUp(answers: Record<string, unknown> = {}, error: object | null = null) {
  const rpc = jest.fn(async (name: string, _args?: object) => ({
    data: answers[name] ?? null,
    error,
  }));
  const createSignedUrls = jest.fn(async (paths: string[], _seconds: number) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://files/${path}`, error: null })),
  }));
  const from = jest.fn((_bucket: string) => ({ createSignedUrls }));
  const hangoutsChanged = jest.fn();
  const nowChanged = jest.fn();
  const hangouts = liveHangouts({
    client: () => ({ rpc, storage: { from } }) as unknown as TypedSupabaseClient,
    signedInUser: async () => ME,
    hangoutsChanged,
    nowChanged,
  });
  return { hangouts, rpc, from, createSignedUrls, hangoutsChanged, nowChanged };
}

describe('the place', () => {
  it.each(['none', 'asked', 'declined'] as const)(
    'goes no further than the answer for somebody who is "%s", whatever is in it',
    async (status) => {
      const { hangouts } = setUp({ hangout_page: pageJson(status) });
      const page = await hangouts.page(ID);
      expect(page).toMatchObject({ mine: status, place: null, chatId: null });
      expect(JSON.stringify(page)).not.toContain(SECRET);
    },
  );

  it.each(['starter', 'going'] as const)('is there for "%s"', async (status) => {
    const { hangouts } = setUp({ hangout_page: pageJson(status) });
    expect(await hangouts.page(ID)).toMatchObject({
      place: { kind: 'elsewhere', name: SECRET },
      chatId: 'chat-1',
    });
  });

  it('is in no list, also when an answer has it', async () => {
    const { hangouts } = setUp({
      my_hangouts: {
        access: 'ok',
        own: null,
        yours: [pageJson('going')],
        open: [pageJson('none')],
      },
    });
    const tab = await hangouts.tab();
    expect(tab!.yours).toHaveLength(1);
    expect(JSON.stringify(tab)).not.toContain(SECRET);
  });
});

it('shows the approved picture, with links that last a minute', async () => {
  const { hangouts, from, createSignedUrls } = setUp({ hangout_page: pageJson('none') });
  const page = await hangouts.page(ID);
  expect(page!.starter!.photo).toBe('https://files/omar/check.jpg');
  expect(page!.guests[0]!.photo).toBe('https://files/bilal/check.jpg');
  expect(from.mock.calls.map(([bucket]) => bucket).sort()).toEqual(['verification-pictures']);
  await hangouts.page(ID);
  expect(createSignedUrls).toHaveBeenCalledTimes(1);
});

it('knows only the day and the area of one that is locked', async () => {
  const locked = {
    id: ID,
    title: 'A walk after work',
    verify: true,
    status: 'coming',
    day: '2027-01-03',
    area: 'Gulberg III',
    city: 'Lahore',
    mine: { status: 'none' },
    button: { kind: 'verify' },
  };
  const { hangouts } = setUp({
    my_hangouts: { access: 'verify', own: null, yours: [], open: [locked] },
  });
  expect((await hangouts.tab())!.open[0]).toMatchObject({
    locked: true,
    startsAt: null,
    starter: null,
    placesLeft: null,
    button: 'verify',
  });
});

it('sends a café by its id, and another place with a spot in its area', async () => {
  const { hangouts, rpc, hangoutsChanged } = setUp({ start_hangout: pageJson('starter') });
  const draft = {
    title: 'Coffee on Sunday',
    startsAt: '2027-01-03T11:00:00.000Z',
    people: 3,
    womenOnly: false,
  };
  const sent = {
    p_title: draft.title,
    p_starts_at: draft.startsAt,
    p_people: 3,
    p_women_only: false,
  };
  await hangouts.start({
    ...draft,
    place: { kind: 'cafe', cafeId: 'k1', name: 'Grove Coffee', area: 'Gulberg III' },
  });
  expect(rpc).toHaveBeenLastCalledWith('start_hangout', { ...sent, p_cafe_id: 'k1' });
  await hangouts.start({
    ...draft,
    place: { kind: 'elsewhere', name: SECRET, area: 'Model Town', near: { lat: 31.4, lon: 74.3 } },
  });
  expect(rpc).toHaveBeenLastCalledWith('start_hangout', {
    ...sent,
    p_place: SECRET,
    p_lat: 31.4,
    p_lon: 74.3,
  });
  expect(hangoutsChanged).toHaveBeenCalledTimes(2);
});

it('sends only what changed', async () => {
  const { hangouts, rpc } = setUp({ change_hangout: pageJson('starter') });
  await hangouts.change(ID, { people: 5 });
  const args = rpc.mock.calls[0]![1]!;
  expect(JSON.parse(JSON.stringify(args))).toEqual({ p_hangout_id: ID, p_people: 5 });
});

it('says why it was refused, and throws what is no refusal', async () => {
  const cases: [object, object][] = [
    [{ code: 'P0002', details: 'not_found' }, { reason: 'not_found' }],
    [{ code: 'CF164' }, { reason: 'verify' }],
    [{ code: 'CF070' }, { reason: 'terms' }],
    [
      { code: 'CF180', hint: ID },
      { reason: 'one_open', hangoutId: ID },
    ],
    [{ code: 'CF181' }, { reason: 'full' }],
    [{ code: 'CF183', details: 'started' }, { reason: 'started' }],
    [{ code: 'CF183', details: 'cancelled' }, { reason: 'cancelled' }],
    [{ code: 'CF185', details: 'who' }, { reason: 'who' }],
    [{ code: 'CF186' }, { reason: 'place_in_title' }],
    [
      { code: 'CF187', details: 'hangout_on', hint: ID },
      { reason: 'hangout_on', hangoutId: ID },
    ],
    [{ code: 'CF188', details: 'not_here' }, { reason: 'not_here' }],
    [
      { code: 'CF122', hint: '2027-01-04T09:00:00Z' },
      { reason: 'day', until: '2027-01-04T09:00:00Z' },
    ],
    [{ code: '22023', details: 'starts_at' }, { reason: 'starts_at' }],
    [{ code: '22023', details: 'note' }, { reason: 'refused' }],
  ];
  for (const [error, refusal] of cases) expect(hangoutRefusalOf(error)).toEqual(refusal);
  expect(hangoutRefusalOf({ code: '57014' })).toBeNull();

  const refused = setUp({}, { code: 'CF181' });
  expect(await refused.hangouts.ask(ID)).toEqual({ ok: false, reason: 'full' });
  // It filled up a moment before: what the phone shows is behind.
  expect(refused.hangoutsChanged).toHaveBeenCalledTimes(1);
  const broken = setUp({}, { code: '57014' });
  await expect(broken.hangouts.ask(ID)).rejects.toEqual({ code: '57014' });
});

it('is out of one it does not see any more, as after hiding who started it', async () => {
  const { hangouts } = setUp({ leave_hangout: null, withdraw_hangout_request: null });
  expect(await hangouts.leave(ID)).toEqual({ ok: true, data: null });
  expect(await hangouts.withdraw(ID)).toEqual({ ok: true, data: null });
});

it('reports a person by the hangout, not by their page', async () => {
  const { hangouts, rpc } = setUp();
  expect(await hangouts.reportPerson(ID, 'omar', 'Rude or hateful', 'Shouted')).toEqual({
    ok: true,
    data: null,
  });
  expect(rpc).toHaveBeenCalledWith('report_from_hangout', {
    p_hangout_id: ID,
    p_person_id: 'omar',
    p_reason: 'Rude or hateful',
    p_note: 'Shouted',
  });
  await hangouts.report(ID, 'Something else', '');
  expect(rpc).toHaveBeenLastCalledWith('report_hangout', {
    p_hangout_id: ID,
    p_reason: 'Something else',
    p_note: '',
  });
});

it('answers no page and no requests for a link that leads nowhere', async () => {
  for (const code of ['P0002', '22P02']) {
    const { hangouts } = setUp({}, { code });
    expect(await hangouts.page('x')).toBeNull();
    expect(await hangouts.requests('x')).toBeNull();
  }
});

it('knows whether somebody still waits (7.15)', async () => {
  const json: HangoutRequestsJson = {
    id: ID,
    title: 'Coffee on Sunday',
    status: 'coming',
    people: 2,
    going: 2,
    full: true,
    waiting: [person('omar')],
    guests: [person('bilal')],
  };
  const { hangouts } = setUp({ hangout_requests: json });
  const requests = await hangouts.requests(ID);
  expect(joinAskOf(requests, 'omar')).toEqual({ hangoutId: ID, full: true, state: 'waiting' });
  expect(joinAskOf(requests, 'bilal')).toBeNull();
  expect(joinAskOf(requests, 'maham')).toMatchObject({ state: 'gone' });
  expect(joinAskOf({ ...requests!, status: 'on' }, 'omar')).toBeNull();
  expect(joinAskOf(null, 'omar')).toBeNull();
});

describe('one that is on now', () => {
  const UNTIL = '2027-01-03T15:30:00Z';
  const on = (status: MyPlace, rest: Partial<HangoutPageJson> = {}) =>
    pageJson(status, { now: true, status: 'on', until: UNTIL, where: SECRET, ...rest });

  it('says where to the starter, who was accepted, and a friend who asks for it', async () => {
    for (const status of ['starter', 'going', 'none', 'asked'] as const) {
      const { hangouts } = setUp({ hangout_page: on(status) });
      expect(await hangouts.page(ID)).toMatchObject({
        now: true,
        until: UNTIL,
        where: SECRET,
        place: { kind: 'elsewhere', name: SECRET },
        chatId: status === 'starter' || status === 'going' ? 'chat-1' : null,
      });
    }
  });

  it('says who is going only to who is in it, whatever an answer holds', async () => {
    for (const status of ['starter', 'going', 'none', 'asked', 'declined'] as const) {
      const { hangouts } = setUp({ hangout_page: on(status, { guests: [person('bilal')] }) });
      const names = (await hangouts.page(ID))!.guests.map((guest) => guest.id);
      expect(names).toEqual(status === 'starter' || status === 'going' ? ['bilal'] : []);
    }
  });

  it.each([
    ['somebody who was declined', on('declined')],
    ['somebody who sees the area alone', on('none', { verify: true })],
    ['anybody else once it is over', on('none', { status: 'over' })],
    ['anybody else while it is planned', on('none', { now: false, status: 'coming' })],
  ])('says it not to %s, whatever is in the answer', async (_, json) => {
    const { hangouts } = setUp({
      hangout_page: json,
      my_hangouts: { access: 'ok', own: null, own_now: null, on_now: [json], yours: [], open: [] },
    });
    expect(JSON.stringify(await hangouts.page(ID))).not.toContain(SECRET);
    expect(JSON.stringify(await hangouts.tab())).not.toContain(SECRET);
  });

  it('names who is coming to the starter alone', async () => {
    const coming = ['Bilal'];
    const read = async (status: MyPlace) =>
      setUp({ hangout_page: on(status, { coming }) }).hangouts.page(ID);
    expect(await read('starter')).toMatchObject({ coming });
    expect(await read('going')).toMatchObject({ coming: null });
  });

  it('starts from the check-in, once, and what is on now is read again', async () => {
    const { hangouts, rpc, nowChanged } = setUp({ start_hangout_now: on('starter') });
    const start = { id: 'new', checkInId: 'here', title: 'Tea', people: 3, womenOnly: false };
    expect(await hangouts.startNow(start)).toMatchObject({ ok: true, data: { status: 'on' } });
    expect(rpc.mock.calls).toEqual([
      [
        'start_hangout_now',
        {
          p_id: 'new',
          p_check_in_id: 'here',
          p_title: 'Tea',
          p_people: 3,
          p_women_only: false,
        },
      ],
    ]);
    expect(nowChanged).toHaveBeenCalledTimes(1);
  });

  it('is first in the tab, and in what is on around here', async () => {
    const { hangouts } = setUp({
      my_hangouts: {
        access: 'ok',
        own: null,
        own_now: ID,
        on_now: [on('starter')],
        yours: [],
        open: [],
      },
      hangouts_near: {
        access: 'verify',
        groups: [{ group: 'Gulberg', areas: ['Gulberg II', 'Gulberg III'] }],
        hangouts: [{ ...on('none'), group: 'Gulberg' }],
        events: [
          {
            id: 'e1',
            title: 'Quiet reading',
            day: '2027-01-04',
            area: null,
            group: null,
            community: { id: 'c1', name: 'Margin Notes', mark: 'c1/mark.jpg' },
            cafe: SECRET,
          },
        ],
      },
    });
    expect(await hangouts.tab()).toMatchObject({ ownNow: ID, onNow: [{ id: ID, now: true }] });
    const near = await hangouts.near();
    expect(near).toMatchObject({
      access: 'verify',
      hangouts: [{ id: ID, group: 'Gulberg', starter: { photo: 'https://files/omar/check.jpg' } }],
    });
    expect(near!.events).toEqual([
      {
        id: 'e1',
        title: 'Quiet reading',
        day: '2027-01-04',
        area: null,
        group: null,
        community: { id: 'c1', name: 'Margin Notes', mark: true },
      },
    ]);
  });

  it('is waited in while it is on (7.15)', async () => {
    const answer = { id: ID, title: '', people: 3, going: 0, full: false, guests: [] };
    const requests = (status: string, rest: object = { now: true, until: UNTIL }) =>
      setUp({
        hangout_requests: { ...answer, status, waiting: [person('omar')], ...rest },
      }).hangouts.requests(ID);
    expect(joinAskOf(await requests('on'), 'omar')).toMatchObject({ state: 'waiting' });
    // Also from a server that says neither.
    expect(joinAskOf(await requests('on', {}), 'omar')).toMatchObject({ state: 'waiting' });
    expect(joinAskOf(await requests('over'), 'omar')).toBeNull();
  });
});
