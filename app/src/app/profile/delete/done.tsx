// Delete account: done (7.7). The person is signed out on every phone and can come back from zero.
import { useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '../../../components/FormScreen';
import { Body, Button, Heading, Icon } from '../../../components/ui';
import { borderWidth, colors, radii, space } from '../../../theme';

export default function DeleteAccountDoneScreen() {
  const router = useRouter();
  return (
    <FormScreen
      testID="delete-account-done"
      footer={
        <Button label="Close" onPress={() => router.dismissTo('/' as Href)} testID="delete-close" />
      }
    >
      <View style={styles.middle}>
        <View style={styles.tile}>
          <Icon icon={Check} />
        </View>
        <Heading level="cafeName" accessibilityRole="header" style={styles.centre}>
          Your account is deleted
        </Heading>
        <Body color="textMuted" style={styles.centre}>
          Your cards, XP and reviews are gone from the app, and nobody on Commotion can see your
          details. After 30 days your account is erased for good. You can sign up again, from zero.
        </Body>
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
