// Sign in: your name (6.10). Asked once, right after signing in, and only when neither Google nor
// Apple gave one: people who come back go straight on. No photo, email or birthday. Closed here,
// the app asks again at the next start, before anything else (NameGate in the root layout).
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Heading, TextField } from '../../components/ui';
import { useGoOn, type AfterTrip } from '../../lib/afterSignIn';
import { useAuth } from '../../lib/auth';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { pageRefusal } from '../../lib/pageRefusal';
import { useProfile } from '../../lib/profile';
import { cleanName, NAME_MAX, onwardOf } from '../../lib/signIn';
import { colors, space } from '../../theme';

export default function SignInNameScreen() {
  const { first, ...trip } = useLocalSearchParams<AfterTrip>();
  const { status } = useAuth();
  const { state, save } = useProfile();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const goOn = useGoOn();

  if (status === 'signedOut') return <Redirect href={'/explore' as Href} />;
  if (status === 'loading' || state.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
      </View>
    );
  }
  // A name is there already: this person has signed in before. One given here goes on below.
  if (!saving && state.status === 'ready' && state.profile.display_name) {
    return <Redirect href={(onwardOf(trip) ?? '/explore') as unknown as Href} />;
  }

  const clean = cleanName(name);

  async function submit() {
    if (!clean || saving) return;
    setSaving(true);
    setError(null);
    const done = await save({ display_name: clean });
    if (done.ok) await goOn(trip, { needs: null, first: first === '1' });
    else {
      setError(
        done.reason === 'not_saved'
          ? 'Could not save your name. Try again.'
          : pageRefusal(done.reason),
      );
    }
    setSaving(false);
  }

  return (
    <FormScreen
      testID="sign-in-name"
      street
      footer={
        <>
          {error ? <ErrorLine text={error} /> : null}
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
          {LEADERBOARD_SHOWN
            ? 'Baristas see it when they scan you. It also shows on your reviews and on the leaderboard.'
            : 'Baristas see it when they scan you. It also shows on your reviews.'}
        </Body>
      </View>
      <TextField
        testID="name-input"
        label="Name"
        value={name}
        onChangeText={setName}
        helper={
          LEADERBOARD_SHOWN
            ? 'You can change it, or hide from the leaderboard, in Settings.'
            : 'You can change it in Settings.'
        }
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
