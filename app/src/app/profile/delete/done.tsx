// Delete account: done (7.7). The person is signed out on every phone and can come back from zero.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '../../../components/FormScreen';
import { useTightScreen } from '../../../components/people/parts';
import { Body, Button, Heading, Icon } from '../../../components/ui';
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { onReviewServer } from '../../../lib/reviewServer';
import { startAgainOn } from '../../../lib/testLogin';
import { borderWidth, colors, radii, space } from '../../../theme';

export default function DeleteAccountDoneScreen() {
  const router = useRouter();
  // Low, with large text: the words begin higher, so that the button shows under them.
  const tight = useTightScreen();
  const { apple } = useLocalSearchParams<{ apple?: string }>();
  // The end of a hidden test login: the app goes back to production.
  const close = () =>
    onReviewServer() ? void startAgainOn('production') : router.dismissTo('/explore' as Href);
  return (
    <FormScreen
      testID="delete-account-done"
      footer={<Button label="Close" onPress={close} testID="delete-close" />}
    >
      <View style={[styles.middle, tight ? styles.tight : null]}>
        <View style={styles.tile}>
          <Icon icon={Check} />
        </View>
        <Heading level="cafeName" accessibilityRole="header" style={styles.centre}>
          Your account is deleted
        </Heading>
        <Body color="textMuted" style={styles.centre}>
          {`Your cards, ${LEADERBOARD_SHOWN ? 'XP, ' : ''}reviews and details are hidden now, and erased for good after 30 days. You can sign up again at any time, from zero.`}
        </Body>
        {apple === 'left' ? (
          <Body color="textMuted" style={styles.centre} testID="delete-apple-left">
            Apple still lists Commotion under your name. To end that, open Settings on your iPhone,
            tap your name, then Sign in with Apple. Without an iPhone, do it at account.apple.com.
          </Body>
        ) : null}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  middle: {
    paddingTop: 200,
    alignItems: 'center',
    gap: space[3],
  },
  tight: {
    paddingTop: space[6],
  },
  tile: {
    width: 72,
    height: 72,
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: {
    textAlign: 'center',
  },
});
