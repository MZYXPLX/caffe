import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { EnvStatus } from '../src/components/EnvStatus';
import { UpdateNotice } from '../src/components/UpdateNotice';
import { getAppEnv } from '../src/lib/appEnv';
import { lahoreMoment } from '../src/lib/lahore';
import { formatUpdateTime } from '../src/lib/updates';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({
  checkServer: jest.fn(async () => 'reachable'),
}));

// The stand-in from jest.setup.js.
const updates = jest.requireMock('expo-updates') as {
  isEnabled: boolean;
  isEmbeddedLaunch: boolean;
  updateId: string | null;
  createdAt: Date | null;
  useUpdates: jest.Mock;
  checkForUpdateAsync: jest.Mock;
  fetchUpdateAsync: jest.Mock;
  reloadAsync: jest.Mock;
};
const mockGetAppEnv = jest.mocked(getAppEnv);

/** The app state listeners added since the last clearAllMocks. */
function appStateListeners(): ((state: string) => void)[] {
  return (AppState.addEventListener as jest.Mock).mock.calls
    .filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: string) => void);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAppEnv.mockReturnValue('staging');
  updates.isEnabled = true;
  updates.isEmbeddedLaunch = true;
  updates.updateId = null;
  updates.createdAt = null;
  updates.useUpdates.mockReturnValue({ isUpdatePending: false });
  updates.checkForUpdateAsync.mockResolvedValue({
    isAvailable: false,
    isRollBackToEmbedded: false,
  });
  delete process.env.EXPO_PUBLIC_UPDATE_MESSAGE;
});

describe('Preview update notice', () => {
  it('checks at launch and shows nothing when there is no update', async () => {
    await render(<UpdateNotice />);
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(screen.queryByTestId('update-notice')).toBeNull();
  });

  it('downloads an update that is available', async () => {
    updates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: true,
      isRollBackToEmbedded: false,
    });
    await render(<UpdateNotice />);
    expect(updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('checks again when the app comes back to the front', async () => {
    await render(<UpdateNotice />);
    const listeners = appStateListeners();
    expect(listeners).toHaveLength(1);
    await act(async () => listeners[0]('background'));
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    await act(async () => listeners[0]('active'));
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('carries on when the check fails, and tries again later', async () => {
    updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
    await render(<UpdateNotice />);
    await act(async () => appStateListeners()[0]('active'));
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('offers a restart once an update has downloaded', async () => {
    updates.useUpdates.mockReturnValue({ isUpdatePending: true });
    await render(<UpdateNotice />);
    expect(screen.getByText('An update is ready')).toBeOnTheScreen();
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Restart' }));
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['production', 'prod' as const, true],
    ['a build with updates off', 'staging' as const, false],
  ])('does nothing in %s', async (_name, appEnv, isEnabled) => {
    mockGetAppEnv.mockReturnValue(appEnv);
    updates.isEnabled = isEnabled;
    updates.useUpdates.mockReturnValue({ isUpdatePending: true });
    await render(<UpdateNotice />);
    expect(screen.queryByTestId('update-notice')).toBeNull();
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });
});

describe('Running update on the status line', () => {
  it('says built-in code when no update is running', async () => {
    await render(<EnvStatus appEnv="staging" />);
    expect(screen.getByTestId('env-update')).toHaveTextContent('Built-in code');
    expect(await screen.findByText('staging · server reachable')).toBeOnTheScreen();
  });

  it('shows the running update by its message and date', async () => {
    updates.isEmbeddedLaunch = false;
    updates.updateId = '0f9c2f5e-1111-4222-8333-944455556666';
    updates.createdAt = new Date(lahoreMoment(2026, 11, 14, 15, 5));
    process.env.EXPO_PUBLIC_UPDATE_MESSAGE = 's0-phone-previews: step 2';
    await render(<EnvStatus appEnv="staging" />);
    expect(screen.getByTestId('env-update')).toHaveTextContent(
      's0-phone-previews: step 2 · 14 Dec, 3:05 pm',
    );
  });

  it('says built-in code on the web, which has no update id', async () => {
    updates.isEmbeddedLaunch = false;
    await render(<EnvStatus appEnv="staging" />);
    expect(screen.getByTestId('env-update')).toHaveTextContent('Built-in code');
  });

  it('shows nothing in production', async () => {
    await render(<EnvStatus appEnv="prod" />);
    expect(screen.queryByTestId('env-update')).toBeNull();
  });

  it('writes times on a 12 hour clock', () => {
    expect(formatUpdateTime(new Date(lahoreMoment(2026, 0, 3, 0, 9)))).toBe('3 Jan, 12:09 am');
    expect(formatUpdateTime(new Date(lahoreMoment(2026, 9, 31, 12, 0)))).toBe('31 Oct, 12:00 pm');
  });
});
