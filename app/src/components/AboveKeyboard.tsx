// An iPhone draws its keyboard over the app; Android makes the app's window smaller. So on an iPhone
// a screen with something to write in has to end above the keyboard itself, or the field and the
// button under it stay hidden behind it.
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSpaceAbove } from './SampleDataFrame';

type AboveKeyboardProps = ViewProps & {
  inModal?: boolean;
  /** A page over the tab bar: it ends there, so it has no room for the home bar to give back. */
  inTab?: boolean;
};

/**
 * A View that ends above an iPhone's keyboard, and a plain View elsewhere. What stands at its bottom
 * keeps clear of the home bar by itself, which the keyboard covers, so that much is not added again.
 * It must be on the screen before the keyboard opens: it hears only when the keyboard moves.
 */
export function AboveKeyboard({ inModal = false, inTab = false, ...rest }: AboveKeyboardProps) {
  const { bottom } = useSafeAreaInsets();
  const above = useSpaceAbove();
  if (Platform.OS !== 'ios') return <View {...rest} />;
  return (
    <KeyboardAvoidingView
      {...rest}
      behavior="padding"
      // A Modal starts at the top of the phone, a screen under the "Sample data" band.
      keyboardVerticalOffset={(inModal ? 0 : above) - (inTab ? 0 : bottom)}
    />
  );
}
