// The copies on the phone (lib/savedReads, data/live/keptCopies): whose they are, when they go, and
// what the phone's keystore is asked to hold.
import * as SecureStore from 'expo-secure-store';

import { CITY_CAFES } from '../src/data/invented/explore';
import { liveSaved, MAP_COPY_CAFES } from '../src/data/live/keptCopies';
import type { CommunitiesTab, Explore, Home } from '../src/data/types';
import {
  clearSaved,
  forgetSavedForTests,
  LONGEST,
  readSaved,
  writeSaved,
} from '../src/lib/savedReads';
import * as session from '../src/lib/savedSession';

const AYESHA = 'ayesha';
let who: string | null;
beforeEach(() => {
  who = AYESHA;
  jest.spyOn(session, 'storedUserId').mockImplementation(async () => who);
});
afterEach(() => jest.restoreAllMocks());

const inStore = async (name: string) =>
  (await SecureStore.getItemAsync(`caffe.saved.${name}.n`)) !== null;

it('gives a copy only to the person it is of', async () => {
  await writeSaved('home', AYESHA, { name: 'Ayesha' });
  expect((await readSaved('home', AYESHA))?.data).toEqual({ name: 'Ayesha' });
  expect(await readSaved('home', 'bilal')).toBeNull();
  // The same from the keystore, on a new start.
  forgetSavedForTests();
  expect(await readSaved('home', 'bilal')).toBeNull();
  expect((await readSaved('home', AYESHA))?.data).toEqual({ name: 'Ayesha' });
});

it('removes every copy at sign-out, also those of the person page', async () => {
  const names = ['home', 'wallet', 'explore', 'communities', 'people', 'challenges'];
  names.push('ownPage', 'myPage', 'punchShares', 'mostVisited', 'tickets');
  for (const name of names) await writeSaved(name, AYESHA, { name });
  await writeSaved('cafe:grove', AYESHA, { name: 'Grove' });
  expect(await inStore('ownPage')).toBe(true);
  await clearSaved();
  for (const name of names) {
    expect([name, await inStore(name)]).toEqual([name, false]);
    expect(await readSaved(name, AYESHA)).toBeNull();
  }
  expect(await readSaved('cafe:grove', AYESHA)).toBeNull();
});

it('keeps the first cafés of a big city, so that the map still opens with a copy', async () => {
  const cafes = Array.from({ length: 3000 }, (_, i) => ({
    ...CITY_CAFES[0]!,
    id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
    name: `A café with quite a long name ${i}`,
    walkMinutes: 3000 - i,
    activity: { checkInsLastHour: 0, popular: false, daysSinceJoined: null, cafesInArea: 100 },
  }));
  const map = {
    area: 'Gulberg III',
    city: 'Lahore',
    position: { lat: 31.5, lon: 74.3 },
    clock: 600,
    events: [],
  };
  await liveSaved.write('explore', { ...map, cafes }, (await liveSaved.ticket())!);
  expect(await inStore('explore')).toBe(true);
  forgetSavedForTests();
  const copy = (await liveSaved.read('explore'))!.data as Explore;
  expect(copy.cafes.map((c) => c.walkMinutes)).toEqual(
    Array.from({ length: MAP_COPY_CAFES }, (_, i) => i + 1),
  );
});

it('does not keep an answer asked for before a sign-out, or by someone else', async () => {
  const before = (await liveSaved.ticket())!;
  await clearSaved();
  await liveSaved.write('wallet', { cards: [] }, before);
  expect(await liveSaved.read('wallet')).toBeNull();

  const hers = (await liveSaved.ticket())!;
  who = 'bilal';
  await liveSaved.write('wallet', { cards: [] }, hers);
  expect(await liveSaved.read('wallet')).toBeNull();
  who = null;
  expect(await liveSaved.ticket()).toBeNull();
});

it('keeps pages by id in memory only, the last ones opened', async () => {
  for (let n = 0; n < 25; n++) await writeSaved(`cafe:${n}`, AYESHA, { n });
  expect(await readSaved('cafe:0', AYESHA)).toBeNull();
  expect((await readSaved('cafe:24', AYESHA))?.data).toEqual({ n: 24 });
  expect(jest.mocked(SecureStore.setItemAsync).mock.calls.flat().join()).not.toContain('cafe:');
});

it('leaves what is too long for the keystore in memory', async () => {
  const long = { text: 'x'.repeat(LONGEST) };
  await writeSaved('explore', AYESHA, long);
  expect(await inStore('explore')).toBe(false);
  expect((await readSaved('explore', AYESHA))?.data).toEqual(long);
});

describe('what time alone changes in a copy', () => {
  const HOUR = 60 * 60_000;
  // Noon in Lahore.
  const NOON = Date.parse('2026-12-10T07:00:00Z');
  const at = (ms: number) => jest.spyOn(Date, 'now').mockReturnValue(ms);
  const keepAt = async (name: string, data: unknown, ms: number) => {
    at(ms);
    await writeSaved(name, AYESHA, data);
  };
  const readAt = async <T>(name: string, ms: number) => {
    jest.useFakeTimers({ now: ms, doNotFake: ['setTimeout', 'nextTick', 'setImmediate'] });
    try {
      return (await liveSaved.read(name))!.data as T;
    } finally {
      jest.useRealTimers();
    }
  };

  it('moves the map to today, without the events that are over', async () => {
    const event = (id: string, day: number, ends: number) => ({ id, day, starts: ends - 60, ends });
    const events = [event('today', 0, 840), event('evening', 0, 1320), event('tomorrow', 1, 600)];
    await keepAt('explore', { clock: 720, cafes: [], events }, NOON);
    const later = await readAt<Explore>('explore', NOON + 3 * HOUR);
    expect(later.clock).toBe(900);
    expect(later.events.map((e) => [e.id, e.day])).toEqual([
      ['evening', 0],
      ['tomorrow', 1],
    ]);
    const nextDay = await readAt<Explore>('explore', NOON + 20 * HOUR);
    expect(nextDay.events.map((e) => [e.id, e.day])).toEqual([['tomorrow', 0]]);
  });

  it('leaves out an event that is over from Home and the communities', async () => {
    const next = {
      startsAt: new Date(NOON).toISOString(),
      endsAt: new Date(NOON + HOUR).toISOString(),
    };
    await keepAt('home', { event: next }, NOON - HOUR);
    const community = { id: 'c' };
    await keepAt(
      'communities',
      { top: next, week: [], mine: [{ community, next }], discover: [] },
      NOON - HOUR,
    );
    expect((await readAt<Home>('home', NOON + HOUR - 1)).event).toEqual(next);
    expect((await readAt<Home>('home', NOON + HOUR)).event).toBeNull();
    const tab = await readAt<CommunitiesTab>('communities', NOON + HOUR);
    expect([tab.top, tab.week, tab.mine[0]!.next]).toEqual([null, [], null]);
  });
});

it('removes at sign-out what an earlier version of the app kept', async () => {
  await writeSaved('board', AYESHA, { name: 'board' });
  expect(await inStore('board')).toBe(true);
  await clearSaved();
  expect(await inStore('board')).toBe(false);
});
