// The 4 digits of a reward, read out by the customer when the camera cannot read their code (10.5): the pad of
// the PIN screen, and the digits over it as they are typed. Good ones open the same screen as a scan, and
// nothing is used up before the barista taps Redeem there.
import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useCounterNow } from '../../lib/counterSource';
import { digitsCopy, digitsWait, type DigitsSaid } from '../../lib/staffCopy';
import { borderWidth, buttonHeight, colors, radii, space } from '../../theme';
import { CounterPage } from '../counter/CounterPage';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { PIN_LENGTH, PinPad } from '../PinPad';
import { Body, Button, Icon, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

export function RewardDigits({
  cafeName,
  now,
  onActivity,
  onTyped,
  tryDigits,
  onBack,
}: {
  cafeName: string;
  /** The counter's clock. */
  now: () => number;
  onActivity: () => void;
  /** Asks the server. Answers what to say here, or nothing once another screen shows. */
  onTyped: (digits: string) => Promise<DigitsSaid | undefined>;
  /** Digits to try on opening, as if they had been typed (boards of the preview page). */
  tryDigits?: string;
  onBack: () => void;
}) {
  const [digits, setDigits] = useState('');
  const [checking, setChecking] = useState(false);
  const [said, setSaid] = useState<DigitsSaid | null>(null);
  /** After too many wrong ones: when this phone may try again. */
  const [until, setUntil] = useState<number | null>(null);
  const time = useCounterNow(until !== null);
  const waits = until !== null && until > time;

  async function submit(value: string) {
    setChecking(true);
    const answer = await onTyped(value);
    setChecking(false);
    if (!answer) return;
    setDigits('');
    setSaid(answer);
    if (answer.waits !== undefined) setUntil(now() + answer.waits * 1000);
  }

  const submitting = useRef(submit);
  useEffect(() => {
    submitting.current = submit;
  });
  useEffect(() => {
    if (!tryDigits) return;
    const timer = setTimeout(() => {
      setDigits(tryDigits);
      void submitting.current(tryDigits);
    }, 0);
    return () => clearTimeout(timer);
  }, [tryDigits]);

  // The wait is over: the pad is back, and what was said about it goes.
  const line = waits
    ? { tone: 'caution' as const, text: digitsWait(until - time) }
    : said?.waits === undefined
      ? said
      : null;
  const large = useLargeText();
  const roomy = useWindowDimensions().height >= ROOMY_HEIGHT;
  // Where there is little room the digits come first, and what was said about them in place of the lead.
  const tight = large || !roomy;
  const lead = (
    <Body color="textMuted" style={styles.centre} testID="digits-lead">
      {digitsCopy.lead}
    </Body>
  );

  return (
    <CounterPage
      testID="reward-digits"
      cafeName={cafeName}
      title={digitsCopy.title}
      onBack={onBack}
      onActivity={onActivity}
      top={space[2]}
      pinned
      saying={Boolean(line)}
      footer={
        <>
          {/* With the largest text on a low phone the pad goes while it cannot be used, or the reason
              would stand under it. */}
          {waits && large && !roomy ? null : (
            <PinPad
              testID="digits-pad"
              value={digits}
              disabled={checking}
              dimmed={waits}
              onChange={(next) => {
                setDigits(next);
                setSaid(null);
                if (next.length === PIN_LENGTH) void submit(next);
              }}
            />
          )}
          {waits ? (
            <Button
              testID="digits-to-scanner"
              variant="secondary"
              label="Back to the scanner"
              onPress={onBack}
            />
          ) : roomy ? (
            // The pad stays where it is when the button comes.
            <View style={styles.room} />
          ) : null}
        </>
      }
    >
      {tight ? null : lead}
      {tight && waits ? null : (
        <View
          style={styles.slots}
          accessible
          accessibilityLabel={`${digitsCopy.typed}: ${digits.split('').join(' ') || 'none yet'}`}
          testID="digits-typed"
        >
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <View key={i} style={[styles.slot, i === digits.length && !waits ? styles.next : null]}>
              <Text variant="code" tabular>
                {digits[i] ?? ' '}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.said}>
        {line ? (
          <View
            accessible
            accessibilityRole="alert"
            accessibilityLabel={line.text}
            style={styles.line}
            testID="digits-said"
          >
            <Icon icon={CircleAlert} size="inline" color={line.tone} />
            <Body color={line.tone} tabular style={styles.shrink}>
              {line.text}
            </Body>
          </View>
        ) : checking ? (
          <Body small color="textMuted" style={styles.centre} accessibilityLiveRegion="polite">
            Checking
          </Body>
        ) : tight ? (
          lead
        ) : null}
      </View>
    </CounterPage>
  );
}

const styles = StyleSheet.create({
  centre: {
    textAlign: 'center',
  },
  shrink: {
    flexShrink: 1,
  },
  slots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[3],
  },
  slot: {
    minWidth: 48,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  next: {
    borderColor: colors.text,
  },
  said: {
    minHeight: 48,
  },
  line: {
    flexDirection: 'row',
    gap: space[2],
  },
  room: {
    height: buttonHeight.regular,
  },
});
