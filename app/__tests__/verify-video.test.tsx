// The verification video on a real phone, where Jest has no camera: Android never opens Skia's video
// player, which closes the app there, and test builds keep the steps of a video that never ended.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { VideoPlayer } from '../src/components/verify/VideoPlayer';
import { VideoReport } from '../src/components/verify/VideoReport';
import { getAppEnv } from '../src/lib/appEnv';
import {
  endTrace,
  forgetTrace,
  lastTrace,
  startTrace,
  trace,
  traceFailure,
} from '../src/lib/verify/trace';

const useVideo = jest.fn((..._args: unknown[]) => ({
  currentFrame: { value: null },
  rotation: 0,
  size: { width: 0, height: 0 },
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'staging') }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

const VIDEO = { uri: 'file:///cache/verification/1.mp4', seconds: 9, type: 'video/mp4' } as const;
const env = getAppEnv as jest.Mock;
const file = () => new File(Paths.document, 'verification-steps.txt');

beforeEach(() => {
  env.mockReturnValue('staging');
  useVideo.mockClear();
  // The shared stand-in for Skia has no player.
  Object.assign(jest.requireMock<object>('@shopify/react-native-skia'), { useVideo });
  endTrace(true);
  forgetTrace();
});
afterEach(() => jest.restoreAllMocks());

describe('showing the video before it is sent', () => {
  it('is one picture on Android, and never the player', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(<VideoPlayer video={VIDEO} height={300} />);
    expect(useVideo).not.toHaveBeenCalled();
    expect(screen.getByTestId('verify-still').props.source).toEqual({ uri: VIDEO.uri });

    await fireEvent(screen.getByTestId('verify-still'), 'error', { nativeEvent: { error: 'no' } });
    expect(screen.getByText(/cannot show the video here/)).toBeTruthy();
  });

  it('plays on an iPhone', async () => {
    await render(<VideoPlayer video={VIDEO} height={300} />);
    expect(useVideo).toHaveBeenCalledWith(VIDEO.uri, expect.anything());
  });
});

describe('the steps of a video', () => {
  it('are on the phone at every step, and gone once the screen is left', () => {
    startTrace();
    trace('Recording started');
    expect(file().textSync()).toMatch(
      /^Phone: .*\nUpdate: .*\nStarted: .*\n0\.0 s {2}Recording started$/,
    );
    // The video still runs: nothing to report yet.
    expect(lastTrace()).toBeNull();
    endTrace();
    expect(file().exists).toBe(false);
  });

  it('stay after the app closed, and after a failure, until they are read', () => {
    file().writeSync('0.0 s  Recording ended');
    expect(lastTrace()).toBe('0.0 s  Recording ended');
    forgetTrace();
    expect(lastTrace()).toBeNull();

    startTrace();
    traceFailure('The recording broke', new Error('No room at /data/user/0/app/cache/1.mp4 now'));
    endTrace();
    expect(lastTrace()).toContain('The recording broke: No room at [address] now');
  });

  it('are neither kept nor shown in production', () => {
    file().writeSync('0.0 s  Recording ended');
    env.mockReturnValue('prod');
    expect(lastTrace()).toBeNull();
    forgetTrace();
    startTrace();
    trace('Recording started');
    expect(file().exists).toBe(false);
  });

  it('can be copied and put away', async () => {
    const onDone = jest.fn();
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 640 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <VideoReport text="0.0 s  Recording ended" onDone={onDone} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByText('Copy the report'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('0.0 s  Recording ended');
    expect(await screen.findByText('Copied')).toBeTruthy();
    await fireEvent.press(screen.getByText('Continue'));
    expect(onDone).toHaveBeenCalled();
  });
});
