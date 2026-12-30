// A hangout that is on now, played in the invented world through the data source, as a preview does:
// somebody asks a few seconds after it starts, a starter answers, and what is no longer true is gone.
import { AYESHA, HIRA } from '../src/data/invented';
import { loadWorld, simSource } from '../src/data/sim';
import { setConnection, withConnection } from '../src/data/sim/connection';
import { HERE, MINE_NOW, mineNow, theirId, theirsNow } from '../src/data/sim/boards/hangouts';
import { ANSWERS_MS, ASKS_MS } from '../src/data/sim/hangoutsSource';
import { signInAs } from '../src/data/sim/rules/auth';
import { SIM_MEETING_TERMS } from '../src/data/sim/rules/pages';
import { FRIEND_NOW, STRANGER_NOW } from '../src/data/sim/seed/hangouts';
import { forgetWorldForTests, resetWorld, updateWorld } from '../src/data/sim/store';
import { HOUR_MS } from '../src/data/sim/time';
import { lahoreMoment } from '../src/lib/lahore';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const FERN = 'fernhouse';
const { checkIn, hangouts, account } = simSource;
const as = (id: string) =>
  updateWorld(({ auth }) => ({ auth: signInAs(auth, id, simSource.now().getTime()) }));
const later = (ms: number) =>
  updateWorld(({ clock }) => ({ clock: { offsetMs: clock.offsetMs + ms } }));
const first = { title: 'Coffee and a chat', people: 3, womenOnly: false };
const MINE = 'hangout-mine';
const start = (id = 'mine', checkInId = 'here') => hangouts.startNow({ id, checkInId, ...first });

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(lahoreMoment(2026, 11, 15, 15)),
    doNotFake: ['nextTick', 'setImmediate'],
  });
  forgetWorldForTests();
  await loadWorld();
  await resetWorld();
  await setConnection('online');
  updateWorld(({ pages }) => ({
    pages: { ...pages, terms: { [AYESHA.id]: SIM_MEETING_TERMS } },
  }));
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('has somebody ask to join a few seconds after it starts, and lets the reader answer', async () => {
  await checkIn.checkIn(FERN, 'here');
  await checkIn.share('here', false);
  expect(await start()).toMatchObject({ ok: true, data: { status: 'on', where: 'Fernhouse' } });
  // The answer was lost and it is tried again: one hangout, and nobody asks twice.
  expect(await start()).toMatchObject({ ok: true, data: { id: MINE } });
  await jest.advanceTimersByTimeAsync(ASKS_MS);
  expect((await checkIn.mine())?.hangout).toEqual({ id: MINE, title: first.title, waiting: 1 });
  await jest.advanceTimersByTimeAsync(2 * ASKS_MS);
  const { waiting } = (await hangouts.requests(MINE))!;
  expect(waiting.map((p) => p.name)).toEqual(['Zain', 'Maham']);
  await hangouts.answer(MINE, waiting[0]!.id, true);
  expect((await hangouts.tab())?.onNow[0]).toMatchObject({ coming: ['Zain'], waiting: 1 });
  // Friends see them there, after "Not now" too, and are told.
  as(HIRA.id);
  expect(await checkIn.friends()).toMatchObject([
    { person: { id: AYESHA.id }, cafe: { id: FERN } },
  ]);
  expect((await account.notices())?.[0]?.kind).toBe('friend_hangout');
  as(AYESHA.id);
  await checkIn.leave('here');
  expect((await hangouts.tab())?.ownNow).toBeNull();
  as(HIRA.id);
  expect(await checkIn.friends()).toEqual([]);
  expect((await account.notices())?.filter((n) => n.kind === 'friend_hangout')).toEqual([]);
});

it('has the starter say yes when the reader asks', async () => {
  const id = theirId(STRANGER_NOW);
  expect(await hangouts.ask(id)).toMatchObject({ ok: true, data: { mine: 'asked', place: null } });
  await jest.advanceTimersByTimeAsync(ANSWERS_MS);
  const page = await hangouts.page(id);
  expect(page).toMatchObject({ mine: 'going', where: 'Larkspur' });
  expect(await simSource.chats.page(page!.chatId!)).toMatchObject({ ok: true });
  expect(await hangouts.leave(id)).toMatchObject({ ok: true, data: { mine: 'none', place: null } });
});

it('says who is going to nobody else, also where there is a block between two who are in it', async () => {
  const id = theirId(STRANGER_NOW);
  await theirsNow(STRANGER_NOW, () => ({ people: 3, guests: [HIRA.id] }))();
  expect(await hangouts.page(id)).toMatchObject({ guests: [], coming: null, placesLeft: 2 });
  updateWorld(({ pages }) => ({
    pages: { ...pages, blocks: [...pages.blocks, { by: HIRA.id, id: AYESHA.id }] },
  }));
  // Nothing says that something changed: it is in the lists, they can ask, and no answer comes.
  expect((await hangouts.near())?.hangouts.map((h) => h.id)).toContain(id);
  expect((await hangouts.tab())?.onNow.map((h) => h.id)).toContain(id);
  expect(await hangouts.ask(id)).toMatchObject({ ok: true, data: { mine: 'asked', guests: [] } });
  await jest.advanceTimersByTimeAsync(2 * ANSWERS_MS);
  expect(await hangouts.page(id)).toMatchObject({ mine: 'asked', button: 'requestSent' });
});

it('is gone once it is over, but for who was in it or had asked', async () => {
  const [asked, seen] = [theirId(STRANGER_NOW), theirId(FRIEND_NOW)];
  await theirsNow(STRANGER_NOW, () => ({ waiting: [AYESHA.id] }))();
  await theirsNow(FRIEND_NOW, () => ({ guests: [HIRA.id] }))();
  expect(await hangouts.page(seen)).toMatchObject({ status: 'on', where: expect.any(String) });
  later(2 * HOUR_MS);
  expect(await hangouts.page(asked)).toMatchObject({ status: 'over', button: 'over', place: null });
  expect(await hangouts.page(seen)).toBeNull();
  as(HIRA.id);
  expect(await hangouts.page(seen)).toMatchObject({ status: 'over', mine: 'going', place: null });
});

it('always has one of a friend that is on, however long the world has been there', async () => {
  for (let h = 0; h < 24; h += 1) {
    const near = (await hangouts.near())!;
    expect(near.hangouts.filter((one) => one.now)).toHaveLength(3);
    expect(near.hangouts[0]).toMatchObject({ now: true, status: 'on' });
    later(HOUR_MS);
  }
});

it('says that the check-in is over, and asks before one elsewhere ends the hangout', async () => {
  await checkIn.checkIn(FERN, 'here');
  later(2 * HOUR_MS);
  expect(await start()).toEqual({ ok: false, reason: 'not_here' });
  await checkIn.checkIn(FERN, 'again');
  expect(await start('mine', 'again')).toMatchObject({ ok: true });
  expect(await checkIn.checkIn('juniper', 'next')).toEqual({
    ok: false,
    reason: 'hangout_on',
    hangoutId: MINE,
  });
  expect(await checkIn.checkIn('juniper', 'next', { endHangout: true })).toMatchObject({
    ok: true,
    checkIn: { id: 'next', hangout: null },
  });
  expect((await hangouts.tab())?.ownNow).toBeNull();
});

it('gives nothing and does nothing without internet', async () => {
  const source = withConnection(simSource);
  await source.checkIn.checkIn(FERN, 'here');
  await setConnection('offline');
  await expect(source.hangouts.near()).rejects.toThrow();
  await expect(source.hangouts.tab()).rejects.toThrow();
  await expect(source.hangouts.page(theirId(FRIEND_NOW))).rejects.toThrow();
  await expect(
    source.hangouts.startNow({ id: 'mine', checkInId: 'here', ...first }),
  ).rejects.toThrow();
  await setConnection('online');
  expect((await source.hangouts.tab())?.ownNow).toBeNull();
});

it('has boards to stand on: one of their own, and one whose last place goes', async () => {
  await mineNow({ guests: [HIRA.id] }, FERN, false)();
  expect(await checkIn.mine()).toMatchObject({ id: HERE, share: false, hangout: { id: MINE_NOW } });
  expect(await hangouts.page(MINE_NOW)).toMatchObject({ coming: ['Hira'], where: 'Fernhouse' });
  await theirsNow(FRIEND_NOW, () => ({ people: 2, guests: [HIRA.id], lastPlaceGoes: true }))();
  expect(await hangouts.ask(theirId(FRIEND_NOW))).toEqual({ ok: false, reason: 'full' });
  expect(await hangouts.page(theirId(FRIEND_NOW))).toMatchObject({ button: 'full' });
});
