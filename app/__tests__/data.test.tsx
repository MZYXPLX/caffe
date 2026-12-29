// The data layer (D51, D63): the simulated world in dev and staging, and never in a production
// build.
import { renderHook, waitFor } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join, relative, sep } from 'path';

import { dataSource, useCounterInvite } from '../src/data';
import { HIRA_INVITE } from '../testing/world';

// The real getAppEnv, so this follows the whole path from the build's config to the data.
let mockExtra: { appEnv?: string } = {};
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      get extra() {
        return mockExtra;
      },
    },
  },
}));

beforeEach(() => {
  mockExtra = {};
});

describe('the simulated world', () => {
  it.each(['dev', 'staging'])('is read in %s builds', async (appEnv) => {
    mockExtra = { appEnv };
    const invite = await dataSource().counterInvite(HIRA_INVITE);
    expect(invite).toMatchObject({
      card: { cafe: { name: 'Grove Coffee', city: 'Lahore' }, slots: 6, punches: 1 },
      // 10 for the drink and 40 for a first visit.
      xpEarned: 50,
    });
  });

  it('knows nothing about an invite the counter did not send', async () => {
    mockExtra = { appEnv: 'staging' };
    expect(await dataSource().counterInvite('someone-else')).toBeNull();
  });

  // Anything that is not dev or staging counts as production.
  it.each(['prod', 'production', '', undefined])(
    'is never read when the environment is %p',
    async (appEnv) => {
      mockExtra = appEnv === undefined ? {} : { appEnv };
      const source = dataSource();
      expect(await source.counterInvite(HIRA_INVITE)).toBeNull();
      expect(await source.home()).toBeNull();
      expect(await source.explore()).toBeNull();
      expect(await source.rankedCafes({ kind: 'nearby' })).toBeNull();
      expect(await source.rankedCafes({ kind: 'city' })).toBeNull();
      expect(await source.searchCafes('Gulb')).toBeNull();
      expect(await source.tellMissingCafe('Fernhouse')).toMatchObject({ ok: false });
      expect(await source.cafePage('grove-coffee')).toBeNull();
      expect(await source.checkInPass('grove-coffee')).toBeNull();
      expect(await source.wallet()).toBeNull();
      expect(await source.walletCard('grove-coffee')).toBeNull();
    },
  );

  it('ranks and searches the invented cafés in staging (5a to 5c)', async () => {
    mockExtra = { appEnv: 'staging' };
    const list = await dataSource().rankedCafes({ kind: 'nearby' });
    expect(list).toMatchObject({ area: 'Gulberg III', city: 'Lahore' });
    expect(list?.cafes[0]?.name).toBe('Oakline');
    const found = await dataSource().searchCafes('Gulb');
    expect(found?.neighbourhoods.map((hood) => hood.name)).toEqual(['Gulberg III', 'Gulberg II']);
    expect(await dataSource().tellMissingCafe('Fernhouse', 'Gulberg')).toEqual({ ok: true });
    expect(await dataSource().tellMissingCafe(' ?! ')).toEqual({ ok: false, reason: 'name' });
    expect(await dataSource().tellMissingCafe('Fernhouse', 'a'.repeat(61))).toEqual({
      ok: false,
      reason: 'area',
    });
  });

  it('reaches screens as nothing in production', async () => {
    mockExtra = { appEnv: 'prod' };
    const hook = await renderHook(() => useCounterInvite(HIRA_INVITE));
    await waitFor(() => expect(hook.result.current).toEqual({ status: 'ready', data: null }));
  });

  it('reaches screens through the hook in staging', async () => {
    mockExtra = { appEnv: 'staging' };
    const hook = await renderHook(() => useCounterInvite(HIRA_INVITE));
    await waitFor(() => expect(hook.result.current).toMatchObject({ status: 'ready' }));
    expect(hook.result.current).toMatchObject({ data: { card: { punches: 1 } } });
  });

  it('keeps the invented data inside the data layer, so no screen can skip the check', () => {
    const src = join(__dirname, '..', 'src');
    const offenders = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !file.startsWith(`data${sep}`))
      .filter((file) =>
        /['"][^'"]*\/invented(\/[^'"]*)?['"]/.test(readFileSync(join(src, file), 'utf8')),
      )
      .map((file) => relative(src, join(src, file)));
    expect(offenders).toEqual([]);
  });
});
