// What a customer added at the counter sees from the SMS link (canvas 1a). M5 wires the link;
// until then the preview page opens it with an invented café.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Coffee } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FORM_TOP, FormScreen } from '../../components/FormScreen';
import { InviteArt } from '../../components/InviteArt';
import { LegalLine } from '../../components/LegalLine';
import { Body, Button, Heading, Icon, Text } from '../../components/ui';
import { useCounterInvite } from '../../data';
import { colors, space, tapTarget } from '../../theme';

export default function SignInLandingScreen() {
  const router = useRouter();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const invited = useCounterInvite(invite);
  const insets = useSafeAreaInsets();

  if (invited.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  // No invite (an old link, or a build with no data): plain sign-in.
  if (invited.status === 'error' || !invited.data) return <Redirect href={'/sign-in' as Href} />;
  const { cafe } = invited.data.card;

  return (
    <FormScreen
      testID="sign-in-landing"
      // The legal line is 48 tall for its links; this keeps the text where the canvas has it.
      bottomSpace={space[4]}
      footer={
        <View>
          <Button
            label="Continue with my number"
            onPress={() =>
              router.push({ pathname: '/sign-in/phone', params: { invite } } as unknown as Href)
            }
            testID="landing-continue"
          />
          <LegalLine />
        </View>
      }
    >
      <View>
        {/* The street starts at the top of the screen; the brand line sits over it (6.1). */}
        <InviteArt cafe={cafe} fromTop={insets.top + FORM_TOP} />
        <View style={styles.brand}>
          <Icon icon={Coffee} />
          <Text variant="section" accessibilityRole="text">
            Commotion
          </Text>
        </View>
        <View style={styles.copy}>
          <Heading>{`${cafe.name} gave you a punch card`}</Heading>
          <Body color="textMuted">
            Sign in with your mobile number to open your punch card. Your first punch from
            today&apos;s visit is already on it.
          </Body>
        </View>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  brand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  copy: {
    marginTop: space[4],
    gap: space[3],
  },
});
