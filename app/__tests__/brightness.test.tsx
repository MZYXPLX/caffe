// Screen brightness while a code shows (canvas 7a and 8d): up while it shows, and back on every
// way out: leaving, the background, the code expiring and the screen closing. No line and no
// error when the phone will not allow it.
import { act, render, screen } from '@testing-library/react-native';
import * as Brightness from 'expo-brightness';
import { AppState, Platform, Text } from 'react-native';

import { useBrightScreen } from '../src/lib/brightness';

/** Stands for what the hook answers: the screen is up. */
const UP = 'The screen is up';

const mocked = Brightness as typeof Brightness & { __level: () => number; __reset: () => void };

function Code({ showing }: { showing: boolean }) {
  const bright = useBrightScreen(showing);
  return bright ? <Text>{UP}</Text> : null;
}

const os = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  mocked.__reset();
  Platform.OS = 'ios';
});
afterEach(() => {
  Platform.OS = os;
});

/** Lets the brightness calls finish. */
async function settle() {
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

/** The app going to the background, or coming back. */
async function appState(state: 'active' | 'background') {
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: string) => void);
  await act(async () => listeners.forEach((listener) => listener(state)));
  await settle();
}

const line = () => screen.queryByText(UP);

describe('Screen brightness', () => {
  it('turns the screen to full while the code shows, and says so', async () => {
    await render(<Code showing />);
    await settle();
    expect(Brightness.setBrightnessAsync).toHaveBeenCalledWith(1);
    expect(mocked.__level()).toBe(1);
    expect(line()).toBeTruthy();
  });

  it('puts it back when the screen closes', async () => {
    const view = await render(<Code showing />);
    await settle();
    await view.unmount();
    await settle();
    // iOS changes the whole screen: the level from before comes back.
    expect(mocked.__level()).toBe(0.4);
  });

  it('puts it back when the code stops showing, as it expires or is scanned', async () => {
    const view = await render(<Code showing />);
    await settle();
    await view.rerender(<Code showing={false} />);
    await settle();
    expect(mocked.__level()).toBe(0.4);
    expect(line()).toBeNull();
  });

  it('puts it back in the background, and turns it up again on coming back', async () => {
    await render(<Code showing />);
    await settle();
    await appState('background');
    expect(mocked.__level()).toBe(0.4);
    expect(line()).toBeNull();
    await appState('active');
    expect(mocked.__level()).toBe(1);
    expect(line()).toBeTruthy();
  });

  it('hands brightness back to the phone on Android, which only brightened the app', async () => {
    Platform.OS = 'android';
    const view = await render(<Code showing />);
    await settle();
    expect(Brightness.getBrightnessAsync).not.toHaveBeenCalled();
    await view.unmount();
    await settle();
    expect(Brightness.restoreSystemBrightnessAsync).toHaveBeenCalledTimes(1);
  });

  it('shows no line when the phone has no brightness to set', async () => {
    jest.mocked(Brightness.isAvailableAsync).mockResolvedValueOnce(false);
    await render(<Code showing />);
    await settle();
    expect(Brightness.setBrightnessAsync).not.toHaveBeenCalled();
    expect(line()).toBeNull();
  });

  it('shows no line and no error when setting it fails', async () => {
    jest.mocked(Brightness.setBrightnessAsync).mockRejectedValueOnce(new Error('not allowed'));
    await render(<Code showing />);
    await settle();
    expect(line()).toBeNull();
  });

  it('does nothing while no code shows', async () => {
    await render(<Code showing={false} />);
    await settle();
    expect(Brightness.setBrightnessAsync).not.toHaveBeenCalled();
    expect(line()).toBeNull();
  });
});
