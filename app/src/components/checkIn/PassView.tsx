// The check-in pass (canvas 7a) and the same pass once its code has expired (7c). The code's
// text comes from the data layer; this screen only shows it and keeps time.
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CheckInPass } from '../../data';
import { CODE_WINDOW_SECONDS, msLeftInWindow, windowFractionLeft } from '../../lib/checkIn';
import { easing, fadeTo, timeTo } from '../../lib/motion';
import type { PassWindow } from '../../lib/usePassWindow';
import { borderWidth, colors, ICON_STROKE, radii, space, tapTarget } from '../../theme';
import { FormScreen } from '../FormScreen';
import { Body, Button, CodeTimer, Heading, Icon, PressableScale, QrCode, Text } from '../ui';

const QR_SIZE = 240;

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
  return (
    <FormScreen
      testID={expired ? 'check-in-expired' : 'check-in-pass'}
      footer={
        expired ? (
          <Button label="Show a new code" onPress={clock.renew} testID="show-new-code" />
        ) : (
          <Button
            variant="secondary"
            size="compact"
            label="Done"
            onPress={onClose}
            testID="pass-done"
          />
        )
      }
    >
      <View style={styles.page}>
        <PassHeader title={`Check in at ${pass.cafe.name}`} onClose={onClose} />
        <View style={styles.intro}>
          <Heading level="cafeName" style={styles.centred}>
            Show this to the barista
          </Heading>
          <Body small color="textMuted" style={styles.centred}>
            {`Your personal code changes every ${CODE_WINDOW_SECONDS} seconds.`}
          </Body>
        </View>
        <PassCard pass={pass} clock={clock} />
        {expired ? (
          <Body small color="textMuted">
            Codes stop working after 30 seconds so a screenshot cannot be reused. Nothing was added
            to your card.
          </Body>
        ) : (
          <WhatItAdds pass={pass} />
        )}
        {/*
          The board also says "Screen brightness is turned up while this code is showing". The
          build on the phone has no brightness package yet, so the line waits until it is true.
        */}
      </View>
    </FormScreen>
  );
}

/** Close at the left, the title in the middle (canvas 7a header). */
function PassHeader({ title, onClose }: { title: string; onClose: () => void }) {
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
  // The pink bar runs down with the clock: linear, on the native driver. It is information, so it
  // runs even when the phone asks for less motion.
  const [progress] = useState(() => new Animated.Value(windowFractionLeft(Date.now())));
  useEffect(() => {
    if (expired) {
      progress.stopAnimation();
      progress.setValue(0);
      return;
    }
    const now = Date.now();
    progress.setValue(windowFractionLeft(now));
    const running = timeTo(progress, 0, msLeftInWindow(now), easing.linear);
    running.start();
    return () => running.stop();
  }, [window, run, expired, progress]);

  return (
    <View
      style={styles.card}
      accessibilityLabel={expired ? 'Check-in pass, expired' : 'Check-in pass'}
    >
      {expired ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="This code has expired. Show a new code"
          onPress={clock.renew}
          style={styles.qr}
          testID="expired-code"
        >
          <QrCode value={pass.codeFor(window)} size={QR_SIZE} expired testID="pass-qr" />
          <View style={styles.expiredNote} accessibilityElementsHidden>
            <AlertMark />
            <Text weight="semibold" style={styles.centred}>
              This code has expired.
            </Text>
            <Text variant="small" style={styles.centred}>
              Tap to show a new one.
            </Text>
          </View>
        </PressableScale>
      ) : (
        <ChangingCode pass={pass} window={window} />
      )}
      <View style={styles.timer}>
        <CodeTimer
          secondsLeft={clock.secondsLeft}
          period={CODE_WINDOW_SECONDS}
          progress={progress}
          expired={expired}
          testID="pass-timer"
        />
      </View>
    </View>
  );
}

/**
 * The QR code for this window. A new window cross-fades the new code over the old one, fast:
 * the old one stays underneath until the new one covers it (canvas Motion, "Pass timer").
 */
function ChangingCode({ pass, window }: { pass: CheckInPass; window: number }) {
  const [layers, setLayers] = useState({ top: window, under: window });
  const [fade] = useState(() => new Animated.Value(1));
  // A new window: keep the old code underneath and fade the new one in over it.
  if (layers.top !== window) setLayers({ top: window, under: layers.top });

  useEffect(() => {
    if (layers.top === layers.under) return;
    fade.setValue(0);
    const fading = fadeTo(fade, 1);
    fading.start();
    return () => fading.stop();
  }, [layers, fade]);

  return (
    <View style={styles.qr} testID="pass-code">
      {layers.under !== layers.top ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <QrCode value={pass.codeFor(layers.under)} size={QR_SIZE} />
        </View>
      ) : null}
      <Animated.View style={{ opacity: fade }} testID="pass-code-top">
        <QrCode value={pass.codeFor(layers.top)} size={QR_SIZE} testID="pass-qr" />
      </Animated.View>
    </View>
  );
}

/** The customer, their card here, and what each drink adds: punches and XP said apart. */
function WhatItAdds({ pass }: { pass: CheckInPass }) {
  const { cafe, card, customerName, xpPerDrink } = pass;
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
        {card
          ? `Each drink adds 1 punch to your ${cafe.shortName} card and ${xp}.`
          : `Your first drink starts a ${cafe.shortName} card and adds ${xp}.`}
      </Text>
    </View>
  );
}

/** The danger circle over an expired code (canvas 7c). */
function AlertMark() {
  return (
    <Svg
      width={28}
      height={28}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.danger}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7.5v5M12 16.5h.01" />
    </Svg>
  );
}

const styles = StyleSheet.create({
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
  qr: {
    width: QR_SIZE,
    height: QR_SIZE,
  },
  expiredNote: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: space[6],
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
