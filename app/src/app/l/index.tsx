// Type a code from the Commotion team: the other way in for a one-time link that did not open the
// app. Opened from Settings.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Heading, TextField, useLargeText } from '../../components/ui';
import { LINK_CODE_LENGTH, linkCodeIn } from '../../data';
import { groupShortCode } from '../../lib/shortCode';
import { useShortPhone } from '../../lib/useShortPhone';

export default function TypeLinkCodeScreen() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const whole = code.length === LINK_CODE_LENGTH;
  // On a short phone, or with large text, the words over the field fill what the keyboard leaves of the
  // screen: they are read first, and the keyboard comes with a tap on the field.
  const short = useShortPhone();
  const large = useLargeText();

  const open = () => {
    if (whole) router.push({ pathname: '/l/[code]', params: { code } } as unknown as Href);
  };
  return (
    <FormScreen
      testID="link-code"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
      footer={
        <Button label="See what it does" onPress={open} disabled={!whole} testID="link-code-open" />
      }
    >
      <Heading accessibilityRole="header">Type your code</Heading>
      <Body color="textMuted">
        The Commotion team sends a code to café owners, baristas and organisers. It works once.
        Nothing happens until you have seen what it does and accepted.
      </Body>
      <TextField
        testID="link-code-input"
        label="Code"
        value={groupShortCode(code)}
        onChangeText={(text) => setCode(linkCodeIn(text))}
        helper="12 letters and numbers, like K7P4-8QMX-2RTN."
        tabular
        autoFocus={!short && !large}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        returnKeyType="done"
        onSubmitEditing={open}
      />
    </FormScreen>
  );
}
