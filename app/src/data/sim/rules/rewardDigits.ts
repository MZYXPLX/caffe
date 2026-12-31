// The 4 digits of a reward (10.5), as the server gives and takes them: my_reward_digits and staff_scan_digits
// (supabase/migrations/20270128120000_reward_digits.sql). They redeem nothing: they lead to the pass of the
// phone that shows them, and the counter goes on with it as after a scan.
import type { RewardDigits } from '../../types';
import { WINDOW_MS, windowOf } from '../time';
import type { CounterPart, JsonObject, SimRewardDigits, World } from '../types';
import { liveShift } from './counter';
import { brandOfCafe, passPayload, readyRewardsOf, staffScan } from './loyalty';

const GOOD_MS = 2 * 60_000;
/** They make way for new ones in their last 30 seconds, and still work. */
const LAST_MS = 30_000;
/** Ended digits are given to nobody else for this long. */
const REST_MS = 10 * 60_000;
export const MAX_DIGIT_TRIES = 10;
const TRIES_MS = 15 * 60_000;

type Given = { patch: { counter: CounterPart } | null; result: RewardDigits | null };

const seconds = (ms: number) => Math.floor(ms / 1000);
const shown = (row: SimRewardDigits, now: number): RewardDigits => ({
  digits: row.digits,
  goodFor: seconds(Date.parse(row.expiresAt) - now),
  askAgainIn: seconds(Date.parse(row.expiresAt) - LAST_MS - now),
});

const anyDigits = () => String(Math.floor(Math.random() * 10_000) % 10_000).padStart(4, '0');

/** The digits to show now for a ready reward of the person on this phone. `pick` is for the boards. */
export function giveDigits(
  world: World,
  { userId, deviceId }: { userId: string; deviceId: string },
  rewardId: string,
  now: number,
  pick: () => string = anyDigits,
): Given {
  const reward = world.loyalty.rewards.find((r) => r.id === rewardId && r.userId === userId);
  const device = world.auth.devices.find((d) => d.id === deviceId && d.revokedAt === null);
  const ready =
    reward &&
    device &&
    readyRewardsOf(world.loyalty, userId, reward.brandId, now).some((r) => r.id === rewardId);
  if (!ready) return { patch: null, result: null };
  const rows = (world.counter.digits ?? []).filter((d) => Date.parse(d.expiresAt) > now - REST_MS);
  const mine = rows.find(
    (d) =>
      d.rewardId === rewardId && d.deviceId === deviceId && Date.parse(d.expiresAt) > now + LAST_MS,
  );
  if (mine) return { patch: null, result: shown(mine, now) };
  const taken = new Set(rows.filter((d) => d.brandId === reward.brandId).map((d) => d.digits));
  let digits = pick();
  while (taken.has(digits)) digits = anyDigits();
  const row: SimRewardDigits = {
    brandId: reward.brandId,
    digits,
    rewardId,
    deviceId,
    expiresAt: new Date(now + GOOD_MS).toISOString(),
  };
  return {
    patch: { counter: { ...world.counter, digits: [...rows, row] } },
    result: shown(row, now),
  };
}

/** Digits typed at the counter: what a scan of that phone says, with its pass and the reward they open. */
export function staffScanDigits(
  world: World,
  token: string,
  typed: string,
  now: number,
): { patch: { counter: CounterPart } | null; result: JsonObject } {
  const { counter, loyalty, auth } = world;
  const shift = liveShift(counter, token, now);
  const tries = (counter.digitTries ?? []).filter((t) => Date.parse(t.at) > now - TRIES_MS);
  const here = tries.filter((t) => t.counterDeviceId === shift.counterDeviceId);
  const tenth = here[here.length - MAX_DIGIT_TRIES];
  if (tenth) {
    const left = Date.parse(tenth.at) + TRIES_MS - now;
    return { patch: null, result: { status: 'wait', try_again_in: Math.ceil(left / 1000) } };
  }
  const brand = brandOfCafe(shift.cafeId);
  const row = (counter.digits ?? []).find(
    (d) => d.brandId === brand.id && d.digits === typed && Date.parse(d.expiresAt) > now,
  );
  const reward = row && loyalty.rewards.find((r) => r.id === row.rewardId);
  const device =
    row &&
    auth.devices.find(
      (d) => d.id === row.deviceId && d.revokedAt === null && d.userId === reward?.userId,
    );
  const ready =
    reward &&
    readyRewardsOf(loyalty, reward.userId, reward.brandId, now).some((r) => r.id === reward.id);
  if (!reward || !device || !ready) {
    const now1 = { counterDeviceId: shift.counterDeviceId, at: new Date(now).toISOString() };
    return {
      patch: { counter: { ...counter, digitTries: [...tries, now1] } },
      result: { status: 'wrong_digits' },
    };
  }
  // The order that filled the card may have used this window up seconds ago. The next one is good already.
  const used = loyalty.visits.some(
    (v) => v.userId === reward.userId && v.codeWindow === windowOf(now),
  );
  const payload = passPayload(device, windowOf(used ? now + WINDOW_MS : now));
  const people = { accounts: auth.accounts, devices: auth.devices };
  const result = staffScan(loyalty, people, shift, payload, now);
  return { patch: null, result: { ...result, payload, reward_id: reward.id } };
}
