// Set up this phone as a café's counter (D44, canvas 18). An owner, signed in with their own
// number, confirms the café; the phone is registered, the owner is signed out, and the phone opens
// in counter mode from then on.
import { useRouter, type Href } from 'expo-router';
import { Check, Smartphone } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { CounterPage, IconTile } from '../components/counter/CounterPage';
import { ErrorLine } from '../components/ErrorLine';
import { CounterSetupOutline } from '../components/outlines/counter';
import { FooterOutline } from '../components/outlines/parts';
import { SignInGate } from '../components/SignInGate';
import { Body, Button, Heading, Icon, Text } from '../components/ui';
import { useAuth } from '../lib/auth';
import type { OwnedCafe } from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import { borderWidth, colors, radii, space, tapTarget } from '../theme';

const SETUP_FAILED = 'Could not set up the counter. Check your connection and try again.';

type Cafes = { status: 'loading' } | { status: 'ready'; cafes: OwnedCafe[] } | { status: 'error' };

export default function CounterSetupScreen() {
  const router = useRouter();
  const { status, userId } = useAuth();
  const { source, setUp } = useCounter();
  const [cafes, setCafes] = useState<Cafes>({ status: 'loading' });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!source || !userId) return;
    let active = true;
    source.ownedCafes(userId).then(
      (list) => active && setCafes({ status: 'ready', cafes: list }),
      () => active && setCafes({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [source, userId, loadKey]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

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

  const page = (children: ReactNode, footer?: ReactNode) => (
    <CounterPage
      testID="counter-setup"
      title="Counter phone"
      onBack={working ? undefined : back}
      footer={footer}
    >
      {children}
    </CounterPage>
  );

  // Shown while the owner is signed out too, so the sign-in card never flashes.
  if (working) return page(<SettingUp />);
  if (status !== 'signedIn') {
    return page(
      <SignInGate
        title="Sign in as the café owner"
        body="Only a café owner can set up the counter phone."
        next="/counter-setup"
        outline={<CounterSetupOutline />}
      >
        {null}
      </SignInGate>,
    );
  }
  if (cafes.status === 'loading')
    return page(<CounterSetupOutline />, <SetUpButtons onBack={back} />);
  if (cafes.status === 'error') {
    return page(
      <>
        <ErrorLine text="Could not load your cafés. Check your connection and try again." />
        <Button
          variant="secondary"
          label="Try again"
          onPress={() => {
            setCafes({ status: 'loading' });
            setLoadKey((key) => key + 1);
          }}
        />
      </>,
    );
  }

  const chosen = cafes.cafes.find((cafe) => cafe.cafeId === chosenId) ?? cafes.cafes[0];
  if (!chosen) {
    return page(
      <View style={styles.section} testID="counter-setup-not-owner">
        <Heading level="section">Only a café owner can do this</Heading>
        <Body color="textMuted">
          If you own a café on Commotion, ask the Commotion team to add you as its owner.
        </Body>
      </View>,
    );
  }

  return page(
    <>
      <IconTile icon={Smartphone} />
      <Heading testID="counter-setup-confirm">
        {`Set up as the counter for ${chosen.cafeName}`}
      </Heading>
      <Body color="textMuted">
        {`Baristas at ${chosen.cafeName} will tap their name and enter their PIN on this phone. You will be signed out here, so owner actions stay on your own phone.`}
      </Body>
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
    </>,
    <>
      {error ? <ErrorLine text={error} testID="counter-setup-error" /> : null}
      <Button
        testID="counter-setup-confirm-button"
        label="Continue"
        onPress={() => onSetUp(chosen)}
      />
      <Button variant="secondary" label="Back" onPress={back} />
    </>,
  );
}

/** The counter is being made: this is work under way, not a page being read. */
function SettingUp() {
  const label = 'Setting up the counter';
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.text} accessibilityLabel={label} />
      <Body small color="textMuted">
        {label}
      </Body>
    </View>
  );
}

/** The buttons, before there is a café to set up: Back works already. */
const SetUpButtons = ({ onBack }: { onBack: () => void }) => (
  <>
    <FooterOutline name="your cafés" words={68} />
    <Button variant="secondary" label="Back" onPress={onBack} />
  </>
);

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
    minHeight: tapTarget.staff,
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
