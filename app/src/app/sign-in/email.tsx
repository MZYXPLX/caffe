// Sign in with email: the hidden test login. Nothing in the app leads here but seven taps on the
// name on the sign-in screen, and only where the server or the build has it (lib/testLogin).
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Heading, TextField } from '../../components/ui';
import { useGoOn } from '../../lib/afterSignIn';
import { useAuth } from '../../lib/auth';
import { settleSignUp } from '../../lib/signUp';
import { testSignIn } from '../../lib/testLogin';

export default function SignInEmailScreen() {
  const router = useRouter();
  const { client } = useAuth();
  const goOn = useGoOn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    const result = await testSignIn(client, email, password);
    if (!result.ok) setError(result.message);
    else if (!result.restarts && client) {
      await goOn({}, await settleSignUp(client).catch(() => ({ needs: null, first: false })));
      return;
    }
    setBusy(false);
  }

  return (
    <FormScreen
      testID="sign-in-email"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="email-error" /> : null}
          <Button
            label={busy ? 'Signing in' : 'Sign in'}
            onPress={() => void submit()}
            disabled={busy || !email.trim() || !password}
            testID="email-submit"
          />
        </>
      }
    >
      <Heading accessibilityRole="header">Sign in with email</Heading>
      <Body color="textMuted">For test accounts only.</Body>
      <TextField
        testID="email-input"
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
      />
      <TextField
        testID="password-input"
        label="Password"
        value={password}
        onChangeText={setPassword}
        multiline={false}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
    </FormScreen>
  );
}
