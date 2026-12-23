// My friend code: drawn and renewed as the check-in pass is, and made to look like something else, so
// nobody holds it up at the counter: my photo and name over it, a white timer, never a pink one, and a
// line that says what it is not.
import { ScanLine, UserCheck } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { cancelAnimation, useSharedValue } from 'react-native-reanimated';

import type { PersonPage } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import { namesText } from '../../lib/friends';
import { haptics } from '../../lib/haptics';
import { easing, timeTo } from '../../lib/motion';
import { colors, radii, space } from '../../theme';
import { BrightLine, ChangingCode, ExpiredCode, QR_SIZE } from '../checkIn/PassCode';
import { FriendCodeOutline } from '../outlines/friends';
import { firstNameOf, PeopleScreen, PeopleTop } from '../people/parts';
import { NoticeBox, ReadFailed } from '../states';
import { Body, CodeTimer, Heading, Text } from '../ui';
import { PersonCircle } from './parts';
import { SHOWN_MS, useFriendCode, useJustAdded } from './useFriendCode';

export const CodeWords = () => (
  <View style={styles.words}>
    <Heading level="cafeName" style={styles.centred}>
      Let a friend scan this
    </Heading>
    <Body small color="textMuted" style={styles.centred}>
      You become friends at once. If they do not have Commotion yet, the code shows where to get it,
      and they scan again after that.
    </Body>
  </View>
);

export function FriendCodeView({
  me,
  onBack,
  startExpired,
}: {
  me: PersonPage | null;
  onBack: () => void;
  startExpired?: boolean;
}) {
  const code = useFriendCode(startExpired);
  const added = useJustAdded();
  const { shown, expired } = code;
  const bright = useBrightScreen(shown !== null && !expired);

  // Said once for each friend, and felt.
  const told = useRef(0);
  useEffect(() => {
    if (added.length > told.current) {
      haptics.success();
      AccessibilityInfo.announceForAccessibility(`${added[0]!.name} is your friend now.`);
    }
    told.current = added.length;
  }, [added]);

  const top = <PeopleTop title="My friend code" onBack={onBack} />;
  if (!shown) {
    return (
      <PeopleScreen top={top} testID="friend-code-screen">
        {code.failed ? (
          <ReadFailed needs="Your friend code needs" plain onRetry={code.renew} />
        ) : (
          <>
            <CodeWords />
            <FriendCodeOutline />
          </>
        )}
      </PeopleScreen>
    );
  }
  const open = me?.state === 'open' ? me : null;
  const link = shown.links[shown.turn]!;
  return (
    <PeopleScreen
      top={top}
      testID="friend-code-screen"
      bottom={
        <View style={styles.foot}>
          <BrightLine bright={bright} />
        </View>
      }
    >
      {added.length > 0 ? (
        <NoticeBox
          icon={UserCheck}
          strong={namesText(added.map((f) => f.name))}
          text={added.length === 1 ? 'is your friend now.' : 'are your friends now.'}
          testID="friend-code-added"
        />
      ) : null}
      <CodeWords />
      <View style={styles.card}>
        {open ? (
          <View style={styles.me} testID="friend-code-me">
            <PersonCircle
              person={{ initials: open.initials, photo: open.photos[0]?.uri ?? null }}
              size={48}
            />
            <Heading level="section" accessibilityRole="text" style={styles.name}>
              {firstNameOf(open.name)}
            </Heading>
          </View>
        ) : null}
        {expired ? (
          <ExpiredCode
            value={link}
            onRenew={code.renew}
            name="friend"
            testID="friend-code-expired"
          />
        ) : (
          <ChangingCode
            codeFor={(turn) => shown.links[turn] ?? link}
            window={shown.turn}
            name="friend"
            label="My friend code"
          />
        )}
        <Timer key={shown.nextAt} code={code} />
      </View>
      <NoticeBox
        icon={ScanLine}
        strong="Not for the counter."
        text="The barista scans your check-in code, which is on Home and at each café."
        testID="friend-code-not-pass"
      />
      {code.failed ? (
        <Text variant="small" color="textMuted" style={styles.centred} testID="friend-code-old">
          {expired
            ? 'A new code needs the internet.'
            : 'Could not get the next code yet. This one still works for a moment.'}
        </Text>
      ) : null}
    </PeopleScreen>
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
    <View style={styles.timer}>
      <CodeTimer
        secondsLeft={secondsLeft}
        period={SHOWN_MS / 1000}
        progress={progress}
        expired={expired}
        tone="text"
        testID="friend-timer"
      />
    </View>
  );
}

export const styles = StyleSheet.create({
  words: { gap: space[2] },
  centred: { textAlign: 'center' },
  foot: { paddingTop: space[2] },
  card: {
    paddingVertical: space[5],
    paddingHorizontal: space[5],
    gap: 18,
    alignItems: 'center',
    borderRadius: radii.card,
    // No edge, unlike the pass.
    backgroundColor: colors.surface,
  },
  me: {
    maxWidth: QR_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  name: { flexShrink: 1 },
  timer: { alignSelf: 'stretch' },
});
