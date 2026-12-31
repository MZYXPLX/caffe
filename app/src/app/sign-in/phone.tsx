// Sign in with a mobile number: switched off (lib/phoneCodes), and nothing leads here. From a counter
// invite it names the café that added the number (6.2); opened on its own, the title names what was
// tapped and the legal line is here, since no landing came first (6.9). Asked again too soon, Send
// code is off with a countdown (6.3). The code goes out by WhatsApp first, SMS as a fallback (D20).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { ResendWait } from '../../components/ResendWait';
import { Body, Button, Heading, PhoneField, Text } from '../../components/ui';
import { useCounterInvite } from '../../data';
import { useFirstVersion } from '../../lib/firstVersion';
import { counterCopy, PHONE_BODY, plainCopy, whyOf } from '../../lib/signIn';
import { useSendCode } from '../../lib/useSendCode';
import { space, tapTarget } from '../../theme';

export default function SignInPhoneScreen() {
  const router = useRouter();
  const { next, invite, why } = useLocalSearchParams<{
    next?: string;
    invite?: string;
    why?: string;
  }>();
  const invited = useCounterInvite(invite);
  const cafeName = invited.status === 'ready' ? invited.data?.card.cafe.name : undefined;
  const firstVersion = useFirstVersion();
  const plain = plainCopy(whyOf(why, next));
  const { value, change, error, sending, waiting, left, submit, tooSoon } = useSendCode({
    invite,
    next,
  });

  return (
    <FormScreen
      testID="sign-in-phone"
      street
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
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
        <Body color="textMuted">{invite ? counterCopy(cafeName ?? 'the café') : PHONE_BODY}</Body>
      </View>
      <View>
        <PhoneField
          testID="phone-input"
          value={value}
          onChangeText={change}
          helper="10 digits, starting with 3. The +92 is added for you."
          error={error}
          // The preview state shows the screen as drawn, without the keyboard over it.
          autoFocus={!tooSoon}
          returnKeyType="send"
          onSubmitEditing={submit}
        />
        {/* Help is not built yet, so the first version leaves it out. */}
        {firstVersion ? null : <LostNumber onPress={() => router.push('/profile/help' as Href)} />}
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
