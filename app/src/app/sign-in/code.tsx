// Sign in, step 2: the 6-digit code. Verifies by itself when the last digit is in.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, CodeInput, formatSeconds, Heading, Text } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { RESEND_SECONDS, useSecondsLeft, type Wait } from '../../lib/otp';
import { formatE164 } from '../../lib/phone';
import { space, tapTarget } from '../../theme';

export default function SignInCodeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; next?: string; sentAt?: string }>();
  const phone = params.phone ?? '';
  const next = params.next;
  const { verifyCode, sendCode } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Wait>(() => ({
    since: Number(params.sentAt) || Date.now(),
    seconds: RESEND_SECONDS,
  }));
  // The server's "not yet" to "Send a new code".
  const [refused, setRefused] = useState<Wait | null>(null);
  const verifying = useRef(false);

  const left = useSecondsLeft(sent);
  const refusedLeft = useSecondsLeft(refused);

  async function verify(value = code) {
    if (verifying.current) return;
    verifying.current = true;
    setBusy(true);
    setError(undefined);
    const result = await verifyCode(phone, value);
    verifying.current = false;
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    // Back to the start, then on to where the person was going (D45).
    router.dismissTo('/' as Href);
    if (next && next !== '/') router.push(next as Href);
  }

  async function resend() {
    setBusy(true);
    setError(undefined);
    const result = await sendCode(phone);
    setBusy(false);
    if (!result.ok) {
      if (result.waitSeconds) setRefused({ since: Date.now(), seconds: result.waitSeconds });
      else setError(result.message);
      return;
    }
    setCode('');
    setRefused(null);
    setSent({ since: Date.now(), seconds: RESEND_SECONDS });
  }

  return (
    <FormScreen
      testID="sign-in-code"
      onBack={() => router.back()}
      footer={
        <Button
          label={busy ? 'Checking' : 'Verify and sign in'}
          onPress={() => verify()}
          disabled={busy}
          testID="verify-code"
        />
      }
    >
      <View style={styles.intro}>
        <Heading>Enter the code</Heading>
        <Body color="textMuted">
          We sent 6 digits to <Text tabular>{formatE164(phone)}</Text>.
        </Body>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.change}
          testID="change-number"
        >
          <Text variant="small" weight="semibold">
            Change number
          </Text>
        </Pressable>
      </View>

      <View style={styles.codeBlock}>
        <CodeInput
          testID="code-input"
          value={code}
          onChangeText={(value) => {
            setCode(value);
            if (error) setError(undefined);
          }}
          onComplete={(value) => verify(value)}
          error={error}
          disabled={busy}
          autoFocus
          helper={
            left > 0
              ? `The code fills in by itself when it arrives. Resend in ${formatSeconds(left)}.`
              : undefined
          }
        />
        {left === 0 ? (
          <Button
            variant="secondary"
            size="compact"
            label="Send a new code"
            onPress={resend}
            disabled={busy || refusedLeft > 0}
            testID="resend-code"
          />
        ) : null}
        {left === 0 && refusedLeft > 0 ? <ResendWait seconds={refusedLeft} /> : null}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: space[3],
  },
  change: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    marginTop: -space[3],
  },
  codeBlock: {
    gap: space[4],
  },
});
