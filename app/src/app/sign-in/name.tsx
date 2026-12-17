// Sign in: your name (6.10). Asked once, right after the code, and only when the account has no
// name yet: people who come back go straight on. No photo, email or birthday. Closed here, the
// app asks again at the next start, before anything else (NameGate in the root layout).
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Heading, TextField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useProfile } from '../../lib/profile';
import { cleanName, NAME_MAX, onwardOf, type SignInTrip } from '../../lib/signIn';
import { colors, space } from '../../theme';

export default function SignInNameScreen() {
  const router = useRouter();
  const trip = useLocalSearchParams<SignInTrip>();
  const { status } = useAuth();
  const { state, save } = useProfile();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const onward = onwardOf(trip);
  const goOn = () => {
    if (!onward) router.dismissTo('/' as Href);
    else router.replace(onward as unknown as Href);
  };

  if (status === 'signedOut') return <Redirect href={'/' as Href} />;
  if (status === 'loading' || state.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  // A name is there already: this person has signed in before.
  if (state.status === 'ready' && state.profile.display_name) {
    return <Redirect href={(onward ?? '/') as unknown as Href} />;
  }

  const clean = cleanName(name);

  async function submit() {
    if (!clean || saving) return;
    setSaving(true);
    setFailed(false);
    const ok = await save({ display_name: clean });
    setSaving(false);
    if (ok) goOn();
    else setFailed(true);
  }

  return (
    <FormScreen
      testID="sign-in-name"
      street
      footer={
        <>
          {failed ? <ErrorLine text="Could not save your name. Try again." /> : null}
          <Button
            label={saving ? 'Saving' : 'Continue'}
            onPress={submit}
            disabled={!clean || saving}
            testID="name-continue"
          />
        </>
      }
    >
      {/* The board leaves a back button's height above the headline, with no back button. */}
      <View style={styles.top} />
      <View style={styles.intro}>
        <Heading>What is your name?</Heading>
        <Body color="textMuted">
          Baristas see it when they scan you. It also shows on your reviews and on the leaderboard.
        </Body>
      </View>
      <TextField
        testID="name-input"
        label="Name"
        value={name}
        onChangeText={setName}
        helper="You can change it, or hide from the leaderboard, in Profile."
        maxLength={NAME_MAX}
        autoFocus
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  top: {
    height: 48 - space[6],
  },
  intro: {
    gap: space[3],
  },
});
