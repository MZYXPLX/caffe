// Delete account: confirm with a code (7.6), while phone codes are on (lib/phoneCodes). The code proves it is the person, in case someone else
// has their phone open. Nothing happens by itself when the last digit is in: Delete is pressed.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '../../../components/FormScreen';
import { ResendWait } from '../../../components/ResendWait';
import { SignInGate } from '../../../components/SignInGate';
import { Body, Button, CodeInput, formatSeconds, Heading, Text } from '../../../components/ui';
import { accountData, type DeleteResult } from '../../../data';
import { useAuth } from '../../../lib/auth';
import { authCopy } from '../../../lib/authErrors';
import { useBackName } from '../../../lib/backName';
import { RESEND_SECONDS, useSecondsLeft, type Wait } from '../../../lib/otp';
import { formatE164 } from '../../../lib/phone';
import { space } from '../../../theme';

const REFUSED: Record<Extract<DeleteResult, { ok: false }>['reason'], string> = {
  wrong: authCopy.wrongOrExpired,
  tooMany: authCopy.tooMany,
  blocked: 'Nothing was deleted. Message the Commotion team first.',
  unavailable: 'Your account cannot be deleted from the app yet. Nothing was deleted.',
  signIn: authCopy.wrongOrExpired,
  newSignIn: authCopy.wrongOrExpired,
};
const FAILED =
  'Could not delete your account. Nothing was deleted. Check your connection and try again.';

export default function DeleteAccountCodeScreen() {
  const router = useRouter();
  const backTo = useBackName('Settings');
  return (
    <FormScreen
      testID="delete-account-code"
      street
      backTo={backTo}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
    >
      <Heading accessibilityRole="header">Enter the code to delete</Heading>
      <SignInGate title="Sign in to delete your account" next="/profile/delete" outline={null}>
        <ConfirmCode />
      </SignInGate>
    </FormScreen>
  );
}

function ConfirmCode() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sentAt?: string }>();
  const { phone, sendCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Wait>(() => ({
    since: Number(params.sentAt) || Date.now(),
    seconds: RESEND_SECONDS,
  }));
  const [refused, setRefused] = useState<Wait | null>(null);
  const left = useSecondsLeft(sent);
  const refusedLeft = useSecondsLeft(refused);

  async function onDelete() {
    if (code.length < 6) {
      setError(authCopy.incomplete);
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await accountData()
      .deleteAccount(code)
      .catch(() => null);
    if (result?.ok) {
      // The account is gone and the phone signed out: nothing of it stays behind this screen.
      router.dismissTo('/explore' as Href);
      router.push('/profile/delete/done' as Href);
      return;
    }
    setBusy(false);
    setError(result ? REFUSED[result.reason] : FAILED);
  }

  async function resend() {
    if (!phone) return;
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

  // Non-breaking spaces: the number stays on one line.
  const number = formatE164(phone ?? '').replace(/ /g, '\u00a0');
  return (
    <>
      <Body small color="textMuted">
        {`We sent a 6-digit code on WhatsApp to ${number}. It makes sure this is you.`}
      </Body>
      <View style={styles.block}>
        <CodeInput
          testID="delete-code"
          value={code}
          onChangeText={(value) => {
            setCode(value);
            if (error) setError(undefined);
          }}
          error={error}
          disabled={busy}
          autoFocus
        />
        {left > 0 ? (
          <Text
            variant="small"
            color="textMuted"
            tabular
            accessibilityRole="timer"
            testID="delete-countdown"
          >
            {`New code in ${formatSeconds(left)}`}
          </Text>
        ) : (
          <>
            <Button
              variant="secondary"
              size="compact"
              label="Send a new code"
              onPress={() => void resend()}
              disabled={busy || refusedLeft > 0}
              style={styles.resend}
              testID="delete-resend"
            />
            {refusedLeft > 0 ? <ResendWait seconds={refusedLeft} /> : null}
          </>
        )}
      </View>
      <View style={styles.block}>
        <Button
          variant="destructive"
          icon={Trash2}
          label={busy ? 'Checking' : 'Delete my account'}
          onPress={() => void onDelete()}
          disabled={busy}
          testID="delete-confirm"
        />
        <Button
          variant="secondary"
          label="Keep my account"
          onPress={() => router.dismissTo('/profile' as Href)}
          disabled={busy}
          testID="delete-keep"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space[3],
  },
  resend: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[4],
  },
});
