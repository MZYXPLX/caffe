// Sign in: the mobile number. From a counter invite it names the café that added the number
// (6.2); opened on its own, the title names what was tapped and the legal line is here, since no
// landing came first (6.9). Asked again too soon, Send code is off with a countdown (6.3). The code
// goes out by WhatsApp first, SMS as a fallback (D20).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, Heading, PhoneField, Text } from '../../components/ui';
import { useCounterInvite } from '../../data';
import { useAuth } from '../../lib/auth';
import { useSecondsLeft, type Wait } from '../../lib/otp';
import { formatPkMobile, normalisePkMobile, pkMobileError } from '../../lib/phone';
import { PREVIEW_PHONE, PREVIEW_WAIT_SECONDS, previewTooSoon } from '../../lib/preview';
import { counterCopy, plainCopy, tripParams, whyOf } from '../../lib/signIn';
import { space, tapTarget } from '../../theme';

export default function SignInPhoneScreen() {
  const router = useRouter();
  const { next, invite, why, preview } = useLocalSearchParams<{
    next?: string;
    invite?: string;
    why?: string;
    preview?: string;
  }>();
  const { sendCode, codeSentAt } = useAuth();
  const invited = useCounterInvite(invite);
  const cafeName = invited.status === 'ready' ? invited.data?.card.cafe.name : undefined;
  const tooSoon = previewTooSoon(preview);
  const plain = plainCopy(whyOf(why, next));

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
      params: { phone, sentAt: String(sentAt), ...tripParams({ invite, next }) },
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
      street
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
      footer={
        <>
          {/* No landing came first, so the terms are agreed to here (6.9). */}
          {invite ? null : <LegalLine />}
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
      <View style={styles.intro}>
        <Heading>{invite ? 'Your mobile number' : plain.title}</Heading>
        <Body color="textMuted">{invite ? counterCopy(cafeName ?? 'the café') : plain.body}</Body>
      </View>
      <View>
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
        <LostNumber onPress={() => router.push('/profile/help' as Href)} />
      </View>
    </FormScreen>
  );
}

/** "Lost this number?": Help (7.10), which says how to move an account to a new number. */
function LostNumber({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.lost} testID="lost-number">
      <Text variant="small" weight="semibold">
        Lost this number?
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: space[3],
  },
  lost: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    // The board puts it 12 under the field's hint.
    marginTop: space[3],
  },
});
