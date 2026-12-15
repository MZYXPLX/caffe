// Sign in, step 1: the mobile number (canvas 1b). The code goes out by WhatsApp first, SMS as a
// fallback (D20), so the copy names both. From a counter invite it names the café too.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, Heading, PhoneField } from '../../components/ui';
import { useCounterInvite } from '../../data';
import { useAuth } from '../../lib/auth';
import { useSecondsLeft, type Wait } from '../../lib/otp';
import { formatPkMobile, normalisePkMobile, pkMobileError } from '../../lib/phone';
import { PREVIEW_PHONE, PREVIEW_WAIT_SECONDS, previewTooSoon } from '../../lib/preview';
import { space } from '../../theme';

export default function SignInPhoneScreen() {
  const router = useRouter();
  const { next, invite, preview } = useLocalSearchParams<{
    next?: string;
    invite?: string;
    preview?: string;
  }>();
  const { sendCode, codeSentAt } = useAuth();
  const invited = useCounterInvite(invite);
  const cafeName = invited.status === 'ready' ? invited.data?.card.cafe.name : undefined;
  const tooSoon = previewTooSoon(preview);

  const [value, setValue] = useState(() => (tooSoon ? formatPkMobile(PREVIEW_PHONE) : ''));
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  // The server's "not yet" for one number. Another number can be sent to straight away.
  const [refused, setRefused] = useState<(Wait & { phone: string }) | null>(() =>
    tooSoon ? { phone: PREVIEW_PHONE, since: Date.now(), seconds: PREVIEW_WAIT_SECONDS } : null,
  );
  const left = useSecondsLeft(refused);
  const waiting = left > 0 && refused?.phone === normalisePkMobile(value);

  function openCodeScreen(phone: string, sentAt: number) {
    router.push({
      pathname: '/sign-in/code',
      params: {
        phone,
        sentAt: String(sentAt),
        ...(next ? { next } : {}),
        ...(invite ? { invite } : {}),
      },
    } as unknown as Href);
  }

  async function submit() {
    if (sending || waiting) return;
    const e164 = normalisePkMobile(value);
    if (!e164) {
      setError(pkMobileError(value));
      return;
    }
    setError(undefined);
    // A code went to this number less than a minute ago: go and type it in.
    const sentAt = codeSentAt(e164);
    if (sentAt !== null) {
      openCodeScreen(e164, sentAt);
      return;
    }
    setSending(true);
    const result = await sendCode(e164);
    setSending(false);
    if (!result.ok) {
      if (result.waitSeconds) {
        setRefused({ phone: e164, since: Date.now(), seconds: result.waitSeconds });
      } else {
        setError(result.message);
      }
      return;
    }
    openCodeScreen(e164, Date.now());
  }

  return (
    <FormScreen
      testID="sign-in-phone"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
      footer={
        <>
          <Button
            label={sending ? 'Sending code' : 'Send code'}
            onPress={submit}
            disabled={sending || waiting}
            testID="send-code"
          />
          {waiting ? <ResendWait seconds={left} /> : null}
        </>
      }
    >
      <View style={{ gap: space[3] }}>
        <Heading>Your mobile number</Heading>
        <Body color="textMuted">
          {cafeName
            ? `Use the number you gave at ${cafeName}. We will send a 6-digit code by WhatsApp or SMS.`
            : 'We will send a 6-digit code by WhatsApp or SMS.'}
        </Body>
      </View>
      <PhoneField
        testID="phone-input"
        value={value}
        onChangeText={(text) => {
          setValue(text);
          if (error) setError(undefined);
        }}
        helper="10 digits, starting with 3. The +92 is added for you."
        error={error}
        // The preview state shows the screen as drawn, without the keyboard over it.
        autoFocus={!tooSoon}
        returnKeyType="send"
        onSubmitEditing={submit}
      />
    </FormScreen>
  );
}
