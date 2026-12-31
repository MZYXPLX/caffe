// Crash reports are off until app.config.ts has an address, stay off in tests, local runs and the
// flows, and never keep the app from starting. Sentry itself is a stand-in here; what really leaves
// the phone is in crash-reports-sent.test.ts. The tests run in order: once on, it stays on.
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getAppEnv } from '../src/lib/appEnv';
import { reportError, setReportScreen, startCrashReports } from '../src/lib/crashReports';
import { inExpoGo } from '../src/lib/expoGo';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const mockLoaded = jest.fn();
const mockSentry = {
  init: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
};
jest.mock('../src/lib/expoGo', () => ({ inExpoGo: jest.fn(() => false) }));
jest.mock('@sentry/react-native', () => {
  mockLoaded();
  return mockSentry;
});

const ADDRESS = 'https://key@example.test/1';
const setAddress = (sentryDsn: unknown) => {
  const config = Constants.expoConfig as { extra?: Record<string, unknown> };
  config.extra = { ...config.extra, sentryDsn };
};
const setDev = (dev: boolean) => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = dev;
};
const realOs = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  jest.mocked(inExpoGo).mockReturnValue(false);
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  setAddress(ADDRESS);
  setDev(false);
});

afterEach(() => {
  setDev(true);
  Platform.OS = realOs;
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  setAddress('');
});

describe('switched off', () => {
  it.each<[string, () => void]>([
    ['without an address', () => setAddress('')],
    ['when the address is missing', () => setAddress(undefined)],
    ['in a development build', () => jest.mocked(getAppEnv).mockReturnValue('dev')],
    ['on the dev server and in tests', () => setDev(true)],
    ['on the web', () => (Platform.OS = 'web')],
    [
      'in Expo Go, which has another Sentry or none',
      () => jest.mocked(inExpoGo).mockReturnValue(true),
    ],
    [
      'in the flows, which have no real server',
      () => (process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'),
    ],
  ])('%s, and Sentry is not even loaded', (_, arrange) => {
    arrange();
    startCrashReports();
    setReportScreen(['(tabs)', 'wallet']);
    reportError(new Error('x'));
    expect(mockLoaded).not.toHaveBeenCalled();
    expect(mockSentry.captureException).not.toHaveBeenCalled();
  });
});

describe('switched on', () => {
  it('lets the app start when Sentry cannot', () => {
    mockSentry.init.mockImplementationOnce(() => {
      throw new Error('no native part');
    });
    expect(startCrashReports).not.toThrow();
    reportError(new Error('x'));
    expect(mockSentry.captureException).not.toHaveBeenCalled();
  });

  it('starts once, for crashes and errors only', () => {
    startCrashReports();
    startCrashReports();
    expect(mockSentry.init).toHaveBeenCalledTimes(1);
    const options = mockSentry.init.mock.calls[0]![0] as Record<string, unknown>;
    expect(options).toMatchObject({
      dsn: ADDRESS,
      environment: 'staging',
      sendDefaultPii: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableLogs: false,
      enableAutoSessionTracking: false,
      enableAutoPerformanceTracing: false,
    });
    // Sentry measures speed or records the screen when one of these is there at all, even as 0.
    for (const name of Object.keys(options)) expect(name).not.toMatch(/traces|profil|replay/i);
  });

  it('names nobody, and the screen by its file', () => {
    setReportScreen(['i', '[code]']);
    expect(mockSentry.setTag).toHaveBeenCalledWith('screen', 'i/[code]');
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'screen',
      message: 'i/[code]',
    });
    expect(mockSentry.setUser).not.toHaveBeenCalled();
  });

  it('takes an error the app caught, and never throws one of its own', () => {
    const error = new Error('x');
    reportError(error);
    expect(mockSentry.captureException).toHaveBeenCalledWith(error);
    mockSentry.captureException.mockImplementationOnce(() => {
      throw new Error('broken');
    });
    mockSentry.setTag.mockImplementationOnce(() => {
      throw new Error('broken');
    });
    expect(() => reportError(error)).not.toThrow();
    expect(() => setReportScreen([])).not.toThrow();
  });
});
