// Sign in with Google or Apple (6.9): one screen for every way in. The title names what was tapped,
// and the person goes back to it. There is no other step: the line under the buttons is the consent
// to the terms, with 18 or over. Seven taps on the name open the test login, where there is one.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Coffee } from 'lucide-react-native';
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ProviderButtons } from '../../components/signIn/ProviderButtons';
import { useProviderSignIn } from '../../components/signIn/useProviderSignIn';
import { Body, Heading, Icon, Text } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { plainCopy, whyOf } from '../../lib/signIn';
import { testLoginThere } from '../../lib/testLogin';
import { space, tapTarget } from '../../theme';

const TAPS = 7;
/** Taps further apart than this start again. */
const TAP_GAP_MS = 1500;

export default function SignInScreen() {
  const router = useRouter();
  const { next, why } = useLocalSearchParams<{ next?: string; why?: string }>();
  const trip = useMemo(() => ({ next }), [next]);
  const { pick, busy, error } = useProviderSignIn(trip);
  const { client, simulated } = useAuth();
  const { title, body } = plainCopy(whyOf(why, next));

  const taps = useRef({ count: 0, at: 0 });
  async function tapName() {
    const now = Date.now();
    const count = now - taps.current.at < TAP_GAP_MS ? taps.current.count + 1 : 1;
    taps.current = { count: count === TAPS ? 0 : count, at: now };
    if (count === TAPS && !simulated && (await testLoginThere(client))) {
      router.push('/sign-in/email' as Href);
    }
  }

  return (
    <FormScreen
      testID="sign-in"
      street
      bottomSpace={space[4]}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="sign-in-error" /> : null}
          <ProviderButtons onPick={(provider) => void pick(provider)} disabled={busy} />
          <LegalLine />
        </>
      }
    >
      <View style={styles.brand}>
        <Icon icon={Coffee} />
        <Text
          variant="section"
          accessibilityRole="text"
          suppressHighlighting
          onPress={() => void tapName()}
          testID="sign-in-brand"
        >
          Commotion
        </Text>
      </View>
      <View style={styles.intro}>
        <Heading accessibilityRole="header">{title}</Heading>
        <Body color="textMuted">{body}</Body>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  brand: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  intro: {
    gap: space[3],
  },
});
