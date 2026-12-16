// Turning counter mode off (canvas 20a) and what the phone says once it is off (20b). Only an
// owner of the café can, signed in with their own number on this phone for just as long as it takes.
import { useRouter } from 'expo-router';
import { CircleAlert, Power } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '../../lib/auth';
import { counterCopy, isOwnerOf, type CounterConfig } from '../../lib/counter';
import { useCounter } from '../../lib/counterMode';
import type { CounterSource } from '../../lib/counterSource';
import { useIdleLock } from '../../lib/useIdleLock';
import { borderWidth, colors, radii, space } from '../../theme';
import { signInHref } from '../SignInGate';
import { Body, Button, Heading, Icon } from '../ui';
import { CounterPage, IconTile } from './CounterPage';
import { useCounterBack } from './useCounterBack';

function TurnOffPage({
  cafeName,
  onActivity,
  onKeep,
  keepDisabled = false,
  children,
  action,
  testID,
}: {
  cafeName: string;
  onActivity: () => void;
  /** Back, "Keep counter mode" and Android Back all do this. */
  onKeep: () => void;
  keepDisabled?: boolean;
  children: ReactNode;
  action?: ReactNode;
  testID: string;
}) {
  const keep = () => {
    if (!keepDisabled) onKeep();
  };
  useCounterBack(keep);
  return (
    <CounterPage
      testID="counter"
      cafeName={cafeName}
      title="Counter mode"
      onBack={keep}
      onActivity={onActivity}
      footer={
        <>
          {action}
          <Button
            testID="counter-keep"
            variant="secondary"
            label="Keep counter mode"
            disabled={keepDisabled}
            onPress={keep}
          />
        </>
      }
    >
      <IconTile icon={Power} />
      <Heading testID={testID}>Turn off counter mode</Heading>
      {children}
    </CounterPage>
  );
}

/** Nobody is signed in: an owner has to be. */
export function TurnOffSignIn({
  cafeName,
  onActivity,
  onKeep,
}: {
  cafeName: string;
  onActivity: () => void;
  onKeep: () => void;
}) {
  const router = useRouter();
  return (
    <TurnOffPage
      testID="counter-turn-off-help"
      cafeName={cafeName}
      onActivity={onActivity}
      onKeep={onKeep}
      action={
        <Button
          testID="counter-owner-sign-in"
          size="staff"
          label="Sign in as owner"
          onPress={() => router.push(signInHref())}
        />
      }
    >
      <Body color="textMuted">
        {`Only an owner of ${cafeName} can turn off counter mode. Sign in with your own number; you are signed out again when you finish.`}
      </Body>
    </TurnOffPage>
  );
}

type OwnerCheck = 'loading' | 'owner' | 'notOwner' | 'error';

/** Someone signed in on the counter phone: an owner turns it off, anyone else is refused. */
export function TurnOffConfirm({
  source,
  config,
}: {
  source: CounterSource;
  config: CounterConfig;
}) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { turnOff } = useCounter();
  const [check, setCheck] = useState<OwnerCheck>('loading');
  const [checkKey, setCheckKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    isOwnerOf(source, config.cafeId)
      .then((owner) => active && setCheck(owner ? 'owner' : 'notOwner'))
      .catch(() => active && setCheck('error'));
    return () => {
      active = false;
    };
  }, [source, config.cafeId, checkKey]);

  // The owner's account must not stay signed in on the counter phone.
  const leave = useCallback(() => {
    signOut().catch(() => undefined);
  }, [signOut]);
  const poke = useIdleLock({ active: !busy, onIdle: leave, clock: source });

  async function onTurnOff() {
    setBusy(true);
    setError(null);
    const result = await turnOff();
    if (!result.ok) {
      setBusy(false);
      setError(result.kind === 'network' ? counterCopy.network : counterCopy.other);
    }
  }

  const frame = { cafeName: config.cafeName, onActivity: poke, onKeep: leave };
  switch (check) {
    case 'loading':
      return (
        <TurnOffPage {...frame} testID="counter-owner-check">
          <View style={styles.loading}>
            <ActivityIndicator color={colors.text} accessibilityLabel="Checking your account" />
          </View>
        </TurnOffPage>
      );
    case 'error':
      return (
        <TurnOffPage
          {...frame}
          testID="counter-owner-check"
          action={
            <Button
              size="staff"
              label="Try again"
              onPress={() => {
                setCheck('loading');
                setCheckKey((key) => key + 1);
              }}
            />
          }
        >
          <AlertBox text={counterCopy.network} />
        </TurnOffPage>
      );
    case 'notOwner':
      return (
        <TurnOffPage
          {...frame}
          testID="counter-not-owner"
          action={
            <Button
              testID="counter-owner-sign-in"
              size="staff"
              label="Sign in as owner"
              onPress={() => {
                leave();
                router.push(signInHref());
              }}
            />
          }
        >
          <AlertBox text="This account cannot turn off counter mode." />
        </TurnOffPage>
      );
    case 'owner':
      return (
        <TurnOffPage
          {...frame}
          testID="counter-owner"
          keepDisabled={busy}
          action={
            <Button
              testID="counter-confirm-turn-off"
              size="staff"
              label={busy ? 'Turning off' : 'Turn off counter mode'}
              disabled={busy}
              onPress={onTurnOff}
            />
          }
        >
          <Body color="textMuted">
            {`This phone stops being the counter for ${config.cafeName}. Baristas will not be able to unlock it, and you will be signed out.`}
          </Body>
          {error ? <AlertBox text={error} /> : null}
        </TurnOffPage>
      );
  }
}

/**
 * Counter mode is off (canvas 20b): an owner or the Commotion team turned it off somewhere else and the
 * phone has just found out, or an owner did it here a moment ago (`here`).
 */
export function TurnedOff({ cafeName, here = false }: { cafeName: string; here?: boolean }) {
  const { leave } = useCounter();
  const go = () => void leave(here ? undefined : '/sign-in');
  useCounterBack(here ? go : null);
  return (
    <CounterPage
      testID={here ? 'counter-ended' : 'counter-revoked'}
      top={space[14]}
      footer={
        <Button
          testID={here ? 'counter-ended-home' : 'counter-revoked-continue'}
          label={here ? 'Go to Home' : 'Sign in'}
          onPress={go}
        />
      }
    >
      <IconTile icon={Power} tone="textMuted" />
      <Heading>
        {here ? 'You turned off counter mode' : 'This phone is no longer the counter'}
      </Heading>
      <Body color="textMuted">
        {here
          ? `This phone is no longer the counter for ${cafeName}, and you are signed out. An owner can set it up again from Profile.`
          : `The counter phone for ${cafeName} was turned off by an owner or the Commotion team. An owner can set it up again from Profile.`}
      </Body>
    </CounterPage>
  );
}

/** A refusal in a box of its own (canvas 20a, not an owner). */
function AlertBox({ text }: { text: string }) {
  return (
    <View accessible accessibilityRole="alert" accessibilityLabel={text} style={styles.alert}>
      <Icon icon={CircleAlert} color="danger" />
      <Body style={styles.alertText}>{text}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
  alert: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: space[3],
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.danger,
    borderRadius: radii.inner,
  },
  alertText: {
    flex: 1,
  },
});
