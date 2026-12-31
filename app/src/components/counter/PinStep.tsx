// One person's PIN (canvas 19b): four dots, the pad, and between them what the server said. A
// block is that person's own; the pad comes back by itself when their five minutes are up. It opens
// a shift, or turns counter mode off when an owner is asked for theirs (15.2).
import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  blockEnds,
  counterCopy,
  turnOffCopy,
  type CounterStaffMember,
  type PinProblem,
} from '../../lib/counter';
import { useCounterNow, type CounterSource } from '../../lib/counterSource';
import { haptics } from '../../lib/haptics';
import { buttonHeight, space } from '../../theme';
import { PIN_LENGTH, PinDots, PinPad } from '../PinPad';
import { Body, Button, Icon, Text, useLargeText } from '../ui';
import { CounterPage } from './CounterPage';
import { InitialsCircle } from './InitialsCircle';
import { ROOMY_HEIGHT } from './PinnedActions';

/** What the server said to a PIN. What it was for is done by `check`, before it answers ok. */
export type PinAnswer = { status: 'ok' } | { status: 'notOwner' } | PinProblem;

export function PinStep({
  source,
  cafeName,
  member,
  turnsOff = false,
  check,
  tryPin,
  blockedUntil,
  onBlocked,
  onActivity,
  onBack,
  onRevoked,
  onRefused,
}: {
  source: CounterSource;
  cafeName: string;
  member: CounterStaffMember;
  /** The PIN turns counter mode off. Otherwise it opens a shift. */
  turnsOff?: boolean;
  check: (pin: string) => Promise<PinAnswer>;
  /** A PIN to try on opening, as if it had been typed (boards of the preview page). */
  tryPin?: string;
  /** When their last block here ends, on the counter's clock. */
  blockedUntil: number | null;
  onBlocked: (until: number) => void;
  onActivity: () => void;
  onBack: () => void;
  onRevoked: () => void;
  /** They are no longer on the staff, or no longer an owner where that is asked. */
  onRefused: (why: 'notStaff' | 'notOwner') => void;
}) {
  const { height } = useWindowDimensions();
  const large = useLargeText();
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noPin, setNoPin] = useState(false);
  const now = useCounterNow(blockedUntil !== null);
  const blocked = blockedUntil !== null && blockedUntil > now;
  const who = `PIN for ${member.displayName}`;
  const copy = turnsOff ? turnOffCopy : counterCopy;

  async function submit(value: string) {
    setChecking(true);
    const result = await check(value);
    setChecking(false);
    setPin('');
    switch (result.status) {
      case 'ok':
        return;
      case 'notOwner':
        onRefused('notOwner');
        return;
      case 'wrongPin':
        haptics.warning();
        setError(copy.wrongPin(result.attemptsLeft));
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
        else if (result.kind === 'notStaff') onRefused('notStaff');
        else setError(result.kind === 'network' ? copy.network : copy.other);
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
    const text = turnsOff ? turnOffCopy.noPin(member.displayName) : counterCopy.noPin;
    message = <Message testID="counter-no-pin" tone="text" text={text} />;
  } else if (error) {
    message = <Message testID="counter-pin-error" tone="danger" text={error} />;
  } else if (checking) {
    message = (
      <Body small color="textMuted" accessibilityLiveRegion="polite">
        Checking
      </Body>
    );
  } else if (turnsOff) {
    message = (
      <Body small color="textMuted" style={styles.hint} testID="counter-owners-only">
        {turnOffCopy.ownersOnly}
      </Body>
    );
  }

  const stuck = blocked || noPin;
  const roomy = height >= ROOMY_HEIGHT;
  // Where there is little room, what stands above the pad is whose PIN it is, the dots and what was
  // said: the picture goes, and the owner's other way comes after them.
  const tight = large || !roomy;
  // At the start of a shift the name is in the title. With the largest text on a low phone the picture
  // makes room for the four dots, the only sign that a digit was taken.
  // With the largest text on a low phone the pad of somebody who is blocked goes, or the reason would
  // stand under it.
  const padGoes = noPin || (blocked && large && !roomy);
  const otherWay =
    turnsOff && !stuck ? (
      <Body small color="textMuted" style={styles.hint}>
        {turnOffCopy.otherWay}
      </Body>
    ) : null;
  return (
    <CounterPage
      testID="counter"
      cafeName={cafeName}
      title={turnsOff ? 'Turn off counter mode' : who}
      onBack={onBack}
      onActivity={onActivity}
      top={space[2]}
      pinned
      saying={stuck || error !== null}
      footer={
        // The pad stands at the foot of the screen, in reach of the thumb (15.9), also with the
        // largest text: then the words are above it, and they scroll.
        <>
          {padGoes ? null : (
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
          ) : otherWay ? (
            tight ? null : (
              otherWay
            )
          ) : roomy ? (
            // The pad stays where it is when the button comes.
            <View style={styles.room} />
          ) : null}
        </>
      }
    >
      <View style={styles.who} testID="counter-pin">
        {(turnsOff ? tight : large && !roomy) ? null : (
          <InitialsCircle name={member.displayName} size={56} />
        )}
        {turnsOff ? (
          <Text weight="semibold" style={styles.hint}>
            {who}
          </Text>
        ) : null}
        {noPin ? null : <PinDots testID="pin-pad-dots" label={who} value={pin} hidden={blocked} />}
      </View>
      <View style={styles.message}>{message}</View>
      {tight && !error ? otherWay : null}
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
  hint: {
    textAlign: 'center',
  },
  room: {
    height: buttonHeight.regular,
  },
});
