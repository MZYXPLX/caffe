// The logo (3.13, 6.9, 6.17): how large it is and what gives way, the opening screen going away by
// itself, and its logo landing in its place when the app opens on sign-in.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { AccessibilityInfo, Dimensions, StyleSheet, View } from 'react-native';

import { OpeningScreen } from '../src/components/brand/OpeningScreen';
import { SignInLogo } from '../src/components/signIn/SignInLogo';
import { TextScalePreviewContext } from '../src/components/ui/textScale';
import { logoHeight, logoSize, logoSizeIn } from '../src/lib/logo';
import { forgetOpeningForTests, setLogoPlace } from '../src/lib/opening';
import { duration, logo } from '../src/theme';

jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hide: jest.fn() }));
let mockPath = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

/** The board's phone: Jest's own has text at 200%. */
const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };
beforeEach(() => Dimensions.set({ window: PHONE, screen: PHONE }));

describe('how large the centred logo is', () => {
  it('goes by the width of the screen, so the name is two thirds of it', () => {
    expect(logoSize(390)).toBe(349);
    expect(logoSize(360)).toBe(322);
    for (const width of [360, 390, 412, 430]) {
      expect((logoSize(width) * logo.name) / width).toBeCloseTo(2 / 3, 2);
    }
  });

  it('gives way to the words and the buttons, down to its least', () => {
    // Room to spare: the width decides.
    expect(logoSizeIn(390, 400)).toBe(349);
    expect(logoSizeIn(360, 340)).toBe(322);
    // 6.16: 360 wide with the largest text leaves it 142.
    expect(Math.abs(logoSizeIn(360, 142) - 260)).toBeLessThanOrEqual(1);
    expect(logoHeight(logoSizeIn(360, 142))).toBeLessThanOrEqual(143);
    // No room at all: it stops, and the page scrolls.
    expect(logoSizeIn(360, 0)).toBe(logo.least);
  });

  const roomOf = (height: number) =>
    fireEvent(screen.getByTestId('sign-in-logo-room'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 350, height } },
    });
  const heightNow = () =>
    StyleSheet.flatten(screen.getByTestId('sign-in-brand').props.style).height;

  it('fits the room 6.9 has for it, 24 under the bar, and all of it with large text', async () => {
    forgetOpeningForTests();
    await render(<SignInLogo onPress={() => {}} />);
    await roomOf(124);
    expect(heightNow()).toBe(logoHeight(logoSizeIn(390, 100)));
    expect(screen.getByLabelText('Commotion')).toBeOnTheScreen();
    await screen.unmount();
    await render(
      <TextScalePreviewContext.Provider value={2}>
        <SignInLogo onPress={() => {}} />
      </TextScalePreviewContext.Provider>,
    );
    await roomOf(124);
    expect(heightNow()).toBe(logoHeight(logoSizeIn(390, 124)));
  });
});

describe('the opening screen (6.17)', () => {
  const hidden = { includeHiddenElements: true };
  const opening = () => screen.queryByTestId('opening', hidden);
  const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const middle = () =>
    fireEvent(opening()!, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    forgetOpeningForTests();
    mockPath = '/';
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => jest.useRealTimers());

  it('is up while the app has nothing to show, and says only the name', async () => {
    await render(<OpeningScreen ready={false} />);
    await pass(5000);
    expect(screen.getByLabelText('Commotion')).toBe(opening());
    expect(SplashScreen.hide).not.toHaveBeenCalled();
  });

  it('goes the moment the app is ready, takes no touch, and never comes back', async () => {
    const view = await render(<OpeningScreen ready={false} />);
    await view.rerender(<OpeningScreen ready />);
    expect(opening()!.props.pointerEvents).toBe('none');
    expect(SplashScreen.hide).toHaveBeenCalled();
    await pass(duration.fast);
    expect(opening()).toBeNull();
    await view.unmount();
    await render(<OpeningScreen ready={false} />);
    expect(opening()).toBeNull();
  });

  it('opened on sign-in: the logo moves to its place there in 400 ms', async () => {
    mockPath = '/sign-in';
    const view = await render(
      <View>
        {null}
        <OpeningScreen ready={false} />
      </View>,
    );
    await middle();
    await view.rerender(
      <View>
        <SignInLogo onPress={() => {}} />
        <OpeningScreen ready />
      </View>,
    );
    await act(async () => setLogoPlace({ x: 195, y: 320, size: 349 }));
    // One of the two logos shows, never both.
    const inPlace = () =>
      StyleSheet.flatten(screen.getByTestId('sign-in-brand', hidden).props.style).opacity;
    expect(inPlace()).toBe(0);
    await pass(duration.slow - 20);
    expect(opening()).not.toBeNull();
    await pass(20);
    expect(opening()).toBeNull();
  });

  it('opened on sign-in with less motion, or with no place told: the logo is simply there', async () => {
    mockPath = '/sign-in';
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<OpeningScreen ready={false} />);
    await view.rerender(<OpeningScreen ready />);
    await pass(duration.fast);
    expect(opening()).toBeNull();
    await view.unmount();

    forgetOpeningForTests();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const other = await render(<OpeningScreen ready={false} />);
    await other.rerender(<OpeningScreen ready />);
    await pass(duration.standard);
    expect(opening()).toBeNull();
  });
});
