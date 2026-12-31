// Both phones draw their keyboard over the app. Android used to make the app's window smaller, and has
// not since apps draw from edge to edge. So a screen with something to write in has to end above the
// keyboard itself, or the field and the button under it stay hidden behind it.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import {
  KeyboardAvoidingView as AndroidKeyboardAvoidingView,
  KeyboardProvider,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSpaceAbove } from './SampleDataFrame';

type AboveKeyboardProps = ViewProps & {
  inModal?: boolean;
  /** A page over the tab bar: it ends there, so it has no room for the home bar to give back. */
  inTab?: boolean;
};

/**
 * A View that ends above the keyboard. What stands at its bottom keeps clear of the home bar by itself,
 * which the keyboard covers, so that much is not added again. It must be on the screen before the
 * keyboard opens: it hears only when the keyboard moves.
 */
export function AboveKeyboard({ inModal = false, inTab = false, ...rest }: AboveKeyboardProps) {
  const { bottom } = useSafeAreaInsets();
  const above = useSpaceAbove();
  // In a browser there is no keyboard to end above.
  if (Platform.OS === 'web') return <View {...rest} />;
  // The same sum on both. Android's own words about its keyboard come at once and not at all in a
  // Modal, so there the library that follows the keyboard, frame by frame, is asked instead.
  const Avoiding = Platform.OS === 'ios' ? KeyboardAvoidingView : AndroidKeyboardAvoidingView;
  return (
    <Avoiding
      {...rest}
      behavior="padding"
      // A Modal starts at the top of the phone, a screen under the "Sample data" band.
      keyboardVerticalOffset={(inModal ? 0 : above) - (inTab ? 0 : bottom)}
    />
  );
}

/**
 * Around the whole app: what tells AboveKeyboard and the chat where Android's keyboard is. One for all,
 * because each one takes the listener of the one before it. An iPhone says it by itself; there only
 * the chat has one, of its own.
 */
export function WithKeyboard({ children }: { children: ReactNode }) {
  return Platform.OS === 'android' ? <KeyboardProvider>{children}</KeyboardProvider> : children;
}
