// Set up this phone as a café's counter (D44). An owner, signed in with their own number,
// confirms the café; the phone is registered, the owner is signed out, and the phone opens in
// counter mode from then on.
import { useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../components/ErrorLine';
import { FormScreen } from '../components/FormScreen';
import { SignInGate } from '../components/SignInGate';
import { Body, Button, Heading, Icon, Text } from '../components/ui';
import { useAuth } from '../lib/auth';
import { fetchOwnedCafes, type OwnedCafe } from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import { borderWidth, colors, radii, space, tapTarget } from '../theme';

const SETUP_FAILED = 'Could not set up the counter. Check your connection and try again.';

export default function CounterSetupScreen() {
  const router = useRouter();
  const { setUp } = useCounter();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSetUp(cafe: OwnedCafe) {
    setWorking(true);
    setError(null);
    const result = await setUp(cafe);
    // On success the counter gate opens the counter screen.
    if (!result.ok) {
      setWorking(false);
      setError(SETUP_FAILED);
    }
  }

  return (
    <FormScreen
      testID="counter-setup"
      title="Counter phone"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
    >
      {working ? (
        // Shown while the owner is signed out, so the sign-in card never flashes.
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} accessibilityLabel="Setting up the counter" />
          <Body small color="textMuted">
            Setting up the counter
          </Body>
        </View>
      ) : (
        <SignInGate
          title="Sign in as the café owner"
          body="Only a café owner can set up the counter phone."
          next="/counter-setup"
        >
          <SetupBody error={error} onSetUp={onSetUp} />
        </SignInGate>
      )}
    </FormScreen>
  );
}

type Cafes = { status: 'loading' } | { status: 'ready'; cafes: OwnedCafe[] } | { status: 'error' };

function SetupBody({
  error,
  onSetUp,
}: {
  error: string | null;
  onSetUp: (cafe: OwnedCafe) => void;
}) {
  const { client, userId } = useAuth();
  const [cafes, setCafes] = useState<Cafes>({ status: 'loading' });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load =
      client && userId
        ? fetchOwnedCafes(client, userId)
        : Promise.reject(new Error('not signed in'));
    load
      .then((list) => active && setCafes({ status: 'ready', cafes: list }))
      .catch(() => active && setCafes({ status: 'error' }));
    return () => {
      active = false;
    };
  }, [client, userId, loadKey]);

  if (cafes.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Loading your cafés" />
      </View>
    );
  }
  if (cafes.status === 'error') {
    return (
      <View style={styles.section}>
        <ErrorLine text="Could not load your cafés. Check your connection and try again." />
        <Button
          variant="secondary"
          label="Try again"
          onPress={() => {
            setCafes({ status: 'loading' });
            setLoadKey((key) => key + 1);
          }}
        />
      </View>
    );
  }
  if (cafes.cafes.length === 0) {
    return (
      <View style={styles.section} testID="counter-setup-not-owner">
        <Heading level="section">Only a café owner can do this</Heading>
        <Body color="textMuted">
          If you own a café on Caffe, ask the Caffe team to add you as its owner.
        </Body>
      </View>
    );
  }

  const chosen = cafes.cafes.find((cafe) => cafe.cafeId === chosenId) ?? cafes.cafes[0];
  if (!chosen) return null;
  return (
    <View style={styles.section} testID="counter-setup-confirm">
      <View style={styles.heading}>
        <Heading level="section">Set up this phone as the counter</Heading>
        <Body color="textMuted">
          {`Baristas at ${chosen.cafeName} will tap their name and enter their PIN on this phone. You will be signed out here, so owner actions stay on your own phone.`}
        </Body>
      </View>

      {cafes.cafes.length > 1 ? (
        <View style={styles.choices} accessibilityRole="radiogroup">
          {cafes.cafes.map((cafe) => (
            <CafeChoice
              key={cafe.cafeId}
              cafe={cafe}
              selected={cafe.cafeId === chosen.cafeId}
              onPress={() => setChosenId(cafe.cafeId)}
            />
          ))}
        </View>
      ) : null}

      <Body small color="textMuted">
        To turn counter mode off later, sign in on this phone again as an owner, or ask the Caffe
        team.
      </Body>

      {error ? <ErrorLine text={error} testID="counter-setup-error" /> : null}

      <Button
        testID="counter-setup-confirm-button"
        label={`Set up as the counter for ${chosen.cafeName}`}
        onPress={() => onSetUp(chosen)}
      />
    </View>
  );
}

function CafeChoice({
  cafe,
  selected,
  onPress,
}: {
  cafe: OwnedCafe;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={cafe.cafeName}
      onPress={onPress}
      style={[styles.choice, selected ? styles.choiceSelected : null]}
    >
      <Text weight={selected ? 'semibold' : 'regular'} style={styles.choiceText}>
        {cafe.cafeName}
      </Text>
      {selected ? <Icon icon={Check} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space[5],
  },
  heading: {
    gap: space[2],
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
    gap: space[3],
  },
  choices: {
    gap: space[2],
  },
  choice: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  choiceSelected: {
    borderColor: colors.text,
  },
  choiceText: {
    flex: 1,
  },
});
