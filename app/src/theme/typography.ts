// Type scale. Source: CLAUDE.md "Type" and the canvas board "Design tokens".
// Lora 500 for headings; Atkinson Hyperlegible Next 400 for body, 600 for labels on buttons and
// names in rows, 700 where the spec asks for it.
//
// Each weight is its own loaded font family (see src/theme/fonts.ts), so never set fontWeight
// together with these families: Android would fall back to a system face.
import type { TextStyle } from 'react-native';

export const fontFamily = {
  heading: 'Lora_500Medium',
  body: 'AtkinsonHyperlegibleNext_400Regular',
  bodySemibold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bodyBold: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export type FontWeight = 'regular' | 'semibold' | 'bold';

export const bodyFamilyFor: Record<FontWeight, string> = {
  regular: fontFamily.body,
  semibold: fontFamily.bodySemibold,
  bold: fontFamily.bodyBold,
};

type Scale = Required<Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight'>>;

export const typeScale = {
  /** Screen headline, Lora 34/40. */
  headline: { fontFamily: fontFamily.heading, fontSize: 34, lineHeight: 40 },
  /** Café name, Lora 30/36. */
  cafeName: { fontFamily: fontFamily.heading, fontSize: 30, lineHeight: 36 },
  /** Section title, Lora 20/26. */
  section: { fontFamily: fontFamily.heading, fontSize: 20, lineHeight: 26 },
  /** Body, 16/24. */
  body: { fontFamily: fontFamily.body, fontSize: 16, lineHeight: 24 },
  /** Small, 14/20. */
  small: { fontFamily: fontFamily.body, fontSize: 14, lineHeight: 20 },
  /** Labels, 13/18. */
  label: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18 },
  /** Tab labels, 12/16. */
  tab: { fontFamily: fontFamily.body, fontSize: 12, lineHeight: 16 },
  /** Top bar title, 18/24 at 600 (canvas; CLAUDE.md "Extra sizes"). */
  topBar: { fontFamily: fontFamily.bodySemibold, fontSize: 18, lineHeight: 24 },
  /** Stepper numbers and map café labels, 22/28. */
  stepper: { fontFamily: fontFamily.body, fontSize: 22, lineHeight: 28 },
  /** Codes and profile initials, 24/32 at 600. Use with tabular figures for codes. */
  code: { fontFamily: fontFamily.bodySemibold, fontSize: 24, lineHeight: 32 },
} as const satisfies Record<string, Scale>;

export type TypeVariant = keyof typeof typeScale;

/** Weight a variant uses when none is given: the canvas sets 600 on these. */
export const DEFAULT_WEIGHT: Partial<Record<TypeVariant, FontWeight>> = {
  topBar: 'semibold',
  code: 'semibold',
};

export const HEADING_VARIANTS: readonly TypeVariant[] = ['headline', 'cafeName', 'section'];

/** Tabular figures for numbers in columns, codes and timers. */
export const tabularNums: TextStyle = { fontVariant: ['tabular-nums'] };
