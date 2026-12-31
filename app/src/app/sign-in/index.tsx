// Sign in with Google or Apple (6.9): one screen for every way in. The title names what was tapped,
// and the person goes back to it. There is no other step: the line under the buttons is the consent
// to the terms, with 18 or over. Seven taps on the logo open the test login, where there is one.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ProviderButtons } from '../../components/signIn/ProviderButtons';
import { SignInLogo } from '../../components/signIn/SignInLogo';
import { useProviderSignIn } from '../../components/signIn/useProviderSignIn';
import { Text } from '../../components/ui';
import { useLargeText } from '../../components/ui/textScale';
import { useAuth } from '../../lib/auth';
import { plainCopy, whyOf } from '../../lib/signIn';
import { testLoginThere } from '../../lib/testLogin';

const TAPS = 7;
/** Taps further apart than this start again. */
const TAP_GAP_MS = 1500;

export default function SignInScreen() {
  const router = useRouter();
  const { next, why } = useLocalSearchParams<{ next?: string; why?: string }>();
  const trip = useMemo(() => ({ next }), [next]);
  const { pick, busy, error } = useProviderSignIn(trip);
  const { client, simulated } = useAuth();
  const large = useLargeText();

  const taps = useRef({ count: 0, at: 0 });
  async function tapLogo() {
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
      fill
      // The largest text leaves no room above the logo, and nothing sits behind it (6.16).
      street={!large}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
    >
      <SignInLogo onPress={() => void tapLogo()} />
      <Text variant="section" accessibilityRole="header" style={styles.title}>
        {plainCopy(whyOf(why, next)).title}
      </Text>
      <ProviderButtons onPick={(provider) => void pick(provider)} disabled={busy} />
      {error ? <ErrorLine text={error} testID="sign-in-error" /> : null}
      <LegalLine />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    textAlign: 'center',
  },
});
