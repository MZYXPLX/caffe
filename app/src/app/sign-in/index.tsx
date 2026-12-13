// Sign in, step 1: the mobile number. The code goes out by WhatsApp first, SMS as a fallback
// (D20), so the copy names both.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Heading, PhoneField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { normalisePkMobile, pkMobileError } from '../../lib/phone';
import { space } from '../../theme';

export default function SignInPhoneScreen() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { sendCode } = useAuth();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  async function submit() {
    const e164 = normalisePkMobile(value);
    if (!e164) {
      setError(pkMobileError(value));
      return;
    }
    setSending(true);
    setError(undefined);
    const result = await sendCode(e164);
    setSending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push({
      pathname: '/sign-in/code',
      params: { phone: e164, sentAt: String(Date.now()), ...(next ? { next } : {}) },
    } as unknown as Href);
  }

  return (
    <FormScreen
      testID="sign-in-phone"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
      footer={
        <Button
          label={sending ? 'Sending code' : 'Send code'}
          onPress={submit}
          disabled={sending}
          testID="send-code"
        />
      }
    >
      <View style={{ gap: space[3] }}>
        <Heading>Your mobile number</Heading>
        <Body color="textMuted">We will send a 6-digit code by WhatsApp or SMS.</Body>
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
        autoFocus
        returnKeyType="send"
        onSubmitEditing={submit}
      />
    </FormScreen>
  );
}
