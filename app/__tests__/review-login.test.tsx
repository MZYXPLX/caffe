// The login of the people who review the app (docs/contracts/sign-in.md, "The hidden test login"): where it places
// them, and that they can try the counter on their one phone. What the review database holds is in
// supabase/review/load.sql, and what the reviewers do with it in supabase/tests/330.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import * as PhoneNotifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { ReactNode } from 'react';

import {
  phonePosition,
  positionIfAllowed,
  REVIEW_PLACE,
  turnOnLocation,
} from '../src/data/location';
import { CHECK_IN_RADIUS_METRES } from '../src/data/types/wallet';
import { getAppEnv } from '../src/lib/appEnv';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { distanceMetres } from '../src/lib/cafe';
import { getCounterConfig } from '../src/lib/counter';
import { CounterProvider, useCounter } from '../src/lib/counterMode';
import { syncPush } from '../src/lib/push';
import { forgetReviewServer, onReviewServer } from '../src/lib/reviewServer';
import { reloadApp } from '../src/lib/updates';
import { fakeSession, fakeSupabase } from '../testing/fakeSupabase';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'prod') }));
// As once pushes work: the review login has none even then.
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  PUSHES_WORK: true,
}));
jest.mock('../src/lib/updates', () => ({ reloadApp: jest.fn(async () => {}) }));

const load = readFileSync(join(__dirname, '../../supabase/review/load.sql'), 'utf8');
const granted = { status: 'granted', granted: true } as never;
const refused = { status: 'denied', granted: false } as never;

const signedInOnReview = (yes: boolean) => {
  if (yes) SecureStore.setItem('caffe.review', 'yes');
  forgetReviewServer();
};

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  jest.mocked(getAppEnv).mockReturnValue('prod');
  process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL = 'https://review.example.co';
  process.env.EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY = 'public';
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(granted);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: { latitude: 37.33, longitude: -122.01 },
  } as never);
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY;
  forgetReviewServer();
});

describe('where the reviewer is', () => {
  const there = { lat: 37.33, lon: -122.01 };

  it('is beside the invented cafés, on the review database only', async () => {
    signedInOnReview(true);
    expect(await positionIfAllowed()).toEqual(REVIEW_PLACE);
    expect(await phonePosition()).toEqual(REVIEW_PLACE);
    expect(await turnOnLocation()).toEqual(REVIEW_PLACE);
  });

  it('is where the phone is for everybody else, in the same build and in any other', async () => {
    signedInOnReview(false);
    expect(await positionIfAllowed()).toEqual(there);
    // What the phone remembers counts in a production build alone.
    jest.mocked(getAppEnv).mockReturnValue('staging');
    signedInOnReview(true);
    expect(await positionIfAllowed()).toEqual(there);
    // And not without a review database.
    jest.mocked(getAppEnv).mockReturnValue('prod');
    delete process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL;
    signedInOnReview(true);
    expect(await positionIfAllowed()).toEqual(there);
  });

  it('is nowhere while location is not allowed: the question is the phone’s own', async () => {
    signedInOnReview(true);
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(refused);
    expect(await positionIfAllowed()).toBeNull();
  });

  it('is within reach of “Check in” at cafés of the review database', () => {
    const cafes = [...load.matchAll(/\((\d+), '([^']+)', '[^']+', (3\d\.\d+), (7\d\.\d+), /g)].map(
      ([, , name, lat, lon]) => ({ name, lat: Number(lat), lon: Number(lon) }),
    );
    expect(cafes).toHaveLength(14);
    const near = cafes.filter(
      (cafe) => distanceMetres(REVIEW_PLACE, cafe) < CHECK_IN_RADIUS_METRES,
    );
    expect(near.map((cafe) => cafe.name)).toEqual(['Grove Coffee', 'Juniper', 'Paper Lane']);
  });
});

it('gives the review database no address for pushes', async () => {
  signedInOnReview(true);
  await syncPush(fakeSupabase({ session: fakeSession('') }).client);
  expect(PhoneNotifications.getPermissionsAsync).not.toHaveBeenCalled();
  signedInOnReview(false);
});

describe('the counter on the reviewer’s one phone', () => {
  const COUNTER = {
    status: 'ok',
    counter_device_id: 'd1',
    counter_secret: 's1',
    cafe_name: 'Ferrow',
  };

  async function start() {
    const fake = fakeSupabase({
      session: fakeSession(''),
      rpcs: { use_counter_code: () => ({ data: COUNTER }) },
    });
    const hook = await renderHook(() => ({ auth: useAuth(), counter: useCounter() }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <AuthProvider client={fake.client}>
          <CounterProvider>{children}</CounterProvider>
        </AuthProvider>
      ),
    });
    await waitFor(() => expect(hook.result.current.auth.status).toBe('signedIn'));
    await waitFor(() => expect(hook.result.current.counter.mode).toBe('off'));
    return hook;
  }

  it('stays on the review database, and turning it off goes back to production', async () => {
    signedInOnReview(true);
    const { result } = await start();
    await act(async () => {
      expect(await result.current.counter.setUp('K7P48QMX')).toEqual({ ok: true });
    });
    expect(result.current.counter.mode).toBe('on');
    expect(result.current.auth.status).toBe('signedOut');
    expect(reloadApp).not.toHaveBeenCalled();
    expect((await getCounterConfig())?.cafeName).toBe('Ferrow');
    forgetReviewServer();
    expect(onReviewServer()).toBe(true);

    await act(() => result.current.counter.leave());
    expect(reloadApp).toHaveBeenCalledTimes(1);
    expect(await getCounterConfig()).toBeNull();
    forgetReviewServer();
    expect(onReviewServer()).toBe(false);
  });

  it('starts nothing again on a real café’s phone', async () => {
    signedInOnReview(false);
    const { result } = await start();
    await act(async () => {
      await result.current.counter.setUp('K7P48QMX');
    });
    await act(() => result.current.counter.leave());
    expect(result.current.counter.mode).toBe('off');
    expect(reloadApp).not.toHaveBeenCalled();
  });
});
