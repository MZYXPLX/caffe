// What a Wallet page shows while its card loads, or when there is none to show.
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Loaded } from '../../data';
import { useAuthIfAny } from '../../lib/auth';
import { colors, screenGutter, space } from '../../theme';
import { CardOutline, RewardOutline } from '../outlines/wallet';
import { SignInGate } from '../SignInGate';
import { ReadFailed } from '../states';
import { Body } from '../ui';
import { BackToWallet } from './parts';

/** Then nobody knows whether they have cards. Pages drawn on their own, outside the app, have somebody. */
export const useSignedOut = (): boolean => useAuthIfAny()?.status === 'signedOut';

export const SignInForCards = () => (
  <SignInGate title="Sign in to see your punch cards" outline={null}>
    {null}
  </SignInGate>
);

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
  const signedOut = useSignedOut();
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
        {
          paddingTop: insets.top + space[2],
          paddingBottom: insets.bottom,
          paddingHorizontal: screenGutter(width),
        },
      ]}
    >
      <BackToWallet onPress={onBack} />
      {loaded.status === 'error' ? (
        <ReadFailed />
      ) : signedOut ? (
        <SignInForCards />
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
