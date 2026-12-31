// Both phones draw their keyboard over the app: the screens end above it, and the field being written
// in comes back into view. Tests run as an iPhone unless they say Android.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TextInput, type ScrollView } from 'react-native';

import { KeyboardEvents } from 'react-native-keyboard-controller';

import { AboveKeyboard, WithKeyboard } from '../src/components/AboveKeyboard';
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
    expect(provider).toHaveBeenCalled();
    expect(screen.getByText('App')).toBeOnTheScreen();
  });
});

describe('the field being written in', () => {
  // The page ends at 508, above the keyboard.
  async function writeIn(field: { top: number; height: number }, behind = false) {
    const android = Platform.OS === 'android';
    if (android) {
      jest.mocked(KeyboardEvents.addListener).mockImplementation((name, heard) => {
        listeners[name] = heard as (event: unknown) => void;
        return { remove: () => {} } as ReturnType<typeof KeyboardEvents.addListener>;
      });
    }
    const page = createRef<ComponentRef<typeof ScrollView>>();
    await render(
      <ScreenScroll ref={page} testID="scroll">
        <Text>Words</Text>
      </ScreenScroll>,
    );
    const scrollTo = jest.fn();
    Object.assign(page.current!, {
      measureInWindow: (told: (...at: number[]) => void) => told(0, 0, 390, 508),
      contains: () => !behind,
      scrollTo,
    });
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({
      measureInWindow: (told: (...at: number[]) => void) => told(20, field.top, 350, field.height),
    } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
    jest.useFakeTimers();
    await act(async () => {
      listeners.keyboardDidShow?.({ endCoordinates: keyboard });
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

  it('stays where it is when it is in view', async () => {
    expect(await writeIn({ top: 200, height: 56 })).not.toHaveBeenCalled();
  });

  it('does not move a page behind the one it is on', async () => {
    expect(await writeIn({ top: 600, height: 56 }, true)).not.toHaveBeenCalled();
  });
});
