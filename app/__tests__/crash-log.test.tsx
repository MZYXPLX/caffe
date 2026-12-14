// Dev and staging only: the error that closed the app is kept on the phone and shown on Home at
// the next launch, with Share and Dismiss. A production build keeps nothing and shows nothing.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Share } from 'react-native';

import { ErrorBoundary } from '../src/components/CaughtError';
import { CrashReport } from '../src/components/CrashReport';
import { getAppEnv } from '../src/lib/appEnv';
import * as crashLog from '../src/lib/crashLog';
import type { CrashRecord } from '../src/lib/crashLog';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const KEY = 'caffe.lastCrash';
const store = SecureStore as unknown as { __reset: () => void; __dump: () => Map<string, string> };
const saved = () => {
  const value = store.__dump().get(KEY);
  return value ? (JSON.parse(value) as CrashRecord) : null;
};

type Handler = (error: unknown, isFatal?: boolean) => void;
let previous: jest.Mock;
let current: Handler | null;
const errorUtils = {
  getGlobalHandler: () => previous as Handler,
  setGlobalHandler: (handler: Handler) => {
    current = handler;
  },
};

/** The crash log, as at app start: each test has its own error handler to wrap. */
const freshCrashLog = () => crashLog;

beforeEach(() => {
  jest.clearAllMocks();
  store.__reset();
  previous = jest.fn();
  current = null;
  (globalThis as { ErrorUtils?: unknown }).ErrorUtils = errorUtils;
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

describe('the crash catcher', () => {
  it('keeps a fatal error, then lets React Native close the app as before', () => {
    const log = freshCrashLog();
    log.installCrashCatcher();
    log.setCrashRoute('/explore');
    const error = new TypeError('Cannot read property x of undefined');
    current!(error, true);
    expect(previous).toHaveBeenCalledWith(error, true);
    const record = saved()!;
    expect(record.message).toBe('TypeError: Cannot read property x of undefined');
    expect(record.route).toBe('/explore');
    expect(record.update).toBe('built-in code');
    expect(record.fatal).toBe(true);
    expect(record.stack.length).toBeLessThanOrEqual(1400);
    expect(Date.parse(record.at)).not.toBeNaN();
  });

  it('passes errors that do not close the app straight on, unsaved', () => {
    const log = freshCrashLog();
    log.installCrashCatcher();
    current!(new Error('a warning'), false);
    expect(previous).toHaveBeenCalledTimes(1);
    expect(saved()).toBeNull();
  });

  it('does nothing in a production build', () => {
    jest.mocked(getAppEnv).mockReturnValue('prod');
    const log = freshCrashLog();
    log.installCrashCatcher();
    expect(current).toBeNull();
    log.recordCrash(new Error('boom'), true);
    expect(saved()).toBeNull();
    expect(log.lastCrash()).toBeNull();
  });
});

describe('Home after a crash', () => {
  function seed() {
    const log = freshCrashLog();
    log.setCrashRoute('/explore');
    log.recordCrash(new Error('The map broke'), true);
  }

  it('shows the error in plain text, with Share and Dismiss', async () => {
    seed();
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<CrashReport />);
    expect(screen.getByText('The app closed with an error')).toBeOnTheScreen();
    expect(screen.getByText(/Error: The map broke/)).toBeOnTheScreen();
    expect(screen.getByText(/Screen: \/explore/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('The map broke') });
  });

  it('goes away for good on Dismiss', async () => {
    seed();
    await render(<CrashReport />);
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('crash-report')).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(KEY);
  });

  it('shows nothing when nothing went wrong', async () => {
    await render(<CrashReport />);
    expect(screen.queryByTestId('crash-report')).toBeNull();
  });
});

describe('a screen error', () => {
  it('goes on up in a production build', () => {
    jest.mocked(getAppEnv).mockReturnValue('prod');
    const error = new Error('Bad row');
    expect(() => ErrorBoundary({ error, retry: async () => {} })).toThrow(error);
    expect(saved()).toBeNull();
  });

  it('is kept and shown with Try again on test builds', async () => {
    const retry = jest.fn(async () => {});
    await render(<ErrorBoundary error={new Error('Bad row')} retry={retry} />);
    expect(screen.getByText('A screen hit an error')).toBeOnTheScreen();
    expect(screen.getByText('Error: Bad row')).toBeOnTheScreen();
    expect(saved()).toMatchObject({ message: 'Error: Bad row', fatal: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});
