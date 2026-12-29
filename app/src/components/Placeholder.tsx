// A screen that a later step builds: its name, and that it is not there yet.
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, screenGutter, space } from '../theme';
import { FormScreen } from './FormScreen';
import { Body, Heading } from './ui';

const NOT_YET = 'This screen is not built yet.';

/** A tab that is not built yet. */
export function TabPlaceholder({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View
      style={[
        styles.tab,
        { paddingTop: insets.top + space[6], paddingHorizontal: screenGutter(width) },
      ]}
    >
      <Heading>{title}</Heading>
      <Body color="textMuted">{NOT_YET}</Body>
    </View>
  );
}

/** A screen reached from another, with a way back. */
export function StackPlaceholder({ title }: { title: string }) {
  const router = useRouter();
  return (
    <FormScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
    >
      <Heading>{title}</Heading>
      <Body color="textMuted">{NOT_YET}</Body>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  tab: {
    flex: 1,
    gap: space[3],
    backgroundColor: colors.bg,
  },
});
