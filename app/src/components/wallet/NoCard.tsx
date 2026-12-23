// What a Wallet page shows while its card loads, or when there is none to show.
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded } from '../../data';
import { colors, screenGutter, space } from '../../theme';
import { ReadFailed } from '../states';
import { PageOutline } from '../states/outlines';
import { Body } from '../ui';
import { BackToWallet } from './parts';

export function NoCard({ loaded, onBack }: { loaded: Loaded<unknown>; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View
      testID="no-card"
      style={[
        styles.screen,
        { paddingTop: insets.top + space[2], paddingHorizontal: screenGutter(width) },
      ]}
    >
      <BackToWallet onPress={onBack} />
      {loaded.status === 'loading' ? (
        <PageOutline />
      ) : loaded.status === 'error' ? (
        <ReadFailed />
      ) : (
        <Body color="textMuted">You have no card here yet. Your first drink starts one.</Body>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: space[6],
    backgroundColor: colors.bg,
  },
});
