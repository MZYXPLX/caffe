// The check-in pass (canvas 7a) and the same pass once its code has expired (7c). The code's
// text comes from the data layer; this screen only shows it and keeps time.
import { WifiOff, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { cancelAnimation, useSharedValue, type SharedValue } from 'react-native-reanimated';

import type { CheckInPass } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import { CODE_WINDOW_SECONDS, msLeftInWindow, windowFractionLeft } from '../../lib/checkIn';
import { useNoInternet } from '../../lib/connection';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { easing, timeTo } from '../../lib/motion';
import { useSecondsLeft, type PassWindow } from '../../lib/usePassWindow';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { FormScreen } from '../FormScreen';
import { NoticeBox } from '../states';
import { Body, Button, CodeTimer, Heading, Icon, PressableScale, Text } from '../ui';
import { BrightLine, ChangingCode, ExpiredCode } from './PassCode';

export function PassView({
  pass,
  clock,
  onClose,
}: {
  pass: CheckInPass;
  clock: PassWindow;
  onClose: () => void;
}) {
  const { expired } = clock;
  const offline = useNoInternet();
  // Brighter while a live code shows; back as it expires, closes or the app goes away.
  const bright = useBrightScreen(!expired);
  return (
    <FormScreen
      testID={expired ? 'check-in-expired' : 'check-in-pass'}
      footer={
        expired ? (
          <Button label="Show a new code" onPress={clock.renew} testID="show-new-code" />
        ) : (
          <>
            <BrightLine bright={bright} />
            <Button
              variant="secondary"
              size="compact"
              label="Done"
              onPress={onClose}
              testID="pass-done"
            />
          </>
        )
      }
    >
      <View style={styles.page}>
        <PassHeader
          title={pass.cafe ? `Check in at ${pass.cafe.name}` : 'Check in'}
          onClose={onClose}
        />
        <View style={styles.intro}>
          <Heading level="cafeName" style={styles.centred}>
            Show this to the barista
          </Heading>
          <Body small color="textMuted" style={styles.centred}>
            {`Your personal code changes every ${CODE_WINDOW_SECONDS} seconds.`}
          </Body>
        </View>
        {offline ? (
          <NoticeBox
            testID="pass-offline"
            icon={WifiOff}
            strong="No internet."
            text="Your code still works. Punches show up when you are back online."
          />
        ) : null}
        <PassCard pass={pass} clock={clock} />
        {expired ? (
          <Body small color="textMuted">
            Codes stop working after 30 seconds so a screenshot cannot be reused. Nothing was added
            to your card.
          </Body>
        ) : (
          <WhatItAdds pass={pass} />
        )}
      </View>
    </FormScreen>
  );
}

/** Close at the left, the title in the middle (canvas 7a header). */
/** The close button and the title of a pass: the outline of one uses it too. */
export function PassHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.header}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={styles.close}
        testID="pass-close"
      >
        <Icon icon={X} />
      </PressableScale>
      <Text weight="semibold" accessibilityRole="header" style={[styles.centred, styles.title]}>
        {title}
      </Text>
      <View style={styles.close} />
    </View>
  );
}

/** The code and its timer, in a bordered check-in card. */
function PassCard({ pass, clock }: { pass: CheckInPass; clock: PassWindow }) {
  const { window, expired, run } = clock;
  // The pink bar runs down with the clock: linear, on the UI thread. It is information, so it
  // runs even when the phone asks for less motion.
  const [opened] = useState(() => windowFractionLeft(Date.now()));
  const progress = useSharedValue(opened);
  useEffect(() => {
    if (expired) {
      cancelAnimation(progress);
      progress.set(0);
      return;
    }
    const now = Date.now();
    progress.set(windowFractionLeft(now));
    progress.set(timeTo(0, msLeftInWindow(now), easing.linear));
    return () => cancelAnimation(progress);
  }, [window, run, expired, progress]);

  return (
    <View
      style={styles.card}
      accessibilityLabel={expired ? 'Check-in pass, expired' : 'Check-in pass'}
    >
      {expired ? (
        <ExpiredCode value={pass.codeFor(window)} onRenew={clock.renew} />
      ) : (
        <ChangingCode codeFor={pass.codeFor} window={window} />
      )}
      <View style={styles.timer}>
        <PassTimer clock={clock} progress={progress} />
      </View>
    </View>
  );
}

/** The countdown on its own: the code and the page around it stay as they are each second. */
function PassTimer({ clock, progress }: { clock: PassWindow; progress: SharedValue<number> }) {
  return (
    <CodeTimer
      secondsLeft={useSecondsLeft(clock)}
      period={CODE_WINDOW_SECONDS}
      progress={progress}
      expired={clock.expired}
      testID="pass-timer"
    />
  );
}

/** The customer, their card here, and what each drink adds: punches, and XP said apart. */
function WhatItAdds({ pass }: { pass: CheckInPass }) {
  const { cafe, card, customerName, xpPerDrink } = pass;
  if (!cafe) return null;
  const each = `Each drink adds 1 punch to your ${cafe.shortName} card`;
  const first = `Your first drink starts a ${cafe.shortName} card`;
  const xp = `${xpPerDrink} XP to your season on the leaderboard`;
  return (
    <View style={styles.adds} testID="pass-adds">
      <View style={styles.addsRow}>
        <Text variant="small" weight="semibold" style={styles.name}>
          {customerName}
        </Text>
        <Text variant="small" color="pink" tabular>
          {card
            ? `${cafe.shortName} card ${card.punches} of ${card.slots}`
            : `No ${cafe.shortName} card yet`}
        </Text>
      </View>
      <Text variant="label" color="textMuted">
        {LEADERBOARD_SHOWN
          ? card
            ? `${each} and ${xp}.`
            : `${first} and adds ${xp}.`
          : `${card ? each : first}.`}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  page: {
    gap: space[5],
  },
  header: {
    minHeight: tapTarget.regular,
    marginHorizontal: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  close: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
  },
  centred: {
    textAlign: 'center',
  },
  intro: {
    marginTop: space[2],
    gap: space[2],
    alignItems: 'center',
  },
  card: {
    paddingTop: space[6],
    paddingHorizontal: space[5],
    paddingBottom: space[5],
    gap: 18,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  timer: {
    alignSelf: 'stretch',
  },
  adds: {
    gap: space[2],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  addsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[2],
  },
  name: {
    flexShrink: 1,
  },
});
