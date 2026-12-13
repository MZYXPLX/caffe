// Counter mode (D44): the café's shared counter phone. No tab bar; the burgundy staff band shows
// "Staff mode" and the café name. A barista taps their name, enters their PIN and gets a shift;
// the phone locks back to the name list on End shift or after 10 minutes without a touch.
// Scanning and punches come in M3 and M4.
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, LogOut, Power } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorLine } from '../components/ErrorLine';
import { PIN_LENGTH, PinPad } from '../components/PinPad';
import { signInHref } from '../components/SignInGate';
import { Body, Button, Card, Heading, Icon, Label, StaffBand, Text } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  counterCopy,
  fetchCounterStaff,
  isOwnerOf,
  lockCounter,
  unlockCounter,
  type CounterConfig,
  type CounterStaffMember,
  type Shift,
} from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import { useIdleLock } from '../lib/useIdleLock';
import {
  borderWidth,
  colors,
  PRESSED_SCALE,
  radii,
  screenGutter,
  space,
  tapTarget,
} from '../theme';

export default function CounterScreen() {
  const counter = useCounter();
  const { status } = useAuth();
  // The counter gate moves the app off this screen when the phone is not a counter.
  if (counter.mode !== 'on') return null;
  // Someone signed in on the counter phone: only an owner turning counter mode off does that.
  return status === 'signedIn' ? (
    <OwnerTurnOff config={counter.config} />
  ) : (
    <CounterFlow config={counter.config} />
  );
}

function CounterFrame({
  cafeName,
  onActivity,
  children,
  testID,
}: {
  cafeName: string;
  onActivity: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen} onTouchStart={onActivity} testID={testID}>
      <StaffBand cafeName={cafeName} testID="counter-band" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[8] },
        ]}
      >
        {children}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Signed out: the name list, the PIN pad and the shift.
// ---------------------------------------------------------------------------

type Step =
  | { name: 'list' }
  | { name: 'pin'; member: CounterStaffMember }
  | { name: 'shift'; shift: Shift }
  | { name: 'turnOff' };

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; staff: CounterStaffMember[] }
  | { status: 'error' }
  | { status: 'revoked' };

function CounterFlow({ config }: { config: CounterConfig }) {
  const { client } = useAuth();
  const { renameCafe } = useCounter();
  const [step, setStep] = useState<Step>({ name: 'list' });
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [listKey, setListKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = client
      ? fetchCounterStaff(client, config.secret)
      : Promise.resolve({ ok: false as const, kind: 'other' as const });
    load.then((result) => {
      if (!active) return;
      if (result.ok) {
        renameCafe(result.cafeName);
        setList({ status: 'ready', staff: result.staff });
      } else {
        setList({ status: result.kind === 'notCounter' ? 'revoked' : 'error' });
      }
    });
    return () => {
      active = false;
    };
  }, [client, config.secret, renameCafe, listKey]);

  /** Back to the name list, fetched again so staff changes show. */
  const toList = useCallback((message: string | null) => {
    setNotice(message);
    setStep({ name: 'list' });
    setList({ status: 'loading' });
    setListKey((key) => key + 1);
  }, []);

  const endShift = useCallback(
    (message: string) => {
      if (step.name === 'shift' && client) lockCounter(client, step.shift.token);
      toList(message);
    },
    [step, client, toList],
  );

  const poke = useIdleLock({
    active: step.name !== 'list' && list.status !== 'revoked',
    onIdle: () => endShift(counterCopy.idle),
  });

  // Android Back: from the PIN pad or the turn-off help, back to the name list.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step.name !== 'pin' && step.name !== 'turnOff') return false;
      setNotice(null);
      setStep({ name: 'list' });
      return true;
    });
    return () => subscription.remove();
  }, [step.name]);

  let body: ReactNode;
  if (list.status === 'revoked') {
    body = <Revoked cafeName={config.cafeName} />;
  } else if (step.name === 'pin') {
    body = (
      <PinStep
        config={config}
        member={step.member}
        onBack={() => {
          setNotice(null);
          setStep({ name: 'list' });
        }}
        onUnlocked={(shift) => {
          setNotice(null);
          setStep({ name: 'shift', shift });
        }}
        onRevoked={() => setList({ status: 'revoked' })}
        onNotStaff={() => toList(counterCopy.notStaff)}
      />
    );
  } else if (step.name === 'shift') {
    body = <ShiftHome shift={step.shift} onEnd={() => endShift(counterCopy.shiftEnded)} />;
  } else if (step.name === 'turnOff') {
    body = <TurnOffHelp cafeName={config.cafeName} onBack={() => setStep({ name: 'list' })} />;
  } else {
    body = (
      <NameList
        list={list}
        notice={notice}
        onPick={(member) => {
          setNotice(null);
          setStep({ name: 'pin', member });
        }}
        onRetry={() => toList(null)}
        onTurnOff={() => {
          setNotice(null);
          setStep({ name: 'turnOff' });
        }}
      />
    );
  }

  return (
    <CounterFrame cafeName={config.cafeName} onActivity={poke} testID="counter">
      {body}
    </CounterFrame>
  );
}

function NameList({
  list,
  notice,
  onPick,
  onRetry,
  onTurnOff,
}: {
  list: ListState;
  notice: string | null;
  onPick: (member: CounterStaffMember) => void;
  onRetry: () => void;
  onTurnOff: () => void;
}) {
  return (
    <View style={styles.section} testID="counter-names">
      <View style={styles.heading}>
        <Heading level="section">Tap your name</Heading>
        <Body small color="textMuted">
          Then enter your 4-digit PIN.
        </Body>
      </View>

      {notice ? (
        <Body small color="textMuted" accessibilityLiveRegion="polite" testID="counter-notice">
          {notice}
        </Body>
      ) : null}

      {list.status === 'loading' ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} accessibilityLabel="Loading the staff list" />
        </View>
      ) : list.status === 'error' ? (
        <View style={styles.section}>
          <ErrorLine text="Could not load the staff list. Check the connection and try again." />
          <Button variant="secondary" size="staff" label="Try again" onPress={onRetry} />
        </View>
      ) : list.status === 'ready' && list.staff.length === 0 ? (
        <Body color="textMuted">No staff yet. The Caffe team adds staff and sets their PINs.</Body>
      ) : list.status === 'ready' ? (
        <View style={styles.names}>
          {list.staff.map((member) => (
            <NameRow key={member.id} member={member} onPress={() => onPick(member)} />
          ))}
        </View>
      ) : null}

      <Button
        testID="counter-turn-off"
        variant="quiet"
        size="regular"
        label="Turn off counter mode"
        onPress={onTurnOff}
      />
    </View>
  );
}

function NameRow({ member, onPress }: { member: CounterStaffMember; onPress: () => void }) {
  return (
    <Pressable
      testID={`counter-name-${member.id}`}
      accessibilityRole="button"
      accessibilityLabel={
        member.role === 'owner' ? `${member.displayName}, owner` : member.displayName
      }
      onPress={onPress}
      style={({ pressed }) => [
        styles.nameRow,
        pressed
          ? { backgroundColor: colors.surfaceInner, transform: [{ scale: PRESSED_SCALE }] }
          : null,
      ]}
    >
      <View style={styles.nameText}>
        <Text weight="semibold">{member.displayName}</Text>
        {member.role === 'owner' ? (
          <Text variant="small" color="textMuted">
            Owner
          </Text>
        ) : null}
      </View>
      <Icon icon={ChevronRight} color="textMuted" />
    </Pressable>
  );
}

function PinStep({
  config,
  member,
  onBack,
  onUnlocked,
  onRevoked,
  onNotStaff,
}: {
  config: CounterConfig;
  member: CounterStaffMember;
  onBack: () => void;
  onUnlocked: (shift: Shift) => void;
  onRevoked: () => void;
  onNotStaff: () => void;
}) {
  const { client } = useAuth();
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(value: string) {
    if (!client) {
      setError(counterCopy.other);
      return;
    }
    setChecking(true);
    const result = await unlockCounter(client, config.secret, member, value);
    setChecking(false);
    setPin('');
    switch (result.status) {
      case 'ok':
        onUnlocked(result.shift);
        return;
      case 'wrongPin':
        setError(counterCopy.wrongPin(result.attemptsLeft));
        return;
      case 'locked':
        setError(counterCopy.locked(result.lockedUntil));
        return;
      case 'noPin':
        setError(counterCopy.noPin);
        return;
      case 'error':
        if (result.kind === 'notCounter') onRevoked();
        else if (result.kind === 'notStaff') onNotStaff();
        else setError(result.kind === 'network' ? counterCopy.network : counterCopy.other);
    }
  }

  return (
    <View style={styles.section} testID="counter-pin">
      <Button
        variant="quiet"
        size="regular"
        icon={ChevronLeft}
        label="Back"
        onPress={onBack}
        style={styles.back}
        testID="counter-pin-back"
      />
      <View style={styles.heading}>
        <Heading level="section">{member.displayName}</Heading>
        <Body small color="textMuted">
          Enter your 4-digit PIN.
        </Body>
      </View>
      <PinPad
        testID="pin-pad"
        label={`PIN for ${member.displayName}`}
        value={pin}
        disabled={checking}
        onChange={(next) => {
          setPin(next);
          setError(null);
          if (next.length === PIN_LENGTH) submit(next);
        }}
      />
      {checking ? (
        <Body small color="textMuted" accessibilityLiveRegion="polite">
          Checking
        </Body>
      ) : null}
      {error ? <ErrorLine text={error} testID="counter-pin-error" /> : null}
    </View>
  );
}

function ShiftHome({ shift, onEnd }: { shift: Shift; onEnd: () => void }) {
  return (
    <View style={styles.section} testID="counter-shift">
      <View style={styles.heading}>
        <Label color="textMuted">On shift</Label>
        <Heading level="section">{shift.displayName}</Heading>
      </View>
      <Card bordered style={styles.placeholder}>
        <Body color="textMuted">Scanner comes next</Body>
      </Card>
      <Button
        testID="counter-end-shift"
        variant="secondary"
        size="staff"
        icon={LogOut}
        label="End shift"
        onPress={onEnd}
      />
    </View>
  );
}

function TurnOffHelp({ cafeName, onBack }: { cafeName: string; onBack: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.section} testID="counter-turn-off-help">
      <View style={styles.heading}>
        <Heading level="section">Turn off counter mode</Heading>
        <Body color="textMuted">
          {`Only an owner of ${cafeName} can turn off counter mode. Sign in with your own number; you are signed out again when you finish.`}
        </Body>
      </View>
      <Button
        testID="counter-owner-sign-in"
        size="staff"
        label="Sign in as owner"
        onPress={() => router.push(signInHref())}
      />
      <Button variant="quiet" size="regular" label="Back" onPress={onBack} />
    </View>
  );
}

function Revoked({ cafeName }: { cafeName: string }) {
  const { forget } = useCounter();
  return (
    <View style={styles.section} testID="counter-revoked">
      <View style={styles.heading}>
        <Heading level="section">This phone is no longer the counter</Heading>
        <Body color="textMuted">
          {`The counter phone for ${cafeName} was turned off by an owner or the Caffe team. An owner can set it up again from Profile.`}
        </Body>
      </View>
      <Button testID="counter-revoked-continue" size="staff" label="Continue" onPress={forget} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Signed in: an owner turning counter mode off.
// ---------------------------------------------------------------------------

type OwnerCheck = 'loading' | 'owner' | 'notOwner' | 'error';

function OwnerTurnOff({ config }: { config: CounterConfig }) {
  const { client, signOut } = useAuth();
  const { turnOff } = useCounter();
  const [check, setCheck] = useState<OwnerCheck>('loading');
  const [checkKey, setCheckKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const ask = client ? isOwnerOf(client, config.cafeId) : Promise.reject(new Error('no client'));
    ask
      .then((owner) => active && setCheck(owner ? 'owner' : 'notOwner'))
      .catch(() => active && setCheck('error'));
    return () => {
      active = false;
    };
  }, [client, config.cafeId, checkKey]);

  const leave = useCallback(() => {
    signOut().catch(() => undefined);
  }, [signOut]);

  // The owner's account must not stay signed in on the counter phone.
  const poke = useIdleLock({ active: true, onIdle: leave });

  async function onTurnOff() {
    setBusy(true);
    setError(null);
    const result = await turnOff();
    if (!result.ok) {
      setBusy(false);
      setError(result.kind === 'network' ? counterCopy.network : counterCopy.other);
    }
  }

  let body: ReactNode;
  if (check === 'loading') {
    body = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Checking your account" />
      </View>
    );
  } else if (check === 'error') {
    body = (
      <View style={styles.section}>
        <ErrorLine text={counterCopy.network} />
        <Button
          variant="secondary"
          size="staff"
          label="Try again"
          onPress={() => {
            setCheck('loading');
            setCheckKey((key) => key + 1);
          }}
        />
        <Button variant="quiet" size="regular" label="Sign out" onPress={leave} />
      </View>
    );
  } else if (check === 'notOwner') {
    body = (
      <View style={styles.section} testID="counter-not-owner">
        <View style={styles.heading}>
          <Heading level="section">This account cannot turn off counter mode</Heading>
          <Body color="textMuted">{`Only an owner of ${config.cafeName} can turn off counter mode.`}</Body>
        </View>
        <Button testID="counter-sign-out" size="staff" label="Sign out" onPress={leave} />
      </View>
    );
  } else {
    body = (
      <View style={styles.section} testID="counter-owner">
        <View style={styles.heading}>
          <Heading level="section">Turn off counter mode</Heading>
          <Body color="textMuted">
            {`This phone stops being the counter for ${config.cafeName}. Baristas will not be able to unlock it, and you will be signed out.`}
          </Body>
        </View>
        {error ? <ErrorLine text={error} /> : null}
        <Button
          testID="counter-confirm-turn-off"
          variant="destructive"
          size="staff"
          icon={Power}
          label={busy ? 'Turning off' : 'Turn off counter mode'}
          disabled={busy}
          onPress={onTurnOff}
        />
        <Button
          testID="counter-keep"
          variant="secondary"
          size="staff"
          label="Keep counter mode"
          disabled={busy}
          onPress={leave}
        />
      </View>
    );
  }

  return (
    <CounterFrame cafeName={config.cafeName} onActivity={poke} testID="counter">
      {body}
    </CounterFrame>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingTop: space[6],
  },
  section: {
    gap: space[5],
  },
  heading: {
    gap: space[1],
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
  },
  names: {
    gap: space[3],
  },
  nameRow: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
    paddingVertical: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  nameText: {
    flex: 1,
  },
  back: {
    alignSelf: 'flex-start',
    marginLeft: -space[3],
  },
  placeholder: {
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
