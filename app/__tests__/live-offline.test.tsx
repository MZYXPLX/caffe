// The check-in code on real data with every network call failing: the auth client and the reads are
// the real ones, and the phone was signed in earlier. From Home, the map, a card and with no café in
// mind, on a cold start, with a session that is still good and one past its hour.
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { forgetPositionForTests, liveSource, PASS_WAIT_MS } from '../src/data/live/source';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { isOnline, onBackOnline, SETTLE_MS } from '../src/lib/connection';
import { clearStoredDevice, useAccountMoved } from '../src/lib/device';
import { writeSaved } from '../src/lib/savedReads';
import { getSecureItem, secureSessionStorage, setSecureItem } from '../src/lib/secureStorage';
import { getSupabase } from '../src/lib/supabase';
import { passCode } from '../src/lib/totp';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
const { __setNetwork } = jest.requireMock('expo-network');

const USER = '11111111-1111-4111-8111-111111111111';
const CAFE = '22222222-2222-4222-8222-222222222222';
const OTHER = '66666666-6666-4666-8666-666666666666';
const DEVICE = '55555555-5555-4555-8555-555555555555';
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const cafe = { id: CAFE, name: 'Grove Coffee', shortName: 'Grove', area: 'Gulberg III' };
const wallet = {
  cards: [
    {
      brand: { id: 'b', name: 'Grove Coffee', cafes: [cafe] },
      punches: 4,
      slots: 6,
      rewards: [{ id: 'r-1', expiresAt: '2099-01-01T00:00:00Z' }],
    },
  ],
};
const session = (seconds: number) => ({
  access_token: 'access',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + seconds,
  user: { id: USER, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
});

const realFetch = global.fetch;
let calls: number;
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** Signed in earlier, the app opened before, and now a start. */
async function phone({ expiresIn = 3600, saved = true } = {}) {
  await secureSessionStorage.setItem('sb-localhost-auth-token', JSON.stringify(session(expiresIn)));
  await setSecureItem('caffe.device', JSON.stringify({ id: DEVICE, userId: USER }));
  await setSecureItem('caffe.device.secret', SECRET);
  if (!saved) return;
  await writeSaved('wallet', USER, wallet);
  await writeSaved('home', USER, { customer: { firstName: 'Ayesha' }, nearby: null });
  await writeSaved('explore', USER, { cafes: [{ ...cafe, id: OTHER, name: 'Juniper' }] });
}

beforeEach(() => {
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  calls = 0;
  global.fetch = jest.fn(async () => {
    calls += 1;
    throw new TypeError('Network request failed');
  }) as never;
  forgetPositionForTests();
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

async function answered<T>(asked: Promise<T>, within: number): Promise<T | 'waiting'> {
  let result: T | 'waiting' = 'waiting';
  asked.then(
    (value) => (result = value),
    () => {},
  );
  await wait(within);
  return result;
}

describe.each([
  ['a good session, the phone knows it is offline', 3600, true],
  ['a session past its hour, the phone knows it is offline', -60, true],
  ['a good session, joined to a network with nothing behind it', 3600, false],
  ['a session past its hour, on a network with nothing behind it', -60, false],
])('%s', (_name, expiresIn, known) => {
  beforeEach(async () => {
    await phone({ expiresIn });
    if (known) __setNetwork({ isConnected: false, isInternetReachable: false });
  });
  const within = known ? 0 : PASS_WAIT_MS;

  it.each([
    ['a card, Home and its café page', CAFE, 'Grove Coffee', 4],
    ['the map, at a café with no card', OTHER, 'Juniper', null],
    ['Show my card', '', undefined, null],
  ])('shows the code from %s', async (_from, id, name, punches) => {
    const pass = await answered(liveSource.checkInPass(id), within);
    if (!pass || pass === 'waiting') throw new Error('No code');
    expect(pass.codeFor(59_000_000)).toBe(`caffe1:${DEVICE}:${passCode(SECRET, 59_000_000)}`);
    expect(pass.cafe?.name).toBe(name);
    expect(pass.card?.punches ?? null).toBe(punches);
    expect(pass.customerName).toBe('Ayesha');
    if (known) expect(calls).toBe(0);
  });

  it('offers it on the card, and shows the code of a reward', async () => {
    expect(await answered(liveSource.cardCheckIn(CAFE), within)).toMatchObject({ id: CAFE });
    const redeem = await answered(liveSource.redeemPass(CAFE, 'r-1'), within);
    expect(redeem).toMatchObject({ reward: { id: 'r-1' } });
  });

  it('knows on a cold start who is signed in', async () => {
    const { result, unmount } = await renderHook(() => useAuth(), {
      wrapper: ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>,
    });
    await wait(known ? 0 : 1000);
    expect(result.current).toMatchObject({ status: 'signedIn', userId: USER });
    await wait(40_000);
    expect(result.current.status).toBe('signedIn');
    await unmount();
  });
});

it('shows the code with nothing saved but the phone itself', async () => {
  await phone({ saved: false });
  __setNetwork({ isConnected: false });
  const pass = await answered(liveSource.checkInPass(CAFE), 0);
  expect(pass).toMatchObject({ cafe: null, card: null, customerName: 'Commotion member' });
});

it('shows nobody a code on a phone that signed out, or that is someone else’s', async () => {
  __setNetwork({ isConnected: false });
  await expect(liveSource.checkInPass(CAFE)).rejects.toThrow('No internet');
  await phone();
  await setSecureItem('caffe.device', JSON.stringify({ id: DEVICE, userId: OTHER }));
  await expect(liveSource.checkInPass(CAFE)).rejects.toThrow('No internet');
});

describe('once the account is used on another phone', () => {
  const asked: string[] = [];
  /** The server knows that another phone has taken over; its answers take this long. */
  function server(ms = 0) {
    asked.length = 0;
    global.fetch = jest.fn(async (url: string) => {
      const name = String(url).split('?')[0]!.split('/v1/')[1]!;
      asked.push(name);
      await new Promise((resolve) => setTimeout(resolve, ms));
      const body = name === 'devices' ? '[{"revoked_at":"2026-12-20T09:00:00Z"}]' : '[]';
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () => body,
        json: async () => JSON.parse(body),
      };
    }) as never;
  }
  const saysMoved = async () => (await renderHook(useAccountMoved)).result.current;

  beforeEach(async () => {
    await clearStoredDevice();
    await phone();
  });
  afterEach(() => clearStoredDevice());

  it('gives no code online, says so, and does not register this phone again', async () => {
    server();
    expect(await answered(liveSource.checkInPass(''), 0)).toBeNull();
    expect(await saysMoved()).toBe(true);
    expect(asked).toEqual(['devices']);
  });

  it('still shows the code offline while this phone has not heard', async () => {
    __setNetwork({ isConnected: false });
    expect(await answered(liveSource.checkInPass(CAFE), 0)).toMatchObject({
      customerName: 'Ayesha',
    });
    expect(await answered(liveSource.redeemPass(CAFE, 'r-1'), 0)).toMatchObject({
      reward: { id: 'r-1' },
    });
    expect(await saysMoved()).toBe(false);
  });

  it('gives no code offline once this phone has heard, also after it was closed', async () => {
    server();
    await answered(liveSource.checkInPass(''), 0);
    __setNetwork({ isConnected: false });
    await expect(liveSource.checkInPass(CAFE)).rejects.toThrow('No internet');
    await expect(liveSource.redeemPass(CAFE, 'r-1')).rejects.toThrow('No internet');

    // Closed and opened again: only what is in the phone's own storage is left.
    const kept = (await getSecureItem('caffe.device'))!;
    await clearStoredDevice();
    await phone();
    await setSecureItem('caffe.device', kept);
    expect(await saysMoved()).toBe(false);
    await expect(liveSource.checkInPass(CAFE)).rejects.toThrow('No internet');
    expect(await saysMoved()).toBe(true);
  });

  it('takes the code away when a slow answer says so after it showed', async () => {
    server(PASS_WAIT_MS * 2);
    const { result } = await renderHook(useAccountMoved);
    expect(await answered(liveSource.checkInPass(''), PASS_WAIT_MS)).toMatchObject({
      customerName: 'Ayesha',
    });
    expect(result.current).toBe(false);
    await wait(PASS_WAIT_MS);
    expect(result.current).toBe(true);
  });
});

it('reads its own copies only, and forgets them on signing out', async () => {
  await phone();
  expect(await liveSource.saved!.read('wallet')).toMatchObject({ data: wallet });
  expect(await liveSource.saved!.read(`card:${CAFE}`)).toMatchObject({ data: { punches: 4 } });
  await writeSaved('home', OTHER, { customer: { firstName: 'Bilal' } });
  expect(await liveSource.saved!.read('home')).toBeNull();
  await clearStoredDevice();
  expect(await liveSource.saved!.read('wallet')).toBeNull();
});

it('refuses a change at once, with no request', async () => {
  await phone();
  __setNetwork({ isConnected: false });
  expect(await liveSource.communities.join(CAFE)).toEqual({ ok: false, reason: 'not_saved' });
  const review = { stars: 4, parts: {}, tags: [], text: '' };
  expect(await liveSource.reviews.postReview(CAFE, review)).toMatchObject({ ok: false });
  expect(await getSupabase().rpc('staff_scan', {} as never)).toMatchObject({ data: null });
  expect(calls).toBe(0);
});

it('says it is back once, after the connection has held', async () => {
  const back = jest.fn();
  const stop = onBackOnline(back);
  for (let i = 0; i < 5; i++) {
    __setNetwork({ isConnected: false });
    __setNetwork({ isConnected: true, isInternetReachable: false });
    __setNetwork({ isConnected: true });
    await wait(SETTLE_MS / 2);
  }
  expect(back).not.toHaveBeenCalled();
  expect(isOnline()).toBe(false);
  await wait(SETTLE_MS);
  expect(back).toHaveBeenCalledTimes(1);
  expect(isOnline()).toBe(true);
  stop();
});

describe('the digits of a reward to read out', () => {
  const REWARD = '77777777-7777-4777-8777-777777777777';
  const server = (body: object) => {
    const sent: { url: string; body: unknown }[] = [];
    global.fetch = jest.fn(async (url: unknown, init?: { body?: string }) => {
      sent.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as never;
    return sent;
  };

  it('come from the server, for this phone', async () => {
    await phone();
    const sent = server({ status: 'ok', digits: '4821', good_for: 120, ask_again_in: 90 });
    expect(await answered(liveSource.rewardDigits(REWARD), 0)).toEqual({
      digits: '4821',
      goodFor: 120,
      askAgainIn: 90,
    });
    expect(sent.find(({ url }) => url.endsWith('/rpc/my_reward_digits'))?.body).toEqual({
      p_reward_id: REWARD,
      p_device_id: DEVICE,
    });
  });

  it('are none where the server gives none, and for a reward that is no reward', async () => {
    await phone();
    server({ status: 'none' });
    expect(await answered(liveSource.rewardDigits(REWARD), 0)).toBeNull();
    expect(await answered(liveSource.rewardDigits('r-1'), 0)).toBeNull();
  });
});
