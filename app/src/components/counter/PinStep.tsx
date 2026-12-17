// One person's PIN (canvas 19b): four dots, the pad, and between them what the server said. A
// block is that person's own; the pad comes back by itself when their five minutes are up.
import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  blockEnds,
  counterCopy,
  unlockCounter,
  type CounterConfig,
  type CounterStaffMember,
  type Shift,
} from '../../lib/counter';
import { useCounterNow, type CounterSource } from '../../lib/counterSource';
import { haptics } from '../../lib/haptics';
import { buttonHeight, space } from '../../theme';
import { PIN_LENGTH, PinDots, PinPad } from '../PinPad';
import { Body, Button, Icon } from '../ui';
import { CounterPage } from './CounterPage';
import { InitialsCircle } from './InitialsCircle';

/** Shorter windows give up the room kept under the pad for "Back to names". */
const ROOMY_HEIGHT = 760;

export function PinStep({
  source,
  config,
  member,
  tryPin,
  blockedUntil,
  onBlocked,
  onActivity,
  onBack,
  onUnlocked,
  onRevoked,
  onNotStaff,
}: {
  source: CounterSource;
  config: CounterConfig;
  member: CounterStaffMember;
  /** A PIN to try on opening, as if it had been typed (boards of the preview page). */
  tryPin?: string;
  /** When their last block here ends, on the counter's clock. */
  blockedUntil: number | null;
  onBlocked: (until: number) => void;
  onActivity: () => void;
  onBack: () => void;
  onUnlocked: (shift: Shift) => void;
  onRevoked: () => void;
  onNotStaff: () => void;
}) {
  const { height } = useWindowDimensions();
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noPin, setNoPin] = useState(false);
  const now = useCounterNow(blockedUntil !== null);
  const blocked = blockedUntil !== null && blockedUntil > now;
  const title = `PIN for ${member.displayName}`;

  async function submit(value: string) {
    setChecking(true);
    const result = await unlockCounter(source, config.secret, member, value);
    setChecking(false);
    setPin('');
    switch (result.status) {
      case 'ok':
        onUnlocked(result.shift);
        return;
      case 'wrongPin':
        haptics.warning();
        setError(counterCopy.wrongPin(result.attemptsLeft));
        return;
      case 'locked':
        haptics.warning();
        onBlocked(blockEnds(result.lockedUntil, source.now()));
        return;
      case 'noPin':
        setNoPin(true);
        return;
      case 'error':
        if (result.kind === 'notCounter') onRevoked();
        else if (result.kind === 'notStaff') onNotStaff();
        else setError(result.kind === 'network' ? counterCopy.network : counterCopy.other);
    }
  }

  const submitting = useRef(submit);
  useEffect(() => {
    submitting.current = submit;
  });
  useEffect(() => {
    if (!tryPin) return;
    const timer = setTimeout(() => void submitting.current(tryPin), 0);
    return () => clearTimeout(timer);
  }, [tryPin]);

  let message: ReactNode = null;
  if (blocked) {
    message = (
      <Message
        testID="counter-pin-blocked"
        tone="caution"
        text={counterCopy.locked(blockedUntil, now)}
      />
    );
  } else if (noPin) {
    message = <Message testID="counter-no-pin" tone="text" text={counterCopy.noPin} />;
  } else if (error) {
    message = <Message testID="counter-pin-error" tone="danger" text={error} />;
  } else if (checking) {
    message = (
      <Body small color="textMuted" accessibilityLiveRegion="polite">
        Checking
      </Body>
    );
  }

  const stuck = blocked || noPin;
  return (
    <CounterPage
      testID="counter"
      cafeName={config.cafeName}
      title={title}
      onBack={onBack}
      onActivity={onActivity}
      top={space[2]}
      footer={
        // The pad stands near the foot of the screen, in reach of the thumb (15.9).
        <>
          {noPin ? null : (
            <PinPad
              testID="pin-pad"
              value={pin}
              disabled={checking}
              dimmed={blocked}
              onChange={(next) => {
                setPin(next);
                setError(null);
                if (next.length === PIN_LENGTH) void submit(next);
              }}
            />
          )}
          {stuck ? (
            <Button
              testID="counter-back-to-names"
              variant="secondary"
              label="Back to names"
              onPress={onBack}
            />
          ) : height >= ROOMY_HEIGHT ? (
            // The pad stays where it is when the button comes.
            <View style={styles.room} />
          ) : null}
        </>
      }
    >
      <View style={styles.who} testID="counter-pin">
        <InitialsCircle name={member.displayName} size={56} />
        {noPin ? null : (
          <PinDots testID="pin-pad-dots" label={title} value={pin} hidden={blocked} />
        )}
      </View>
      <View style={styles.message}>{message}</View>
    </CounterPage>
  );
}

function Message({
  text,
  tone,
  testID,
}: {
  text: string;
  tone: 'danger' | 'caution' | 'text';
  testID: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={text}
      style={styles.line}
      testID={testID}
    >
      {tone === 'text' ? null : (
        <Icon icon={CircleAlert} size={tone === 'danger' ? 'alert' : 'inline'} color={tone} />
      )}
      <Body small={tone === 'danger'} color={tone} tabular style={styles.lineText}>
        {text}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  who: {
    alignItems: 'center',
    gap: 10,
  },
  message: {
    minHeight: 48,
    alignItems: 'center',
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[2],
  },
  lineText: {
    flexShrink: 1,
    textAlign: 'center',
  },
  room: {
    height: buttonHeight.regular,
  },
});
