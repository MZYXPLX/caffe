import { useWindowDimensions } from 'react-native';

import { wholeParts } from '../../lib/wholeParts';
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
 * A line of parts with dots between them: it breaks between two parts, never inside "3 people want to
 * join". Screen readers get the words as they are.
 */
export function PartsText({
  children: line,
  beside,
  ...text
}: Omit<TextProps, 'children'> & { children: string; beside?: number }) {
  const whole = useWholeParts(text.variant, beside);
  return (
    <Text accessibilityLabel={line} {...text}>
      {whole(line)}
    </Text>
  );
}
