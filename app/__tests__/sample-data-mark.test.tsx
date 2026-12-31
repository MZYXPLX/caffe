// The "Sample data" mark (C1b, D105): when it shows, and the band the root layout draws.
import { act, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AppState, StyleSheet, Text, type AppStateStatus } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import RootLayout from '../src/app/_layout';
import { AskSheet } from '../src/components/communities/parts';
import { useSpaceAbove } from '../src/components/SampleDataFrame';
import { forgetRealDataForTests, setRealData } from '../src/data/realData';
import { getAppEnv } from '../src/lib/appEnv';
import { useSampleDataMark } from '../src/lib/sampleData';
import { setOldestVersion } from '../src/lib/updateNeeded';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
const mockEnv = jest.mocked(getAppEnv);

let mockClient: object | null = null;
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ client: mockClient }),
  AuthProvider: ({ children }: { children: unknown }) => children,
}));

const mockAsk = jest.fn();
const mockRpc = jest.fn((_name: string) => ({ abortSignal: mockAsk }));
jest.mock('../src/lib/updateNeeded', () => ({ setOldestVersion: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ getSupabase: () => ({ rpc: mockRpc }) }));

let mockScreen: () => ReactElement;
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hide: jest.fn() }));
jest.mock('../src/lib/crashLog', () => ({
  installCrashCatcher: jest.fn(),
  setCrashRoute: jest.fn(),
  recordCrash: jest.fn(),
}));
jest.mock('expo-router', () => ({
  Stack: () => mockScreen(),
  usePathname: () => '/',
  useSegments: () => [],
}));
// What the layout mounts beside the navigator has its own tests.
jest.mock('../src/components/PreviewBar', () => ({
  WithPreviewBar: ({ children }: { children: unknown }) => children,
}));
jest.mock('../src/components/NameGate', () => ({ NameGate: () => null, StartOnMap: () => null }));
jest.mock('../src/components/season/SeasonResultOpener', () => ({
  SeasonResultOpener: () => null,
}));
jest.mock('../src/components/verify/VerifyOffer', () => ({ VerifyOffer: () => null }));
jest.mock('../src/components/SimBanner', () => ({ SimBanner: () => null }));
jest.mock('../src/components/chats/ChatLine', () => ({ ChatLine: () => null }));
jest.mock('../src/components/states/UpdateGate', () => ({ UpdateGate: () => null }));
jest.mock('../src/components/UpdateNotice', () => ({ UpdateNotice: () => null }));
// It starts a few seconds later, when this file may be done (pictures.test).
jest.mock('../src/lib/oldPictures', () => ({ clearOldPictures: jest.fn() }));
jest.mock('../src/lib/counterMode', () => ({
  CounterGate: () => null,
  CounterProvider: ({ children }: { children: unknown }) => children,
}));

// On iOS a modal's sheet hides what is beside it from a screen reader; it is still drawn.
const HIDDEN = { includeHiddenElements: true };

const YES = { data: { test_database: true, oldest_version: null }, error: null };
const NO = { data: { test_database: false, oldest_version: '1.2.0' }, error: null };
const FAILED = { data: null, error: { code: 'PGRST202', message: 'no such function' } };

let appStateChanged: (next: AppStateStatus) => void = () => {};
const comeBack = () =>
  act(async () => {
    appStateChanged('background');
    appStateChanged('active');
  });

const markNow = async () => (await renderHook(useSampleDataMark)).result;

function Probe() {
  const insets = useSafeAreaInsets();
  return <Text testID="probe">{`top ${insets.top}, above ${useSpaceAbove()}`}</Text>;
}

beforeEach(() => {
  mockEnv.mockReturnValue('staging');
  mockClient = null;
  mockScreen = () => <Probe />;
  mockRpc.mockClear();
  mockAsk.mockReset().mockResolvedValue(YES);
  forgetRealDataForTests();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateChanged = listener as typeof appStateChanged;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

describe('when the mark shows', () => {
  test('never on the simulated world, and the server is not asked', async () => {
    const mark = await markNow();
    await comeBack();
    expect(mark.current).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  describe('a test build with real data on', () => {
    beforeEach(() => setRealData(true));

    test('shows while the server has not answered', async () => {
      mockAsk.mockReturnValue(new Promise(() => {}));
      const mark = await markNow();
      expect(mockRpc).toHaveBeenCalledWith('app_start');
      expect(mark.current).toBe(true);
    });

    test('stays when the server says it is a test database', async () => {
      expect((await markNow()).current).toBe(true);
    });

    test('goes when the server says it is not', async () => {
      mockAsk.mockResolvedValue(NO);
      expect((await markNow()).current).toBe(false);
    });

    test('stays when the call fails, by an error or no connection', async () => {
      mockAsk.mockResolvedValueOnce(FAILED).mockRejectedValueOnce(new Error('offline'));
      const mark = await markNow();
      expect(mark.current).toBe(true);
      await comeBack();
      expect(mockRpc).toHaveBeenCalledTimes(2);
      expect(mark.current).toBe(true);
    });
  });

  test('shows with real data off when sign-in, and so the counter phone, is on the server', async () => {
    mockClient = {};
    expect((await markNow()).current).toBe(true);
  });

  describe('production', () => {
    beforeEach(() => mockEnv.mockReturnValue('prod'));

    test('shows nothing while the server has not answered', async () => {
      mockAsk.mockReturnValue(new Promise(() => {}));
      expect((await markNow()).current).toBe(false);
    });

    test('shows when the server says it is a test database, and asks once', async () => {
      const mark = await markNow();
      expect(mark.current).toBe(true);
      await comeBack();
      expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    test('shows nothing when the server says it is not, and asks once', async () => {
      mockAsk.mockResolvedValue(NO);
      const mark = await markNow();
      await comeBack();
      expect(mark.current).toBe(false);
      expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    test('shows nothing after a failure, and asks again on coming back', async () => {
      mockAsk.mockResolvedValueOnce(FAILED);
      const mark = await markNow();
      expect(mark.current).toBe(false);
      await comeBack();
      expect(mockRpc).toHaveBeenCalledTimes(2);
      expect(mark.current).toBe(true);
    });
  });
});

describe('the oldest version accepted (18.10)', () => {
  beforeEach(() => jest.mocked(setOldestVersion).mockClear());

  test('comes with the same one question', async () => {
    mockEnv.mockReturnValue('prod');
    mockAsk.mockResolvedValueOnce(FAILED).mockResolvedValue(NO);
    await markNow();
    expect(setOldestVersion).not.toHaveBeenCalled();
    await comeBack();
    await comeBack();
    expect(jest.mocked(setOldestVersion).mock.calls).toEqual([['1.2.0']]);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  test('is none when the server sends none, and is left to the simulated world there', async () => {
    mockClient = {};
    await markNow();
    expect(setOldestVersion).not.toHaveBeenCalled();
    setRealData(true);
    await markNow();
    expect(setOldestVersion).toHaveBeenLastCalledWith(null);
  });
});

describe('the root layout', () => {
  const PHONE = { top: 30, bottom: 20, left: 0, right: 0 };
  const draw = () =>
    render(
      <SafeAreaInsetsContext.Provider value={PHONE}>
        <RootLayout />
      </SafeAreaInsetsContext.Provider>,
    );

  test('draws the band under the status bar and gives the screens no top inset', async () => {
    setRealData(true);
    await draw();
    const band = screen.getByTestId('sample-data-band');
    expect(screen.getByText('Sample data')).toBeOnTheScreen();
    expect(band.props.accessibilityLabel).toMatch(/^Sample data\. The cafés and communities/);
    expect(StyleSheet.flatten(band.parent?.props.style).paddingTop).toBe(30);
    expect(screen.getByTestId('probe')).toHaveTextContent(/^top 0,/);
  });

  test('draws no band on the simulated world and leaves the insets alone', async () => {
    await draw();
    expect(screen.queryByTestId('sample-data-band')).toBeNull();
    expect(screen.getByTestId('probe')).toHaveTextContent('top 30, above 0');
  });

  test('a modal, which has a window of its own, carries the band too', async () => {
    mockScreen = () => (
      <AskSheet visible title="Leave?" onClose={() => {}}>
        <Text>Ask</Text>
      </AskSheet>
    );
    setRealData(true);
    await draw();
    expect(screen.getByTestId('sample-data-band-modal', HIDDEN)).toBeOnTheScreen();
  });

  test('a modal has no band on the simulated world', async () => {
    mockScreen = () => (
      <AskSheet visible title="Leave?" onClose={() => {}}>
        <Text>Ask</Text>
      </AskSheet>
    );
    await draw();
    expect(screen.queryByTestId('sample-data-band-modal', HIDDEN)).toBeNull();
  });
});
