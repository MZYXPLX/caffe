// What a Wallet page shows while its card loads, or when there is none to show.
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded } from '../../data';
import { colors, screenGutter, space } from '../../theme';
import { CardOutline, RewardOutline } from '../outlines/wallet';
import { ReadFailed } from '../states';
import { Body } from '../ui';
import { BackToWallet } from './parts';

export function NoCard({
  loaded,
  reward = false,
  onBack,
}: {
  loaded: Loaded<unknown>;
  /** The page of a reward that is ready, not the card's. */
  reward?: boolean;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (loaded.status === 'loading') {
    return (
      <View testID="no-card" style={styles.page}>
        {reward ? <RewardOutline onBack={onBack} /> : <CardOutline onBack={onBack} />}
      </View>
    );
  }
  return (
    <View
      testID="no-card"
      style={[
        styles.screen,
        { paddingTop: insets.top + space[2], paddingHorizontal: screenGutter(width) },
      ]}
    >
      <BackToWallet onPress={onBack} />
      {loaded.status === 'error' ? (
        <ReadFailed />
      ) : (
        <Body color="textMuted">You have no card here yet. Your first drink starts one.</Body>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  screen: {
    flex: 1,
    gap: space[6],
    backgroundColor: colors.bg,
  },
});
