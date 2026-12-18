import { useEffect, useRef } from 'react';
import { StyleSheet, TextInput, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { easing, timeTo } from '../../lib/motion';
import {
  bodyFamilyFor,
  colors,
  moments,
  tabularNums,
  typeScale,
  type ColorToken,
  type FontWeight,
  type TypeVariant,
} from '../../theme';
import { useTextScalePreview } from './textScale';

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

/**
 * A number counting from `from` to `to` once `start` is true, ease out over 400 ms (canvas
 * Motion, "XP count up"), in tabular figures. The digits change on the UI thread: React does not
 * draw each step. When the phone asks for less motion it shows `to` from the start. `format` turns the
 * number into the text and must be a worklet. Decorative to screen readers: the card around it
 * says the total.
 */
export function CountUp({
  from,
  to,
  start,
  reduceMotion,
  format,
  onDone,
  variant = 'body',
  weight = 'semibold',
  color = 'text',
  style,
  ms = moments.xpCountMs,
  testID,
}: {
  from: number;
  to: number;
  start: boolean;
  reduceMotion: boolean | null;
  format: (value: number) => string;
  /** Once the count has reached `to`, or at once when it does not count. */
  onDone?: () => void;
  variant?: TypeVariant;
  weight?: FontWeight;
  color?: ColorToken;
  style?: StyleProp<TextStyle>;
  ms?: number;
  testID?: string;
}) {
  const value = useSharedValue(from);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const finish = () => done.current?.();
    // Less motion: the total from the start, still.
    if (reduceMotion === true) {
      value.set(to);
      if (start) finish();
      return;
    }
    if (!start || reduceMotion === null) {
      value.set(from);
      return;
    }
    value.set(from);
    value.set(
      timeTo(to, ms, easing.out, 0, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(finish);
      }),
    );
  }, [start, reduceMotion, from, to, ms, value]);

  const text = useAnimatedProps(() => {
    const shown = format(Math.round(value.value));
    return { text: shown, defaultValue: shown } as Record<string, string>;
  });

  const first = format(reduceMotion === true ? to : from);
  // The web's 200% preview, as `Text` draws it; a phone grows the input by its own font setting.
  const preview = useTextScalePreview();
  const { fontSize, lineHeight } = StyleSheet.flatten([typeScale[variant], style]) ?? {};
  return (
    <AnimatedInput
      animatedProps={text}
      defaultValue={first}
      editable={false}
      caretHidden
      contextMenuHidden
      pointerEvents="none"
      underlineColorAndroid="transparent"
      accessibilityElementsHidden
      importantForAccessibility="no"
      testID={testID}
      style={[
        styles.input,
        typeScale[variant],
        { color: colors[color], fontFamily: bodyFamilyFor[weight] },
        tabularNums,
        style,
        preview === 1 || fontSize === undefined || lineHeight === undefined
          ? null
          : { fontSize: fontSize * preview, lineHeight: lineHeight * preview },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // A text input with no box of its own, so it sits in a line like any text.
  input: {
    padding: 0,
    margin: 0,
    borderWidth: 0,
    includeFontPadding: false,
  },
});
