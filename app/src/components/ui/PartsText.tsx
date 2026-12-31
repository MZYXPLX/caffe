import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import { looseDots, wholeParts } from '../../lib/wholeParts';
import { screenGutter, typeScale, type TypeVariant } from '../../theme';
import { Text, type TextProps } from './Text';
import { useTextScalePreview } from './textScale';

/** How wide a letter of Atkinson is, in em, with room to spare. */
const LETTER = 0.56;

/** Makes a line of parts whole for this phone and text size; `beside`: what stands on the same line, in px. */
export function useWholeParts(variant: TypeVariant = 'body', beside = 0) {
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.max(fontScale, useTextScalePreview());
  const letter = (typeScale[variant].fontSize ?? 16) * scale * LETTER;
  const most = Math.floor((width - 2 * screenGutter(width) - beside) / letter);
  return (line: string) => wholeParts(line, most);
}

/**
 * Draws no dot at the end of a line or at the start of the next, where a line of parts breaks: it would
 * stand there loose. The words stay the same, and so do the breaks. `quiet` takes a piece of the line and how
 * many dots come before it; `onTextLayout` goes on the `Text` around all of it.
 */
export function useQuietDots(
  text: Pick<TextProps, 'variant' | 'weight' | 'tabular' | 'maxFontSizeMultiplier'>,
) {
  const [loose, setLoose] = useState<readonly number[]>([]);
  const onTextLayout: TextProps['onTextLayout'] = ({ nativeEvent }) => {
    const now = looseDots(nativeEvent.lines.map((line) => line.text));
    setLoose((was) => (was.join() === now.join() ? was : now));
  };
  const quiet = (line: string, before = 0): ReactNode => {
    if (loose.length === 0) return line;
    return line.split(/(·)/).map((piece, i) =>
      i % 2 && loose.includes(before + (i - 1) / 2) ? (
        <Text key={i} {...text} style={styles.quiet}>
          {piece}
        </Text>
      ) : (
        piece
      ),
    );
  };
  return { quiet, onTextLayout };
}

/**
 * A line of parts with dots between them: it breaks between two parts, never inside "3 people want to
 * join", and leaves no dot standing at the break. Screen readers get the words as they are.
 */
export function PartsText({
  children: line,
  beside,
  ...text
}: Omit<TextProps, 'children'> & { children: string; beside?: number }) {
  const whole = useWholeParts(text.variant, beside);
  const { variant, weight, tabular, maxFontSizeMultiplier } = text;
  const { quiet, onTextLayout } = useQuietDots({ variant, weight, tabular, maxFontSizeMultiplier });
  return (
    <Text accessibilityLabel={line} onTextLayout={onTextLayout} {...text}>
      {quiet(whole(line))}
    </Text>
  );
}

const styles = StyleSheet.create({
  // Not 'transparent': inside another text Android takes that for no colour of its own.
  quiet: {
    color: '#00000001',
  },
});
