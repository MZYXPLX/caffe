// An iPhone draws its keyboard over the app, where Android makes the window smaller: the screens end
// above it, and the field being written in comes back into view. Tests run as an iPhone.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TextInput, type ScrollView } from 'react-native';

import { AboveKeyboard } from '../src/components/AboveKeyboard';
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
  await act(async () => listeners.keyboardWillShow?.({ endCoordinates: keyboard }));
}

const under = () => StyleSheet.flatten(screen.getByTestId('page').props.style)?.paddingBottom ?? 0;

const show = () =>
  render(
    <AboveKeyboard testID="page">
      <Text>Words</Text>
    </AboveKeyboard>,
  );

describe('a screen with something to write in', () => {
  it('ends above the keyboard of an iPhone, less the room it keeps for the home bar', async () => {
    await show();
    expect(under()).toBe(0);
    await openKeyboard();
    expect(under()).toBe(keyboard.height - HOME_BAR);
  });

  it('ends right above it in a tab, where the tab bar has taken the room of the home bar', async () => {
    await render(<AboveKeyboard inTab testID="page" />);
    await openKeyboard();
    expect(under()).toBe(keyboard.height);
  });

  it('is a plain view on Android, which makes the window smaller itself', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await show();
    await openKeyboard();
    expect(under()).toBe(0);
    expect(listeners).toEqual({});
  });
});

describe('the field being written in', () => {
  // The page ends at 508, above the keyboard.
  async function writeIn(field: { top: number; height: number }) {
    const page = createRef<ComponentRef<typeof ScrollView>>();
    await render(
      <ScreenScroll ref={page} testID="scroll">
        <Text>Words</Text>
      </ScreenScroll>,
    );
    const scrollTo = jest.fn();
    Object.assign(page.current!, {
      measureInWindow: (told: (...at: number[]) => void) => told(0, 0, 390, 508),
      scrollTo,
    });
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({
      measureInWindow: (told: (...at: number[]) => void) => told(20, field.top, 350, field.height),
    } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
    await act(async () => listeners.keyboardDidShow?.({ endCoordinates: keyboard }));
    return scrollTo;
  }

  it('comes up from behind the keyboard', async () => {
    const scrollTo = await writeIn({ top: 600, height: 56 });
    expect(scrollTo).toHaveBeenCalledWith({ y: 600 + 56 + 16 - 508, animated: true });
  });

  it('stays where it is when it is in view', async () => {
    expect(await writeIn({ top: 200, height: 56 })).not.toHaveBeenCalled();
  });
});
