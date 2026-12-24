// An iPhone draws its keyboard over the app; Android makes the app's window smaller. So on an iPhone
// a screen with something to write in has to end above the keyboard itself, or the field and the
// button under it stay hidden behind it.
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSpaceAbove } from './SampleDataFrame';

/**
 * A View that ends above an iPhone's keyboard, and a plain View elsewhere. What stands at its bottom
 * keeps clear of the home bar by itself, which the keyboard covers, so that much is not added again.
 */
export function AboveKeyboard({ inModal = false, ...rest }: ViewProps & { inModal?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const above = useSpaceAbove();
  if (Platform.OS !== 'ios') return <View {...rest} />;
  return (
    <KeyboardAvoidingView
      {...rest}
      behavior="padding"
      // A Modal starts at the top of the phone, a screen under the "Sample data" band.
      keyboardVerticalOffset={(inModal ? 0 : above) - bottom}
    />
  );
}
