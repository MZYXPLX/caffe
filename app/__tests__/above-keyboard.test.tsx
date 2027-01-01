// Both phones draw their keyboard over the app: the screens end above it, and the field being written
// in comes back into view. Tests run as an iPhone unless they say Android.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TextInput, type ScrollView } from 'react-native';

import {
  KeyboardController,
  KeyboardEvents,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import { getAnimatedStyle, makeMutable } from 'react-native-reanimated';

import { AboveKeyboard, WithKeyboard } from '../src/components/AboveKeyboard';
import { AskSheet } from '../src/components/communities/parts';
import { FormScreen } from '../src/components/FormScreen';
import { ScreenScroll } from '../src/components/ScreenScroll';

const HOME_BAR = 34;
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));

const keyboard = { height: 336, screenY: 844 - 336, screenX: 0, width: 390 };
let listeners: Partial<Record<string, (event: unknown) => void>>;

beforeEach(() => {
  listeners = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, heard) => {
    listeners[name] = heard as (event: unknown) => void;
    return { remove: () => {} } as ReturnType<typeof Keyboard.addListener>;
  });
});
afterEach(() => jest.restoreAllMocks());

async function openKeyboard() {
  await fireEvent(screen.getByTestId('page'), 'layout', {
    persist: () => {},
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
  });
  await act(async () =>
    // An iPhone says it before the keyboard moves, Android after.
    (listeners.keyboardWillShow ?? listeners.keyboardDidShow)?.({ endCoordinates: keyboard }),
  );
}

const asPhone = (os: 'ios' | 'android' | 'web') =>
  jest.replaceProperty(Platform, 'OS', os as 'ios');

const under = () => StyleSheet.flatten(screen.getByTestId('page').props.style)?.paddingBottom ?? 0;

const show = () =>
  render(
    <AboveKeyboard testID="page">
      <Text>Words</Text>
    </AboveKeyboard>,
  );

describe.each(['ios', 'android'] as const)('a screen with something to write in, on %s', (os) => {
  beforeEach(() => void asPhone(os));

  it('ends right above the keyboard', async () => {
    await show();
    expect(under()).toBe(0);
    await openKeyboard();
    expect(under()).toBe(keyboard.height);
  });

  it('does not add the home bar again to what stays at its bottom', async () => {
    await render(<AboveKeyboard foot testID="page" />);
    await openKeyboard();
    expect(under()).toBe(keyboard.height - HOME_BAR);
  });

  // With the button at the end of what scrolls, the last field would end behind the keyboard.
  it.each([
    ['whose button scrolls along', false, keyboard.height],
    ['whose button stays', true, keyboard.height - HOME_BAR],
  ])('is the same for a form %s', async (_which, pinFooter, room) => {
    await render(
      <FormScreen testID="page" pinFooter={pinFooter} footer={<Text>Send</Text>}>
        <Text>Words</Text>
      </FormScreen>,
    );
    await openKeyboard();
    expect(under()).toBe(room);
  });
});

// A sheet asks the provider around the app, so one that opens while the keyboard goes cannot miss its end.
describe('a sheet on Android', () => {
  // Upwards is less than nothing there. The library moves it on the phone's own thread.
  const height = makeMutable(0);
  const keyboardAt = (up: number) =>
    act(async () => {
      height.value = 0 - up;
      await new Promise((done) => setTimeout(done, 40));
    });
  const roomUnder = () =>
    (getAnimatedStyle as unknown as (view: unknown) => { paddingBottom: number })(
      screen.getByTestId('page'),
    ).paddingBottom;
  beforeEach(() => {
    asPhone('android');
    jest
      .mocked(useReanimatedKeyboardAnimation)
      .mockReturnValue({ height, progress: { value: 0 } } as unknown as ReturnType<
        typeof useReanimatedKeyboardAnimation
      >);
  });

  it('ends above the keyboard, and has all its room again once that is gone', async () => {
    await keyboardAt(336);
    await render(<AboveKeyboard inModal testID="page" />);
    expect(roomUnder()).toBe(336);
    // Nothing is told to the sheet itself.
    await keyboardAt(0);
    expect(roomUnder()).toBe(0);
    expect(listeners).toEqual({});
  });

  it.each([
    [336, 336 - HOME_BAR],
    [20, 0],
    [0, 0],
  ])('gives the home bar its room back with the keyboard at %i', async (up, room) => {
    await keyboardAt(up);
    await render(<AboveKeyboard inModal foot style={{ flex: 1 }} testID="page" />);
    expect(roomUnder()).toBe(room);
    expect(StyleSheet.flatten(screen.getByTestId('page').props.style).flex).toBe(1);
  });
});

describe('what follows the keyboard', () => {
  it('is a plain view in a browser', async () => {
    asPhone('web');
    await show();
    await openKeyboard();
    expect(under()).toBe(0);
    expect(listeners).toEqual({});
  });

  it('stands around the whole app on Android, and only there', async () => {
    const provider = jest.spyOn(
      jest.requireMock('react-native-keyboard-controller'),
      'KeyboardProvider',
    );
    await render(
      <WithKeyboard>
        <Text>App</Text>
      </WithKeyboard>,
    );
    expect(provider).not.toHaveBeenCalled();
    asPhone('android');
    await render(
      <WithKeyboard>
        <Text>App</Text>
      </WithKeyboard>,
    );
    // Told, because in Expo Go it does not see that the app draws from edge to edge.
    expect(provider.mock.calls[0][0]).toMatchObject({
      statusBarTranslucent: true,
      navigationBarTranslucent: true,
      preserveEdgeToEdge: true,
    });
    expect(screen.getByText('App')).toBeOnTheScreen();
  });
});

describe('the field being written in', () => {
  function heardByTheLibrary() {
    jest.mocked(KeyboardEvents.addListener).mockImplementation((name, heard) => {
      listeners[name] = heard as (event: unknown) => void;
      return { remove: () => {} } as ReturnType<typeof KeyboardEvents.addListener>;
    });
  }

  // The page ends at 508, above the keyboard. `top` is the field's place in it, and `scrolled` how far
  // the page has gone up.
  async function writeIn(
    field: { top: number; height: number },
    { scrolled = 0, behind = false, says = 'keyboardDidShow' } = {},
  ) {
    if (Platform.OS === 'android') heardByTheLibrary();
    const page = createRef<ComponentRef<typeof ScrollView>>();
    await render(
      <ScreenScroll ref={page} testID="scroll">
        <Text>Words</Text>
      </ScreenScroll>,
    );
    const scrollTo = jest.fn();
    const at = (top: number, height: number) => ({
      measureInWindow: (told: (...at: number[]) => void) => told(0, top, 390, height),
    });
    Object.assign(page.current!, {
      ...at(0, 508),
      getInnerViewRef: () => at(-scrolled, 1200),
      contains: () => !behind,
      scrollTo,
    });
    jest
      .spyOn(TextInput.State, 'currentlyFocusedInput')
      .mockReturnValue(
        at(field.top - scrolled, field.height) as unknown as ReturnType<
          typeof TextInput.State.currentlyFocusedInput
        >,
      );
    jest.useFakeTimers();
    await act(async () => {
      if (says === 'layout') {
        fireEvent(screen.getByTestId('scroll'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 508 } },
        });
      } else listeners[says]?.({ endCoordinates: keyboard });
      jest.runAllTimers();
    });
    jest.useRealTimers();
    return scrollTo;
  }

  it.each(['ios', 'android'] as const)('comes up from behind the keyboard on %s', async (os) => {
    asPhone(os);
    const scrollTo = await writeIn({ top: 600, height: 56 });
    expect(scrollTo).toHaveBeenCalledWith({ y: 600 + 56 + 16 - 508, animated: true });
  });

  // Android brings it right against the keyboard by itself, sometimes before this and sometimes after.
  it.each([0, 100, 600 + 56 - 508])('goes to the same place from %i', async (scrolled) => {
    asPhone('android');
    const scrollTo = await writeIn({ top: 600, height: 56 }, { scrolled });
    expect(scrollTo).toHaveBeenCalledWith({ y: 600 + 56 + 16 - 508, animated: true });
  });

  it('shows its top when it is taller than the room there is', async () => {
    const scrollTo = await writeIn({ top: 600, height: 700 });
    expect(scrollTo).toHaveBeenCalledWith({ y: 600 - 16, animated: true });
  });

  it('stays where it is when it is in view', async () => {
    expect(await writeIn({ top: 200, height: 56 })).not.toHaveBeenCalled();
    expect(await writeIn({ top: 600, height: 56 }, { scrolled: 300 })).not.toHaveBeenCalled();
  });

  it('does not move a page behind the one it is on', async () => {
    expect(await writeIn({ top: 600, height: 56 }, { behind: true })).not.toHaveBeenCalled();
  });

  // A slow phone gives the page its shorter size only after the keyboard has come.
  it('comes up when the page gets shorter after the keyboard has come', async () => {
    asPhone('android');
    expect(await writeIn({ top: 600, height: 56 }, { says: 'layout' })).not.toHaveBeenCalled();
    jest.spyOn(KeyboardController, 'isVisible').mockReturnValue(true);
    expect(await writeIn({ top: 600, height: 56 }, { says: 'layout' })).toHaveBeenCalled();
  });

  // Android gives no keyboard to a field in a window that is still coming in.
  it.each([
    ['android', false, 1],
    ['android', true, 0],
    ['ios', false, 0],
  ] as const)(
    'asks for the keyboard again in a sheet that opens with it, on %s with it open: %s',
    async (os, open, times) => {
      asPhone(os);
      if (os === 'android') heardByTheLibrary();
      jest.spyOn(KeyboardController, 'isVisible').mockReturnValue(open);
      await render(
        <AskSheet visible title="Change the title" onClose={() => {}} testID="sheet">
          <Text>Words</Text>
        </AskSheet>,
      );
      const field = { blur: jest.fn(), focus: jest.fn() };
      jest
        .spyOn(TextInput.State, 'currentlyFocusedInput')
        .mockReturnValue(
          field as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>,
        );
      jest.useFakeTimers();
      await act(async () => {
        fireEvent(screen.getByTestId('sheet'), 'show');
        jest.runAllTimers();
      });
      jest.useRealTimers();
      expect(field.blur).toHaveBeenCalledTimes(times);
      expect(field.focus).toHaveBeenCalledTimes(times);
    },
  );
});
