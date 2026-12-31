// Friends and shared punches (D128) in the simulated world, against the server's contract
// (docs/contracts/friends.md), and how the live source reads the server's answers.
import { AYESHA, HINA, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../src/data/invented';
import {
  addResultOf,
  liveFriends,
  lookResultOf,
  optionsOf,
  shareRefusalOf,
} from '../src/data/live/friends';
import { counterRedeem, counterScanPass, counterUndoLast, worldNow } from '../src/data/sim/counter';
import { simFriends } from '../src/data/sim/friendsSource';
import { simPeople } from '../src/data/sim/peopleSource';
import { playAsCustomer, setLocation, skipAhead } from '../src/data/sim/actions';
import { cardOf, readyRewardsOf } from '../src/data/sim/rules/loyalty';
import { addFriend, areFriends, codeNow, FRIEND_LINK } from '../src/data/sim/rules/friends';
import { simSource } from '../src/data/sim/source';
import { currentWorld, resetWorld, updateWorld } from '../src/data/sim/store';
import { changePerson, lets, personOf } from '../src/data/sim/rules/person';
import { DAY_MS, MINUTE_MS } from '../src/data/sim/time';
import {
  canShareNow,
  historyWith,
  momentText,
  namesText,
  readFriendText,
  shareWords,
  wishesOf,
  refusedText,
} from '../src/lib/friends';
import { lahoreMoment } from '../src/lib/lahore';
import type { TypedSupabaseClient } from '../src/lib/supabase';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const GROVE = 'grove-coffee';
const world = () => currentWorld()!;
const card = (id: string) => cardOf(world().loyalty, id, 'grove')?.punches ?? null;
const ready = (id: string) =>
  readyRewardsOf(world().loyalty, id, 'grove', worldNow(world())).length;
const xp = () =>
  world()
    .loyalty.xp.filter((row) => row.userId === AYESHA.id)
    .reduce((sum, row) => sum + row.delta, 0);
const CODE = 'c0'.repeat(16);
const codeOf = (userId: string, ms = 5 * MINUTE_MS) =>
  updateWorld((w) => ({
    friends: {
      ...w.friends,
      codes: [{ code: CODE, userId, expiresAt: new Date(worldNow(w) + ms).toISOString() }],
    },
  }));

beforeEach(async () => {
  await resetWorld();
  await setLocation({ kind: 'cafe', cafeId: GROVE });
});

describe('friends', () => {
  it('makes the two friends at once, and says so again without adding twice', async () => {
    codeOf(MAHAM_PAGE);
    expect(await simFriends.add(`${FRIEND_LINK}${CODE}`)).toMatchObject({
      status: 'added',
      friend: { name: 'Maham' },
    });
    expect(await simFriends.add(CODE)).toMatchObject({ status: 'already' });
    expect((await simFriends.list())!.map((f) => f.name)).toEqual([
      'Hina',
      'Hira',
      'Maham',
      'Omar',
    ]);
  });

  it('keeps a code for 4 minutes and gives the next in its last one', () => {
    const now = worldNow(world());
    const first = codeNow(world().friends, AYESHA.id, now, 'a'.repeat(32));
    expect(codeNow(first.part, AYESHA.id, now + 3 * MINUTE_MS, 'b'.repeat(32)).text).toBe(
      first.text,
    );
    const next = codeNow(first.part, AYESHA.id, now + 4 * MINUTE_MS, 'b'.repeat(32));
    expect(next.text).toBe('b'.repeat(32));
    // The old one still works for that minute.
    const late = { ...world(), friends: next.part };
    expect(addFriend(late, MAHAM_PAGE, first.text, now + 4.5 * MINUTE_MS).result.status).toBe(
      'added',
    );
    expect(addFriend(late, MAHAM_PAGE, first.text, now + 5 * MINUTE_MS).result.status).toBe(
      'wrong_code',
    );
  });

  it('never says that the other blocked, and says when the caller did', async () => {
    codeOf(MAHAM_PAGE);
    updateWorld((w) => ({
      pages: { ...w.pages, blocks: [{ by: MAHAM_PAGE, id: AYESHA.id }] },
    }));
    expect(await simFriends.add(CODE)).toEqual({ status: 'wrong_code' });
    updateWorld((w) => ({
      pages: { ...w.pages, blocks: [{ by: AYESHA.id, id: MAHAM_PAGE }] },
    }));
    expect(await simFriends.add(CODE)).toMatchObject({ status: 'you_blocked' });
  });

  it('shows whose code it is without adding or using it', async () => {
    codeOf(MAHAM_PAGE);
    const before = world().friends;
    const found = await simFriends.look(`${FRIEND_LINK}${CODE}`);
    expect(found).toMatchObject({ status: 'person', person: { name: 'Maham' } });
    expect(JSON.stringify(found)).not.toContain(MAHAM_PAGE);
    expect(world().friends).toEqual(before);
  });

  it('looks the same at every code that adds nobody, and counts each', async () => {
    const same = { status: 'wrong_code' };
    expect(await simFriends.look('d'.repeat(32))).toEqual(same);
    codeOf(MAHAM_PAGE, 0);
    expect(await simFriends.look(CODE)).toEqual(same);
    codeOf(OMAR_PAGE);
    expect(await simFriends.look(CODE)).toEqual(same);
    codeOf(MAHAM_PAGE);
    updateWorld((w) => ({
      pages: { ...w.pages, blocks: [{ by: MAHAM_PAGE, id: AYESHA.id }] },
    }));
    expect(await simFriends.look(CODE)).toEqual(same);
    expect(world().friends.tries).toHaveLength(4);
    updateWorld((w) => ({
      pages: { ...w.pages, blocks: [{ by: AYESHA.id, id: MAHAM_PAGE }] },
    }));
    const mine = await simFriends.look(CODE);
    expect(mine).toMatchObject({ status: 'you_blocked', person: { name: 'Maham' } });
    expect(JSON.stringify(mine)).not.toContain(MAHAM_PAGE);
    codeOf(AYESHA.id);
    expect(await simFriends.look(CODE)).toEqual({ status: 'yourself' });
    expect(world().friends.tries).toHaveLength(4);
  });

  it('stops after 10 wrong codes in 15 minutes', async () => {
    for (let i = 0; i < 10; i++) {
      expect(await simFriends.add('d'.repeat(32))).toEqual({ status: 'wrong_code' });
    }
    codeOf(MAHAM_PAGE);
    expect(await simFriends.add(CODE)).toMatchObject({ status: 'wait' });
    expect(await simFriends.look(CODE)).toMatchObject({ status: 'wait' });
  });

  it('ends with a removal and with a block, for good', async () => {
    await simFriends.remove(OMAR_PAGE);
    expect(areFriends(world(), AYESHA.id, OMAR_PAGE)).toBe(false);
    await simPeople.block(HIRA.id);
    await simPeople.unblock(HIRA.id);
    expect((await simFriends.list())!.map((f) => f.id)).toEqual([HINA.id]);
  });
});

/** Ayesha's Grove card starts at 4 of 6. */
async function order(drinks: number): Promise<string> {
  const result = await counterScanPass(GROVE, drinks);
  return String(result!.visit_id);
}
async function give(visitId: string, wishes: Record<string, number>, request = 'one') {
  const list = Object.entries(wishes).map(([personId, punches]) => ({ personId, punches }));
  const plan = await simFriends.preview(visitId, list);
  if (!plan.ok) return plan;
  return simFriends.share(
    visitId,
    list,
    plan.data.loses.map((r) => r.id),
    request,
  );
}

describe('sharing punches', () => {
  it('takes the new card first and leaves the reward alone', async () => {
    const visit = await order(3);
    expect([card(AYESHA.id), ready(AYESHA.id)]).toEqual([1, 1]);
    const plan = await simFriends.preview(visit, [{ personId: HIRA.id, punches: 1 }]);
    expect(plan).toMatchObject({ ok: true, data: { loses: [], canShareAfter: 0 } });
    const before = xp();
    await give(visit, { [HIRA.id]: 1 });
    expect([card(AYESHA.id), ready(AYESHA.id)]).toEqual([0, 1]);
    // Hira had one from the counter.
    expect(card(HIRA.id)).toBe(2);
    expect(xp()).toBe(before);
  });

  it('opens the full card when it must, and the reward goes', async () => {
    const visit = await order(3);
    const wishes = [{ personId: HIRA.id, punches: 2 }];
    const plan = await simFriends.preview(visit, wishes);
    expect(plan).toMatchObject({
      ok: true,
      data: { card: { punches: 5, slots: 6 }, loses: [{ item: '1 free drink' }] },
    });
    // Without a yes to that, nothing is shared.
    expect(await simFriends.share(visit, wishes, [], 'no')).toEqual({
      ok: false,
      reason: 'changed',
    });
    await give(visit, { [HIRA.id]: 2 });
    expect([card(AYESHA.id), ready(AYESHA.id), card(HIRA.id)]).toEqual([5, 0, 3]);
  });

  it('says what sharing each number of punches leaves, before anything is asked', async () => {
    const visit = await order(3);
    const [reward] = readyRewardsOf(world().loyalty, AYESHA.id, 'grove', worldNow(world()));
    const loses = [{ id: reward!.id, rewardText: '1 free drink' }];
    const options = (await simFriends.options(visit))!;
    expect(options.after).toEqual([
      { punches: 1, card: { slots: 6, punches: 0 }, loses: [] },
      { punches: 2, card: { slots: 6, punches: 5 }, loses },
      { punches: 3, card: { slots: 6, punches: 4 }, loses },
    ]);
    // It is what sharing then does, and its rewards are the yes that sharing asks for.
    for (const { punches, card: after, loses: gone } of options.after) {
      const plan = await simFriends.preview(visit, [{ personId: HIRA.id, punches }]);
      expect(plan).toMatchObject({
        ok: true,
        data: { card: after, loses: gone.map(({ id }) => ({ id })) },
      });
    }
    const ids = options.after[1]!.loses.map((r) => r.id);
    expect(
      await simFriends.share(visit, [{ personId: HIRA.id, punches: 2 }], ids, 'one'),
    ).toMatchObject({
      ok: true,
      data: { card: options.after[1]!.card },
    });
  });

  it('shares once for one request, and once for an order', async () => {
    const visit = await order(3);
    const [first, again] = [
      await give(visit, { [HIRA.id]: 1 }),
      await simFriends.share(visit, [{ personId: HIRA.id, punches: 1 }], [], 'one'),
    ];
    expect(again).toEqual(first);
    expect(card(HIRA.id)).toBe(2);
    // Two punches are left in the order, and they stay with the payer.
    expect(await give(visit, { [HIRA.id]: 1 }, 'two')).toEqual({
      ok: false,
      reason: 'already_shared',
    });
    expect(card(HIRA.id)).toBe(2);
    expect(await simFriends.options(visit)).toMatchObject({ shared: 1, canShare: 0, after: [] });
    expect(await simFriends.orders()).toMatchObject([{ visitId: visit, shared: 1, canShare: 0 }]);
  });

  it('shares no more than the order has', async () => {
    const visit = await order(3);
    expect(await give(visit, { [HIRA.id]: 4 })).toEqual({ ok: false, reason: 'not_enough' });
  });

  it('refuses staff as it refuses strangers, and an old order', async () => {
    const visit = await order(3);
    // Hina is a friend and works there: nothing says so.
    expect(await give(visit, { [MAHAM_PAGE]: 1 })).toEqual({ ok: false, reason: 'not_friends' });
    expect(await give(visit, { [HINA.id]: 1 })).toEqual({ ok: false, reason: 'not_friends' });
    expect(await give(visit, { [HINA.id]: 9 })).toEqual({ ok: false, reason: 'not_friends' });
    const options = await simFriends.options(visit);
    expect(options!.friends.map((f) => [f.name, f.canReceive])).toEqual([
      ['Hira', true],
      ['Omar', true],
    ]);
    await skipAhead(DAY_MS);
    expect(await give(visit, { [HIRA.id]: 1 })).toEqual({ ok: false, reason: 'too_late' });
    expect((await simFriends.options(visit))!.canShare).toBe(0);
    expect(await simFriends.orders()).toEqual([]);
  });

  it('keeps the punches of a reward that was used', async () => {
    const visit = await order(3);
    const reward = readyRewardsOf(world().loyalty, AYESHA.id, 'grove', worldNow(world()))[0]!;
    await counterRedeem(GROVE, reward.id);
    expect((await simFriends.options(visit))!.canShare).toBe(1);
  });

  it('gives the friend a card of their own, a notice, and a line in the history', async () => {
    const visit = await order(3);
    await give(visit, { [OMAR_PAGE]: 1, [HIRA.id]: 1 });
    expect(card(OMAR_PAGE)).toBe(1);
    await playAsCustomer(HIRA.id);
    const notices = await simSource.account.notices();
    expect(notices?.[0]).toMatchObject({
      kind: 'punches',
      title: 'Ayesha sent you 1 punch at Grove Coffee',
      body: '4 more for your reward.',
      target: { screen: 'card', cafeId: GROVE },
    });
    // A locked screen says the same.
    expect(world().inbox.pushes.at(-1)).toMatchObject({
      title: 'Ayesha sent you 1 punch at Grove Coffee',
      body: '4 more for your reward.',
    });
    expect(await simFriends.history()).toMatchObject([
      { way: 'received', person: { name: 'Ayesha' }, punches: 1 },
    ]);
  });
});

/** Who the notice, the push and the history of this person say that the punch came from. */
async function saidFrom(userId: string) {
  await playAsCustomer(userId);
  const notices = await simSource.account.notices();
  const pushes = world().inbox.pushes.filter((p) => p.userId === userId && p.kind === 'punch');
  const [share] = (await simFriends.history())!;
  await playAsCustomer(AYESHA.id);
  return [
    notices!.find((n) => n.kind === 'punches')!.title.split(' sent ')[0],
    pushes.at(-1)!.title.split(' sent ')[0],
    share!.person?.name ?? 'A friend',
  ];
}

it('lets nobody see that the payer hid them', async () => {
  await simPeople.hide(HIRA.id);
  await give(await order(3), { [HIRA.id]: 1 });
  expect(await saidFrom(HIRA.id)).toEqual(['Ayesha', 'Ayesha', 'Ayesha']);
  // Who hid the other reads no name.
  expect((await simFriends.history())![0]!.person).toBeNull();
});

it.each([
  ['removed', () => simFriends.remove(HIRA.id)],
  ['blocked', () => simPeople.block(HIRA.id)],
])('takes the name out of the notice and the history of a friend who is %s', async (_how, act) => {
  await give(await order(3), { [HIRA.id]: 1 });
  expect(await saidFrom(HIRA.id)).toEqual(['Ayesha', 'Ayesha', 'Ayesha']);
  await act();
  // What a locked screen said was said.
  expect(await saidFrom(HIRA.id)).toEqual(['A friend', 'Ayesha', 'A friend']);
});

it('names nobody to a friend who hid the payer', async () => {
  const visit = await order(3);
  await playAsCustomer(HIRA.id);
  await simPeople.hide(AYESHA.id);
  await playAsCustomer(AYESHA.id);
  await give(visit, { [HIRA.id]: 1 });
  expect(world().inbox.pushes.at(-1)!.title).toBe('A friend sent you 1 punch at Grove Coffee');
  await playAsCustomer(HIRA.id);
  expect((await simSource.account.notices())?.[0]!.title).toBe(
    'A friend sent you 1 punch at Grove Coffee',
  );
});

describe('the barista undoes a shared order', () => {
  it('puts both cards back, also after a card was opened', async () => {
    const visit = await order(3);
    await give(visit, { [HIRA.id]: 2, [OMAR_PAGE]: 1 });
    const result = await counterUndoLast();
    expect(result).toMatchObject({ status: 'undone', shared_back: 3, shared_kept: 0 });
    expect([card(AYESHA.id), ready(AYESHA.id)]).toEqual([4, 0]);
    expect(card(HIRA.id)).toBe(1);
    // The share had started Omar's card, so it goes.
    expect(card(OMAR_PAGE)).toBeNull();
    const [share] = (await simFriends.history())!;
    expect(shareWords(share!)).toMatchObject({ struck: true });
  });

  it('is as it was for an order nobody shared', async () => {
    await order(3);
    expect(await counterUndoLast()).toMatchObject({ status: 'undone', punches_removed: 3 });
    expect([card(AYESHA.id), ready(AYESHA.id)]).toEqual([4, 0]);
  });

  it('tells the payer and the friend', async () => {
    const visit = await order(3);
    await give(visit, { [HIRA.id]: 2 });
    await counterUndoLast();
    const told = world().inbox.pushes.filter((p) => p.kind === 'undone');
    expect(told.map((p) => [p.userId, p.title]).sort()).toEqual(
      [AYESHA.id, HIRA.id].sort().map((id) => [id, 'A visit was undone at Grove Coffee']),
    );
  });

  const hiraHas = (punches: number) =>
    updateWorld((w) => ({
      loyalty: {
        ...w.loyalty,
        cards: w.loyalty.cards.map((c) =>
          c.userId === HIRA.id && c.brandId === 'grove' ? { ...c, punches } : c,
        ),
      },
    }));

  it('tells of an order once, also when it fills a card or two', async () => {
    const told = async (drinks: number) => {
      // Another code on her phone.
      await skipAhead(MINUTE_MS);
      const before = world().inbox.pushes.length;
      await order(drinks);
      return world().inbox.pushes.slice(before);
    };
    const rewards = () => world().loyalty.rewards.map((r) => r.id);
    expect(await told(1)).toMatchObject([{ kind: 'punch', title: '1 punch at Grove Coffee' }]);
    const before = rewards();
    const filled = 6 - card(AYESHA.id)!;
    const one = await told(filled);
    expect(one).toMatchObject([
      {
        kind: 'reward',
        title: 'Your reward is ready at Grove Coffee',
        body: expect.stringMatching(/ filled your card\. 1 free drink\. Get it at the counter\.$/),
        link: expect.stringContaining(rewards().find((id) => !before.includes(id))!),
      },
    ]);
    const two = await told(12);
    expect(two).toMatchObject([
      {
        kind: 'reward',
        title: 'Your 2 rewards are ready at Grove Coffee',
        body: '12 punches filled your card twice. 1 free drink each. Get them at the counter.',
      },
    ]);
    await counterUndoLast();
    expect(world().inbox.pushes).not.toContainEqual(expect.objectContaining({ id: two[0]!.id }));
    expect(world().inbox.pushes).toContainEqual(expect.objectContaining({ id: one[0]!.id }));
  });

  it('pushes a full card while either switch is on, and other news of rewards by their own', () => {
    const having = (punches: boolean, rewards: boolean) => {
      const { person } = world();
      const { switches } = personOf(person, AYESHA.id);
      return changePerson(person, AYESHA.id, {
        permission: 'on',
        switches: { ...switches, punches, rewards },
      });
    };
    const pushed = (punches: boolean, rewards: boolean) =>
      (['reward', 'expiring'] as const).map((kind) =>
        lets(having(punches, rewards), AYESHA.id, kind),
      );
    expect(pushed(true, false)).toEqual([true, false]);
    expect(pushed(false, true)).toEqual([true, true]);
    expect(pushed(false, false)).toEqual([false, false]);
  });

  it('tells the friend that a reward went with it, and not any more that it is ready', async () => {
    hiraHas(5);
    const hers = () => world().inbox.pushes.filter((p) => p.userId === HIRA.id);
    const before = hers().length;
    await give(await order(3), { [HIRA.id]: 2 });
    // One notice for both, with the friend in it.
    expect(hers()).toHaveLength(before + 1);
    expect(hers().at(-1)).toMatchObject({
      kind: 'reward',
      title: 'Ayesha sent you 2 punches at Grove Coffee',
      body: 'Your card is full. A free drink is ready. Get it at the counter.',
    });
    await counterUndoLast();
    expect(hers().filter((p) => p.kind === 'reward')).toEqual([]);
    expect(hers().at(-1)!.body).toBe(
      '2 punches from a friend went off your card, because the order was undone at the counter. Your reward went with it.',
    );
  });

  it('tells the payer the same of a reward of their own', async () => {
    // Ayesha has 4 of 6: three more fill it.
    const hers = () => world().inbox.pushes.filter((p) => p.userId === AYESHA.id);
    const rewards = () => hers().flatMap((p) => (p.kind === 'reward' ? [p.about] : []));
    const others = rewards();
    await order(3);
    expect(rewards()).toHaveLength(others.length + 1);
    await counterUndoLast();
    expect(rewards()).toEqual(others);
    expect(hers().at(-1)!.body).toMatch(/taken off\. Your reward went with it\.$/);
  });

  it('leaves the friend a reward they used', async () => {
    hiraHas(5);
    const visit = await order(3);
    await give(visit, { [HIRA.id]: 2 });
    updateWorld((w) => ({
      loyalty: {
        ...w.loyalty,
        rewards: w.loyalty.rewards.map((r) =>
          r.userId === HIRA.id ? { ...r, redeemedAt: new Date(worldNow(w)).toISOString() } : r,
        ),
      },
    }));
    expect(await counterUndoLast()).toMatchObject({ shared_back: 1, shared_kept: 1 });
    expect([card(AYESHA.id), card(HIRA.id)]).toEqual([4, 0]);
  });
});

describe('the words', () => {
  it('sends only friend codes to the server', () => {
    expect(readFriendText(` https://thecommotion.app/f/${CODE}/ `)).toEqual({
      kind: 'friend',
      code: CODE,
    });
    expect(readFriendText('caffe1:x:123456').kind).toBe('check_in');
    expect(readFriendText(`https://example.com/f/${CODE}`).kind).toBe('other');
  });

  it('gives out no more than are left, and none to who cannot get them', () => {
    const options = {
      canShare: 3,
      friends: [
        { id: 'a', canReceive: false },
        { id: 'b', canReceive: true },
        { id: 'c', canReceive: true },
      ],
    };
    expect(wishesOf({ a: 1, b: 2, c: 5, gone: 1 }, options)).toEqual([
      { personId: 'b', punches: 2 },
      { personId: 'c', punches: 1 },
    ]);
  });

  it('says when, who, and hides an order that ran out', () => {
    const now = new Date(lahoreMoment(2026, 11, 23, 17, 0));
    expect(momentText(new Date(lahoreMoment(2026, 11, 24, 17, 14)).toISOString(), now)).toBe(
      '5:14\u00a0pm tomorrow',
    );
    expect(momentText(new Date(lahoreMoment(2026, 11, 23, 17, 14)).toISOString(), now)).toBe(
      '5:14\u00a0pm',
    );
    expect(namesText(['Hira', 'Omar', 'Maham'])).toBe('Hira, Omar and Maham');
    const until = new Date(lahoreMoment(2026, 11, 23, 16, 59)).toISOString();
    expect(canShareNow({ canShare: 2, until } as never, now)).toBe(false);
  });

  it('puts shares among the visits by time', () => {
    const at = (h: number) => new Date(lahoreMoment(2026, 11, 23, h)).toISOString();
    const entries = historyWith(
      [{ id: 'v1', at: at(9) } as never, { id: 'v2', at: at(12) } as never],
      [{ id: 's1', at: at(10) } as never],
    );
    expect(entries.map((e) => e.kind)).toEqual(['visit', 'share', 'visit']);
  });
});

describe("the server's answers", () => {
  it('reads what a scan did', () => {
    expect(addResultOf({ status: 'wrong_code' })).toEqual({ status: 'wrong_code' });
    expect(
      addResultOf({ status: 'day_limit', whose: 'theirs', try_again_at: '2026-12-31T10:00:00Z' }),
    ).toEqual({ status: 'day_limit', whose: 'theirs', tryAgainAt: '2026-12-31T10:00:00Z' });
  });

  it('reads whose code a link has, and never keeps an id', () => {
    const person = { id: 'x', name: 'Maham', initials: 'MI', picture: 'a/b.jpg' };
    expect(lookResultOf({ status: 'person', person }, (path) => path && `signed ${path}`)).toEqual({
      status: 'person',
      person: { name: 'Maham', initials: 'MI', photo: 'signed a/b.jpg' },
    });
    expect(lookResultOf({ status: 'wrong_code' })).toEqual({ status: 'wrong_code' });
    expect(lookResultOf({ status: 'wait', try_again_at: '2026-12-31T10:00:00Z' })).toEqual({
      status: 'wait',
      tryAgainAt: '2026-12-31T10:00:00Z',
    });
  });

  it('has the list read again once somebody scanned the code on this screen', async () => {
    const rpc = jest.fn();
    const answer = (...ids: string[]) => {
      const since = '2026-12-31T12:01:00+00:00';
      const friends = ids.map((id) => ({ id, name: id, initials: 'EX', photo: null, since }));
      rpc.mockResolvedValueOnce({ data: { count: ids.length, friends }, error: null });
    };
    const peopleChanged = jest.fn();
    const friends = liveFriends({
      client: () => ({ rpc }) as unknown as TypedSupabaseClient,
      signedInUser: async () => 'me',
      peopleChanged,
      changed: jest.fn(),
    });
    answer('a');
    await friends.list();
    answer('a');
    await friends.list();
    expect(peopleChanged).not.toHaveBeenCalled();
    answer('a', 'b');
    expect(await friends.list()).toHaveLength(2);
    expect(peopleChanged).toHaveBeenCalledTimes(1);
    // What this phone does itself is told once, and not again by the read that follows.
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await friends.remove('b');
    answer('a');
    await friends.list();
    expect(peopleChanged).toHaveBeenCalledTimes(2);
  });

  it('has everything read again after a share, also when its answer was lost', async () => {
    const rpc = jest.fn();
    const changed = jest.fn();
    const friends = liveFriends({
      client: () => ({ rpc }) as unknown as TypedSupabaseClient,
      signedInUser: async () => 'me',
      peopleChanged: jest.fn(),
      changed,
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '', message: 'no answer' } });
    await expect(friends.share('v', [], [], 'r')).rejects.toBeTruthy();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('reads an order, and a refusal by its code and details', () => {
    const options = optionsOf({
      visit_id: 'v',
      cafe: { id: 'c', name: 'Example' },
      brand_id: 'b',
      at: '',
      until: '',
      drinks: 4,
      shared: 1,
      can_share: 3,
      friends: [{ id: 'f', name: 'Example', initials: 'EP', picture: 'x.jpg', can_receive: false }],
      shares: [],
      after: [
        {
          punches: 1,
          card: { slots: 6, punches: 5 },
          loses: [{ id: 'r', reward_text: '6 punches = 1 free drink' }],
        },
      ],
    });
    expect(options).toMatchObject({ canShare: 3, friends: [{ canReceive: false, photo: null }] });
    expect(options.after).toEqual([
      {
        punches: 1,
        card: { slots: 6, punches: 5 },
        loses: [{ id: 'r', rewardText: '1 free drink' }],
      },
    ]);
    expect(shareRefusalOf({ code: '55000', details: 'undone' })).toBe('undone');
    expect(shareRefusalOf({ code: '55000', details: 'changed' })).toBe('changed');
    // One this app does not know, as a server from before may answer: still a no, not a lost answer.
    expect(shareRefusalOf({ code: 'CF114', details: 'cannot_receive' })).toBe('refused');
    expect(refusedText('refused')).toBe('Could not share. Choose again.');
    expect(shareRefusalOf({ code: 'CF240', details: 'already_shared' })).toBe('already_shared');
    // Not a refusal: it may be tried again.
    expect(shareRefusalOf({ code: 'PGRST301' })).toBeNull();
  });
});
