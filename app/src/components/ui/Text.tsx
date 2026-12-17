import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from 'react-native';

import {
  bodyFamilyFor,
  colors,
  DEFAULT_WEIGHT,
  HEADING_MAX_FONT_SCALE,
  HEADING_VARIANTS,
  LORA_VARIANTS,
  tabularNums,
  typeScale,
  type ColorToken,
  type FontWeight,
  type TypeVariant,
} from '../../theme';
import { useTextScalePreview } from './textScale';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
  /** Atkinson variants only, 400 or 600. Lora variants are always 500. */
  weight?: FontWeight;
  /** Tabular figures, for numbers in columns, codes and timers. */
  tabular?: boolean;
};

/**
 * Text in the Commotion type scale. Scales with the system font size; never give it a fixed
 * height, so the largest font does not clip. Headlines and café names stop at 150% (see
 * HEADING_MAX_FONT_SCALE) so long words do not break mid-word on a 360 screen.
 */
export function Text({
  variant = 'body',
  color = 'text',
  weight,
  tabular = false,
  maxFontSizeMultiplier,
  style,
  ...rest
}: TextProps) {
  const isHeading = HEADING_VARIANTS.includes(variant);
  const isLora = LORA_VARIANTS.includes(variant);
  const scale = typeScale[variant];
  const capped = variant === 'headline' || variant === 'cafeName';
  const maxScale = maxFontSizeMultiplier ?? (capped ? HEADING_MAX_FONT_SCALE : undefined);
  const preview = useTextScalePreview();
  const previewScale = preview === 1 ? 1 : Math.min(preview, maxScale ?? preview);
  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={maxScale}
      {...rest}
      style={[
        scale,
        { color: colors[color] },
        isLora
          ? null
          : { fontFamily: bodyFamilyFor[weight ?? DEFAULT_WEIGHT[variant] ?? 'regular'] },
        tabular ? tabularNums : null,
        style,
        previewScale === 1 ? null : scaled([scale, style], previewScale),
      ]}
    />
  );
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
