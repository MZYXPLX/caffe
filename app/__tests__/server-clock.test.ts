// A phone whose clock is wrong: the code on "Show my card" is made from the server's time, once the app has
// heard it, and so is every word on a screen about what is on, over or soon.
import { act, renderHook } from '@testing-library/react-native';

import { tonightWord } from '../src/components/home/First';
import { dataNow } from '../src/data';
import { holdTimeOf } from '../src/data/live/eventPrice';
import { useTimeAt } from '../src/data/useTimeAt';
import { windowAt } from '../src/lib/checkIn';
import { readSaved, writeSaved } from '../src/lib/savedReads';
import {
  forgetServerTimeForTests,
  hearServerTime,
  timeNow,
  watchTimeMoved,
} from '../src/lib/serverClock';
import { useTimeLeft } from '../src/lib/timeLeft';
import { usePassWindow } from '../src/lib/usePassWindow';

// The app as people have it: it reads the server.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));

const MINUTE = 60_000;
const NOW = Date.UTC(2027, 0, 5, 9, 0, 10);
const header = (ms: number) => new Date(ms).toUTCString();

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  forgetServerTimeForTests();
});
afterEach(() => {
  forgetServerTimeForTests();
  jest.useRealTimers();
});

it.each([
  ['ten minutes behind', 10 * MINUTE],
  ['an hour ahead', -60 * MINUTE],
])('gives the code of the right half minute on a phone that is %s', async (_, off) => {
  hearServerTime(header(NOW + off), NOW - 200, NOW);
  const { result, unmount } = await renderHook(() => usePassWindow());
  expect(result.current.window).toBe(windowAt(NOW + off));
  await unmount();
});

it('goes by the phone when it is right, and until it has heard', () => {
  expect(timeNow()).toBe(NOW);
  hearServerTime(header(NOW + 2_000), NOW - 200, NOW);
  expect(timeNow()).toBe(NOW);
});

it('goes by the phone again once its clock was put right', () => {
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW);
  expect(timeNow()).toBeGreaterThan(NOW + 9 * MINUTE);
  hearServerTime(header(NOW), NOW - 200, NOW);
  expect(timeNow()).toBe(NOW);
});

it.each([
  ['behind', 10 * MINUTE],
  ['ahead', -60 * MINUTE],
])('goes by the phone at once when one that was %s is put right, without internet', (_, off) => {
  hearServerTime(header(NOW + off), NOW - 200, NOW);
  jest.advanceTimersByTime(MINUTE);
  jest.setSystemTime(NOW + off + MINUTE);
  expect(timeNow()).toBe(NOW + off + MINUTE);
  jest.advanceTimersByTime(MINUTE);
  expect(timeNow()).toBe(NOW + off + 2 * MINUTE);
});

it('still knows the time after the phone slept', () => {
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW);
  const known = timeNow() - NOW;
  // Its clock went on for an hour and the steady one did not.
  jest.setSystemTime(NOW + 60 * MINUTE);
  expect(timeNow()).toBe(NOW + 60 * MINUTE + known);
});

it('learns nothing from an answer without a time, or a slow one', () => {
  hearServerTime(null, NOW - 200, NOW);
  hearServerTime('soon', NOW - 200, NOW);
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 20_000, NOW);
  expect(timeNow()).toBe(NOW);
});

describe('what a screen says is on, over or soon', () => {
  const iso = (ms: number) => new Date(ms).toISOString();

  it('goes by the phone until the app has heard, and by the server from then on', () => {
    // An hour ahead: by this phone an event of 1:30 pm began long ago, and it is 1 pm.
    const event = { startsAt: iso(NOW - 30 * MINUTE) };
    expect(tonightWord(event, dataNow())).toBe('on now');
    hearServerTime(header(NOW - 60 * MINUTE), NOW - 200, NOW);
    expect(tonightWord(event, dataNow())).toBe('today');
  });

  it('ends a hangout on time, at once when the app hears that its phone is behind', async () => {
    const end = NOW + 5 * MINUTE;
    const { result, unmount } = await renderHook(() => useTimeAt([end]) >= end);
    expect(result.current).toBe(false);
    await act(async () => hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW));
    expect(result.current).toBe(true);
    await unmount();
  });

  it('wakes a screen only when the time moved, not with every answer', () => {
    const heard = jest.fn();
    const stop = watchTimeMoved(heard);
    hearServerTime(header(NOW), NOW - 200, NOW);
    hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW);
    hearServerTime(header(NOW + 10 * MINUTE + 1_000), NOW - 200, NOW);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    hearServerTime(header(NOW), NOW - 200, NOW);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('counts a held place down to the right moment, also when the phone is put right meanwhile', async () => {
    const real = NOW + 60 * MINUTE;
    hearServerTime(header(real), NOW - 200, NOW);
    const { deadline } = holdTimeOf({ until: iso(real + 10 * MINUTE), now: iso(real) });
    const { result, unmount } = await renderHook(() => useTimeLeft(deadline));
    expect(Math.round(result.current! / MINUTE)).toBe(10);
    jest.setSystemTime(real);
    await act(async () => jest.advanceTimersByTimeAsync(MINUTE));
    expect(Math.round(result.current! / MINUTE)).toBe(9);
    await unmount();
  });

  it('keeps the age of a saved copy by the same clock', async () => {
    hearServerTime(header(NOW - 60 * MINUTE), NOW - 200, NOW);
    void writeSaved('home:clock', 'ayesha', {});
    const kept = await readSaved('home:clock', 'ayesha');
    expect(Math.abs(kept!.at - dataNow().getTime())).toBeLessThan(MINUTE);
  });
});
