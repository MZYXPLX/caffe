// Both phones draw their keyboard over the app. Android used to make the app's window smaller, and has
// not since apps draw from edge to edge. So a screen with something to write in has to end above the
// keyboard itself, or the field and the button under it stay hidden behind it.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import {
  KeyboardAvoidingView as AndroidKeyboardAvoidingView,
  KeyboardProvider,
  useWindowDimensions as useAppWindow,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSpaceAbove } from './SampleDataFrame';

type AboveKeyboardProps = ViewProps & {
  inModal?: boolean;
  /**
   * Something stays at its bottom, such as the main button, which keeps clear of the home bar by itself.
   * The keyboard covers the home bar, so that much is not added again. Not for a page that scrolls to its
   * very end or stands over the tab bar: the field being written in would end behind the keyboard.
   */
  foot?: boolean;
};

/**
 * A View that ends above the keyboard. It must be on the screen before the keyboard opens: it hears only
 * when the keyboard moves.
 */
export function AboveKeyboard({ inModal = false, foot = false, ...rest }: AboveKeyboardProps) {
  const { bottom } = useSafeAreaInsets();
  const above = useSpaceAbove();
  // In a browser there is no keyboard to end above.
  if (Platform.OS === 'web') return <View {...rest} />;
  // The same sum on both. Android's own words about its keyboard come at once and not at all in a
  // Modal, so there the library that follows the keyboard, frame by frame, is asked instead.
  const Avoiding =
    Platform.OS === 'ios'
      ? KeyboardAvoidingView
      : inModal
        ? AndroidSheetAvoidingView
        : AndroidKeyboardAvoidingView;
  return (
    <Avoiding
      {...rest}
      behavior="padding"
      // A Modal starts at the top of the phone, a screen under the "Sample data" band.
      keyboardVerticalOffset={(inModal ? 0 : above) - (foot ? bottom : 0)}
    />
  );
}

/**
 * Up to Android 14, Expo Go still makes the app's window smaller for the keyboard, but not a Modal over
 * it. The library measures a Modal against that window as well, so the keyboard would count twice and
 * leave the sheet no room: what the window has lost is given back. In our own app it loses nothing.
 */
function AndroidSheetAvoidingView({
  keyboardVerticalOffset = 0,
  ...rest
}: ComponentProps<typeof AndroidKeyboardAvoidingView>) {
  const { height } = useAppWindow();
  const [whole, setWhole] = useState(height);
  if (height > whole) setWhole(height);
  return (
    <AndroidKeyboardAvoidingView
      {...rest}
      keyboardVerticalOffset={keyboardVerticalOffset - Math.max(whole - height, 0)}
    />
  );
}

/**
 * Around the whole app: what tells AboveKeyboard and the chat where Android's keyboard is. One for all,
 * because each one takes the listener of the one before it. An iPhone says it by itself; there only
 * the chat has one, of its own.
 */
export function WithKeyboard({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'android') return children;
  // The app draws from edge to edge. In Expo Go the library does not see that by itself, and would
  // push the whole app in from the bars at the top and the bottom.
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
      {children}
    </KeyboardProvider>
  );
}
