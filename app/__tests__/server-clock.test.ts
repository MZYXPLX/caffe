// A phone whose clock is wrong: the code on "Show my card" is made from the server's time, once the app has
// heard it.
import { renderHook } from '@testing-library/react-native';

import { windowAt } from '../src/lib/checkIn';
import { codeNow, forgetServerTimeForTests, hearServerTime } from '../src/lib/serverClock';
import { usePassWindow } from '../src/lib/usePassWindow';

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
  expect(codeNow()).toBe(NOW);
  hearServerTime(header(NOW + 2_000), NOW - 200, NOW);
  expect(codeNow()).toBe(NOW);
});

it('goes by the phone again once its clock was put right', () => {
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW);
  expect(codeNow()).toBeGreaterThan(NOW + 9 * MINUTE);
  hearServerTime(header(NOW), NOW - 200, NOW);
  expect(codeNow()).toBe(NOW);
});

it.each([
  ['behind', 10 * MINUTE],
  ['ahead', -60 * MINUTE],
])('goes by the phone at once when one that was %s is put right, without internet', (_, off) => {
  hearServerTime(header(NOW + off), NOW - 200, NOW);
  jest.advanceTimersByTime(MINUTE);
  jest.setSystemTime(NOW + off + MINUTE);
  expect(codeNow()).toBe(NOW + off + MINUTE);
  jest.advanceTimersByTime(MINUTE);
  expect(codeNow()).toBe(NOW + off + 2 * MINUTE);
});

it('still knows the time after the phone slept', () => {
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 200, NOW);
  const known = codeNow() - NOW;
  // Its clock went on for an hour and the steady one did not.
  jest.setSystemTime(NOW + 60 * MINUTE);
  expect(codeNow()).toBe(NOW + 60 * MINUTE + known);
});

it('learns nothing from an answer without a time, or a slow one', () => {
  hearServerTime(null, NOW - 200, NOW);
  hearServerTime('soon', NOW - 200, NOW);
  hearServerTime(header(NOW + 10 * MINUTE), NOW - 20_000, NOW);
  expect(codeNow()).toBe(NOW);
});
