// Pieces the verification screens share: a screen whose heading stays readable above its buttons, a
// bar for time and progress, and announcing to a screen reader.
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, tapTarget } from '../../theme';
import { PeopleScreen, PeopleTop, useTightScreen } from '../people/parts';
import { Heading } from '../ui';

export function VerifyScreen({
  title,
  onBack,
  close = false,
  children,
  bottom,
  testID,
}: {
  title: string;
  /** Left out where there is no way back, as while the video is sent. */
  onBack?: () => void;
  close?: boolean;
  children?: ReactNode;
  bottom?: ReactNode;
  testID: string;
}) {
  return (
    <PeopleScreen
      testID={testID}
      top={onBack ? <PeopleTop close={close} onBack={onBack} /> : <View style={styles.noTop} />}
      bottom={bottom ? <View style={styles.bottom}>{bottom}</View> : undefined}
    >
      <Heading accessibilityRole="header">{title}</Heading>
      {children}
    </PeopleScreen>
  );
}

/** How tall your own picture is while filming and after. On a low phone with large text the words under it
 * need the room: nobody scrolls with their head turned. */
export function useVideoHeight(): number {
  const { height } = useWindowDimensions();
  const tight = useTightScreen();
  return tight ? 200 : Math.max(200, Math.round(height * 0.42));
}

/** A plain bar. The words beside it say the same, so it is hidden from a screen reader. */
export function Bar({ share, testID }: { share: number; testID?: string }) {
  const width = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%` as const;
  return (
    <View
      style={styles.track}
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.fill, { width }]} />
    </View>
  );
}

export const say = (words: string): void => AccessibilityInfo.announceForAccessibility(words);

export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (is) => active && setOn(is),
      () => {},
    );
    const watch = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      active = false;
      watch?.remove();
    };
  }, []);
  return on;
}

const styles = StyleSheet.create({
  noTop: { height: tapTarget.regular },
  bottom: { gap: 10 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.line },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.text },
});
