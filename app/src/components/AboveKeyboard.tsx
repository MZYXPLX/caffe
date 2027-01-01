// Both phones draw their keyboard over the app. Android used to make the app's window smaller, and has
// not since apps draw from edge to edge. So a screen with something to write in has to end above the
// keyboard itself, or the field and the button under it stay hidden behind it.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import {
  KeyboardAvoidingView as AndroidKeyboardAvoidingView,
  KeyboardProvider,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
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
  // A Modal starts at the top of the phone, a screen under the "Sample data" band.
  const offset = (inModal ? 0 : above) - (foot ? bottom : 0);
  // Android's own words about its keyboard come at once and not at all in a Modal, so there the library
  // that follows the keyboard, frame by frame, is asked instead. The same sum on both.
  if (Platform.OS === 'android' && inModal) return <AndroidSheet {...rest} offset={offset} />;
  const Avoiding = Platform.OS === 'ios' ? KeyboardAvoidingView : AndroidKeyboardAvoidingView;
  return <Avoiding {...rest} behavior="padding" keyboardVerticalOffset={offset} />;
}

/**
 * A sheet often opens while the keyboard of the page under it is still going. The library's own view starts
 * from where the keyboard is then and counts on hearing the rest: missing its last word, it kept the whole
 * keyboard's room, with the sheet's button cut off. So a sheet asks what the provider knows, which was there
 * before the keyboard. A Modal is as tall as the phone, also in Expo Go, where the window under it is not.
 */
function AndroidSheet({ offset, style, ...rest }: ViewProps & { offset: number }) {
  const { height } = useReanimatedKeyboardAnimation();
  // Upwards is less than nothing there.
  const room = useAnimatedStyle(
    () => ({ paddingBottom: Math.max(offset - height.value, 0) }),
    [offset],
  );
  return <Animated.View {...rest} style={[style, room]} />;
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
