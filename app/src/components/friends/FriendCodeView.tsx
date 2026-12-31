// Your friend code (7.43): renewed as the check-in pass is, and made to look like something else, so
// nobody holds it up at the counter: a photo print with your picture and name under it, a white timer,
// never a pink one, and a line that says what it is not.
import { ScanLine } from 'lucide-react-native';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { cancelAnimation, useSharedValue } from 'react-native-reanimated';

import type { PersonPage } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import { easing, timeTo } from '../../lib/motion';
import { OnScreen } from '../../lib/onScreen';
import { colors, space } from '../../theme';
import { ChangingCode } from '../checkIn/PassCode';
import { FriendCodeOutline } from '../outlines/friends';
import { firstNameOf, PeopleScreen, useLowScreen, useTightScreen } from '../people/parts';
import { ReadFailed } from '../states';
import { Button, CodeTimer, Heading, PressableScale, QrCode, Text } from '../ui';
import { FriendsNow } from './FriendsNow';
import { BackTo, ownFace, PersonCircle } from './parts';
import { ON_PAPER, Print } from './Print';
import { SHOWN_MS, useFriendCode, useJustAdded } from './useFriendCode';

/**
 * What the code is for, over it. On a low phone with large text the second part goes under the code:
 * all of the code has to show at once, or no camera reads it.
 */
export function CodeWords({ children }: { children: ReactNode }) {
  const tight = useTightScreen();
  const what = (
    <Text variant="small">
      You become friends at once. No app yet? The code shows where to get it.
    </Text>
  );
  return (
    <>
      <View style={styles.words}>
        <Heading level="cafeName">Let a friend scan this</Heading>
        {tight ? null : what}
      </View>
      {children}
      {tight ? what : null}
    </>
  );
}

/** As wide as the board's, and smaller on a low phone, so that all of the code shows at once. */
export const usePrintWidth = (): number => (useLowScreen() ? 248 : 298);
const NOT_THE_PASS = 'Not for the counter. The barista scans your card, not this.';

export function FriendCodeView({
  me,
  backTo,
  onBack,
  onScan,
  startExpired,
}: {
  me: PersonPage | null;
  /** The name of the screen Back leads to. */
  backTo: string | undefined;
  onBack: () => void;
  /** The camera, for their code. */
  onScan: () => void;
  startExpired?: boolean;
}) {
  const width = usePrintWidth();
  const tight = useTightScreen();
  const code = useFriendCode(startExpired);
  const { shown, expired } = code;
  const added = useJustAdded();
  // Closed, the code is there again: somebody else at the table may want to scan it.
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const news = added.filter((friend) => !seen.has(friend.id));
  useBrightScreen(shown !== null && !expired && news.length === 0);

  // The page says itself what needs the internet, so no line under it calls the page an old one.
  const screen = useContext(OnScreen);
  useEffect(() => screen?.drawsLine(), [screen]);

  if (news.length > 0) {
    return (
      <FriendsNow friends={news} onClose={() => setSeen(new Set(added.map((one) => one.id)))} />
    );
  }

  const open = me?.state === 'open' ? me : null;
  const link = shown?.links[shown.turn];
  const size = width - 2 * EDGE;
  // No code at all: theirs would not work now either.
  const nothing = !shown && code.failed;
  return (
    <PeopleScreen
      top={<BackTo page={backTo} onBack={onBack} />}
      streets={false}
      gap={space[3]}
      testID="friend-code-screen"
      bottom={
        nothing ? null : (
          <Button
            icon={ScanLine}
            label="Scan their code"
            onPress={onScan}
            testID="friend-code-scan"
          />
        )
      }
    >
      {nothing ? (
        <ReadFailed needs="A friend code needs" plain code={false} onRetry={code.renew} />
      ) : (
        <>
          <CodeWords>
            {shown && link ? (
              <View style={[styles.stage, tight ? styles.stageTight : null, { width }]}>
                <View>
                  <Print turn="5deg" style={styles.under} />
                  <Print turn="-2deg" style={[styles.print, styles.white]}>
                    {expired ? (
                      <RunOut value={link} size={size} onRenew={code.renew} />
                    ) : (
                      <ChangingCode
                        codeFor={(turn) => shown.links[turn] ?? link}
                        window={shown.turn}
                        size={size}
                        name="friend"
                        label="Your friend code"
                      />
                    )}
                    <View style={styles.me} testID={open ? 'friend-code-me' : undefined}>
                      {open ? (
                        <>
                          <PersonCircle person={ownFace(open)} size={48} />
                          <Text
                            variant="code"
                            color="bg"
                            maxFontSizeMultiplier={ON_PAPER}
                            style={styles.name}
                          >
                            {firstNameOf(open.name)}
                          </Text>
                        </>
                      ) : null}
                    </View>
                  </Print>
                </View>
                <Timer key={shown.nextAt} code={code} />
              </View>
            ) : (
              <FriendCodeOutline />
            )}
          </CodeWords>
          {code.failed ? (
            <Text
              variant="small"
              color="textMuted"
              style={styles.centred}
              testID="friend-code-old"
              accessibilityLiveRegion="polite"
            >
              {expired
                ? 'A friend code needs the internet.'
                : 'Could not get the next code yet. This one still works for a moment.'}
            </Text>
          ) : null}
          <Text
            variant="small"
            color="textMuted"
            style={[styles.centred, styles.last]}
            testID="friend-code-not-pass"
          >
            {NOT_THE_PASS}
          </Text>
        </>
      )}
    </PeopleScreen>
  );
}

/** As over the card's code (9.2). */
const ON_CODE_MAX = 1.4;

/**
 * A code that stopped working while the app was away, said as the card's code says it (9.2), with a tap
 * for the next.
 */
function RunOut({ value, size, onRenew }: { value: string; size: number; onRenew: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="This code ran out. Show a new one"
      onPress={onRenew}
      style={{ width: size, height: size }}
      testID="friend-code-expired"
    >
      <QrCode value={value} size={size} expired testID="friend-qr" />
      <View style={styles.runOut} accessibilityElementsHidden>
        <Text
          variant="code"
          color="onNeon"
          style={styles.centred}
          maxFontSizeMultiplier={ON_CODE_MAX}
        >
          This code ran out
        </Text>
        <Text
          variant="small"
          color="onNeon"
          style={styles.centred}
          maxFontSizeMultiplier={ON_CODE_MAX}
        >
          Tap to show a new one.
        </Text>
      </View>
    </PressableScale>
  );
}

/** The time left, run down on the UI thread. It is information, so it runs with reduced motion too. */
function Timer({ code }: { code: ReturnType<typeof useFriendCode> }) {
  const { shown, secondsLeft, expired } = code;
  const nextAt = shown?.nextAt ?? 0;
  const progress = useSharedValue(1);
  useEffect(() => {
    const left = Math.max(0, nextAt - Date.now());
    progress.set(left / SHOWN_MS);
    progress.set(timeTo(0, left, easing.linear));
    return () => cancelAnimation(progress);
  }, [nextAt, progress]);
  return (
    <CodeTimer
      secondsLeft={secondsLeft}
      period={SHOWN_MS / 1000}
      progress={progress}
      expired={expired}
      tone="text"
      slim
      testID="friend-timer"
    />
  );
}

/** The code brings 16 of white around it: with this much paper more it stands 23 from the edge. */
export const EDGE = 7;
export const styles = StyleSheet.create({
  words: { gap: 6 },
  centred: { textAlign: 'center' },
  stage: { alignSelf: 'center', paddingTop: 28, paddingBottom: space[3], gap: 34 },
  stageTight: { paddingTop: space[2] },
  print: { padding: EDGE },
  // As white as the code itself, so that a camera reads it to its edge.
  white: { backgroundColor: colors.qrLight },
  under: { position: 'absolute', top: 4, bottom: 0, left: 6, right: -4, opacity: 0.7 },
  me: {
    minHeight: 72,
    paddingTop: 11,
    paddingBottom: 13,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  name: { flexShrink: 1 },
  runOut: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[6],
  },
  last: { marginTop: 'auto', paddingTop: space[3] },
});
