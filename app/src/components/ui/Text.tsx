import { useState } from 'react';
import {
  Platform,
  Text as RNText,
  StyleSheet,
  useWindowDimensions,
  type TextProps as RNTextProps,
  type TextStyle,
} from 'react-native';

import {
  bodyFamilyFor,
  colors,
  DEFAULT_WEIGHT,
  HEADING_MAX_FONT_SCALE,
  HEADING_VARIANTS,
  LORA_VARIANTS,
  tabularNums,
  typeScale,
  UNSEEN,
  type ColorToken,
  type FontWeight,
  type TypeVariant,
} from '../../theme';
import { drawnSize, sizeFor } from '../../lib/androidTextSize';
import { dottedLine, looseDots } from '../../lib/wholeParts';
import { useTextScalePreview } from './textScale';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
  /** Atkinson variants only, 400 or 600. Lora variants are always 500. */
  weight?: FontWeight;
  /** Tabular figures, for numbers in columns, codes and timers. */
  tabular?: boolean;
};

/** The most a variant grows with the phone's text size. Undefined: as far as the phone asks. */
export const maxTextScale = (variant: TypeVariant): number | undefined =>
  variant === 'headline' || variant === 'cafeName' ? HEADING_MAX_FONT_SCALE : undefined;

/** Which dots of a line of parts stand loose, as the phone broke the line; the handler goes on its `Text`. */
export function useLooseDots() {
  const [loose, setLoose] = useState<readonly number[]>([]);
  const onTextLayout: RNTextProps['onTextLayout'] = ({ nativeEvent }) => {
    const now = looseDots(nativeEvent.lines.map((line) => line.text));
    setLoose((was) => (was.join() === now.join() ? was : now));
  };
  return { loose, onTextLayout };
}

/**
 * Text in the Commotion type scale. Scales with the system font size; never give it a fixed
 * height, so the largest font does not clip. Headlines and café names stop at 150% (see
 * HEADING_MAX_FONT_SCALE) so long words do not break mid-word on a 360 screen.
 *
 * A line of facts, "1 min walk · Open until 6 pm", draws no dot where it breaks: it would stand there loose. The
 * words and the breaks stay the same. A `Text` with its own `onTextLayout` sees to that itself (PartsText).
 */
export function Text({
  variant = 'body',
  color = 'text',
  weight,
  tabular = false,
  maxFontSizeMultiplier,
  style,
  children,
  onTextLayout,
  ...rest
}: TextProps) {
  const dots = useLooseDots();
  const line = onTextLayout ? null : dottedLine(children);
  const isHeading = HEADING_VARIANTS.includes(variant);
  const isLora = LORA_VARIANTS.includes(variant);
  const scale = typeScale[variant];
  const maxScale = maxFontSizeMultiplier ?? maxTextScale(variant);
  const preview = useTextScalePreview();
  const { fontScale } = useWindowDimensions();
  const previewScale = preview === 1 ? 1 : Math.min(preview, maxScale ?? preview);
  const previewed = previewScale === 1 ? null : scaled([scale, style], previewScale);
  // What the phone draws for a size: its own font scale, up to this text's most.
  const drawn = (size: number) =>
    rest.allowFontScaling === false
      ? size
      : Math.min(drawnSize(size, fontScale), size * (maxScale ?? Infinity));
  const room =
    isLora && Platform.OS === 'android'
      ? descenderRoom(
          StyleSheet.flatten([scale, style, previewed ?? undefined]) as TextStyle,
          drawn,
          (size) => (rest.allowFontScaling === false ? size : sizeFor(size, fontScale)),
        )
      : null;
  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={maxScale}
      onTextLayout={line === null ? onTextLayout : dots.onTextLayout}
      {...rest}
      style={[
        scale,
        { color: colors[color] },
        isLora
          ? null
          : { fontFamily: bodyFamilyFor[weight ?? DEFAULT_WEIGHT[variant] ?? 'regular'] },
        tabular ? tabularNums : null,
        style,
        previewed,
        room,
      ]}
    >
      {line === null || dots.loose.length === 0
        ? children
        : line.split(/(·)/).map((piece, i) =>
            i % 2 && dots.loose.includes((i - 1) / 2) ? (
              <RNText key={i} style={styles.quiet}>
                {piece}
              </RNText>
            ) : (
              piece
            ),
          )}
    </RNText>
  );
}

const styles = StyleSheet.create({
  quiet: {
    color: UNSEEN,
  },
});

/** Lora's line on Android, in em. Its descent then reaches 0.334 em, past its g and y (0.294 em). */
const LORA_ANDROID_LINE = 1.4;

/**
 * Room for Lora's g and y on Android. React Native applies lineHeight there with a span that
 * shrinks the font's ascent and descent to fit the line, and the glyphs are drawn clipped to that
 * line, so padding on the view never reached them. Lora's own line is 1.28 em and its descenders
 * reach 0.294 em, so 34/40, 30/36, 24/30 and 20/26 all cut them. On Android Lora gets a line of
 * 1.4 em instead, and equal negative top and bottom margins take the extra height back, so the
 * box sits where the design puts it. Margins do not grow with the phone's text setting, so the
 * extra is counted in drawn sizes. Android 14 and later grow large sizes less than small ones, so a
 * line set to 1.4 em is drawn at about 1.1 em with the largest text: `undrawn` finds the line that
 * is drawn at 1.4 em.
 */
function descenderRoom(
  flat: TextStyle | undefined,
  drawn: (size: number) => number,
  undrawn: (size: number) => number,
): TextStyle | null {
  const fontSize = flat?.fontSize;
  const lineHeight = flat?.lineHeight;
  if (typeof fontSize !== 'number' || typeof lineHeight !== 'number') return null;
  const line = Math.max(
    lineHeight,
    Math.ceil(fontSize * LORA_ANDROID_LINE),
    Math.ceil(undrawn(drawn(fontSize) * LORA_ANDROID_LINE)),
  );
  const extra = (drawn(line) - drawn(lineHeight)) / 2;
  if (extra <= 0) return null;
  return {
    lineHeight: line,
    marginTop: marginOf(flat?.marginTop ?? flat?.marginVertical ?? flat?.margin) - extra,
    marginBottom: marginOf(flat?.marginBottom ?? flat?.marginVertical ?? flat?.margin) - extra,
  };
}

function marginOf(value: TextStyle['margin']) {
  return typeof value === 'number' ? value : 0;
}

function scaled(style: RNTextProps['style'], by: number) {
  const { fontSize, lineHeight } = StyleSheet.flatten(style) ?? {};
  return {
    fontSize: fontSize === undefined ? undefined : fontSize * by,
    lineHeight: lineHeight === undefined ? undefined : lineHeight * by,
  };
}

type HeadingProps = Omit<TextProps, 'variant' | 'weight'> & {
  level?: 'headline' | 'cafeName' | 'section';
};

/** Lora 500 heading. `level` picks headline 34/40, café name 30/36 or section title 20/26. */
export function Heading({ level = 'headline', ...rest }: HeadingProps) {
  return <Text variant={level} {...rest} />;
}

/** Body text, 16/24, or small 14/20 with `small`. */
export function Body({ small = false, ...rest }: Omit<TextProps, 'variant'> & { small?: boolean }) {
  return <Text variant={small ? 'small' : 'body'} {...rest} />;
}

/** Label text, 13/18. */
export function Label(props: Omit<TextProps, 'variant'>) {
  return <Text variant="label" {...props} />;
}
