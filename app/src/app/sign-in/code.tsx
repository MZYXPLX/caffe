// Sign in: the 6-digit code (6.4). Verifies by itself when the last digit is in. When the countdown
// is over, Send a new code is on (6.5); asked again too soon, it is off with a countdown (6.6).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, CodeInput, formatSeconds, Heading, Label, Text } from '../../components/ui';
import { communitiesData } from '../../data';
import { useAuth } from '../../lib/auth';
import { RESEND_SECONDS, useSecondsLeft, type Wait } from '../../lib/otp';
import { formatE164 } from '../../lib/phone';
import { PREVIEW_WAIT_SECONDS, previewTooSoon } from '../../lib/preview';
import { tripParams } from '../../lib/signIn';
import { space, tapTarget } from '../../theme';

export default function SignInCodeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    phone?: string;
    next?: string;
    sentAt?: string;
    invite?: string;
    community?: string;
    preview?: string;
  }>();
  const phone = params.phone ?? '';
  const { next, invite, community } = params;
  const { verifyCode, sendCode } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Wait>(() => ({
    since: Number(params.sentAt) || Date.now(),
    seconds: RESEND_SECONDS,
  }));
  // The server's "not yet" to "Send a new code".
  const [refused, setRefused] = useState<Wait | null>(() =>
    previewTooSoon(params.preview) ? { since: Date.now(), seconds: PREVIEW_WAIT_SECONDS } : null,
  );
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
    // Back to the start, then the name (6.10). It asks only when the account has none, then goes
    // on: the new card from a counter invite (6.7), the community that invited (12.5), or back to
    // what was tapped (6.9).
    // From a community's link the person is a member as soon as the code is right (6.8).
    let joined = community;
    if (community) {
      const result = await communitiesData()
        .joinFromInvite(community)
        .catch(() => null);
      if (result?.ok) joined = result.communityId;
    }
    router.dismissTo('/explore' as Href);
    router.push({
      pathname: '/sign-in/name',
      params: tripParams({ invite, community: joined, next }),
    } as unknown as Href);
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
      street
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
          {/* Non-breaking spaces: the number stays on one line. */}
          We sent 6 digits to <Text tabular>{formatE164(phone).replace(/ /g, '\u00a0')}</Text>.
        </Body>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.change}
          testID="change-number"
        >
          <Text variant="small" weight="semibold" style={styles.underline}>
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
        />
        {left > 0 ? (
          <Text
            tabular
            accessibilityRole="timer"
            style={styles.countdown}
            testID="resend-countdown"
          >
            {`Send a new code in ${formatSeconds(left)}`}
          </Text>
        ) : (
          <View style={styles.resend}>
            <Button
              variant="secondary"
              size="compact"
              label="Send a new code"
              onPress={resend}
              disabled={busy || refusedLeft > 0}
              style={styles.resendButton}
              testID="resend-code"
            />
            {refusedLeft > 0 ? <ResendWait seconds={refusedLeft} /> : null}
          </View>
        )}
        <Label color="textMuted">The code fills in by itself when it arrives.</Label>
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
  underline: {
    textDecorationLine: 'underline',
  },
  codeBlock: {
    gap: 10,
  },
  countdown: {
    marginTop: 6,
  },
  resend: {
    marginTop: 6,
    gap: space[2],
  },
  resendButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[4],
  },
});
