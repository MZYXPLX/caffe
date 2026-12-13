import {
  checkServer,
  getSupabase,
  readSupabaseConfig,
  type CafeStatus,
  type DeviceRow,
} from '../src/lib/supabase';

const URL_VAR = 'EXPO_PUBLIC_SUPABASE_URL';
const KEY_VAR = 'EXPO_PUBLIC_SUPABASE_ANON_KEY';

describe('Supabase client module', () => {
  const saved = { url: process.env[URL_VAR], key: process.env[KEY_VAR] };
  const originalFetch = global.fetch;

  afterEach(() => {
    setConfig(saved.url, saved.key);
    global.fetch = originalFetch;
  });

  function setConfig(url?: string, key?: string) {
    if (url === undefined) delete process.env[URL_VAR];
    else process.env[URL_VAR] = url;
    if (key === undefined) delete process.env[KEY_VAR];
    else process.env[KEY_VAR] = key;
  }

  it('names the missing variables in a clear error', () => {
    setConfig(undefined, undefined);
    expect(() => readSupabaseConfig()).toThrow(
      /EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY missing/,
    );
    expect(() => getSupabase()).toThrow(/Supabase is not configured/);
  });

  it('never starts its own refresh timer (AuthProvider owns it)', () => {
    setConfig('https://example.supabase.co', 'test-key');
    const auth = getSupabase().auth as unknown as {
      autoRefreshToken: boolean;
      autoRefreshTicker: unknown;
    };
    expect(auth.autoRefreshToken).toBe(false);
    expect(auth.autoRefreshTicker ?? null).toBeNull();
  });

  it('reads the url and key when both are set', () => {
    setConfig('https://example.supabase.co', 'test-key');
    expect(readSupabaseConfig()).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'test-key',
    });
  });

  it('reports unconfigured without making a request', async () => {
    setConfig(undefined, 'test-key');
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    await expect(checkServer()).resolves.toBe('unconfigured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the auth health check and reports reachable', async () => {
    setConfig('https://example.supabase.co', 'test-key');
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock;
    await expect(checkServer()).resolves.toBe('reachable');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/health',
      expect.objectContaining({ headers: { apikey: 'test-key' } }),
    );
  });

  it('reports unreachable on an error status or a network failure', async () => {
    setConfig('https://example.supabase.co', 'test-key');
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    await expect(checkServer()).resolves.toBe('unreachable');
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(checkServer()).resolves.toBe('unreachable');
  });
});

describe('Typed Supabase client', () => {
  it('builds queries against the generated database types', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-key';
    const live: CafeStatus = 'live';
    const query = getSupabase().from('cafes').select('id, name, area, status').eq('status', live);
    expect(query).toBeDefined();
    // @ts-expect-error: tables that do not exist are a type error.
    expect(getSupabase().from('not_a_table')).toBeDefined();
    // The device secret is not a column of any table the app can see.
    const deviceHasSecret: 'totp_secret' extends keyof DeviceRow ? true : false = false;
    expect(deviceHasSecret).toBe(false);
  });
});
