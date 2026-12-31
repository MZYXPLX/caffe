// Type scale. Source: CLAUDE.md "Type" and board 2.2 Type (design/canvas/TokenType.dc.html).
// Lora 500 for names, headings, codes and big numbers; Atkinson Hyperlegible Next at 400 or 600
// for everything else. Two weights only (board 2.2): there is no bold.
//
// Each weight is its own loaded font family (see src/theme/fonts.ts), so never set fontWeight
// together with these families: Android would fall back to a system face.
import type { TextStyle } from 'react-native';

export const fontFamily = {
  heading: 'Lora_500Medium',
  body: 'AtkinsonHyperlegibleNext_400Regular',
  bodySemibold: 'AtkinsonHyperlegibleNext_600SemiBold',
} as const;

export type FontWeight = 'regular' | 'semibold';

export const bodyFamilyFor: Record<FontWeight, string> = {
  regular: fontFamily.body,
  semibold: fontFamily.bodySemibold,
};

type Scale = Required<Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight'>>;

export const typeScale = {
  /** Screen headline, Lora 34/40. Also the staff scan result stepper. */
  headline: { fontFamily: fontFamily.heading, fontSize: 34, lineHeight: 40 },
  /** Café name, Lora 30/36. */
  cafeName: { fontFamily: fontFamily.heading, fontSize: 30, lineHeight: 36 },
  /** Codes and big numbers, Lora 24/30. Use with tabular figures. */
  code: { fontFamily: fontFamily.heading, fontSize: 24, lineHeight: 30 },
  /** Section title, Lora 20/26. */
  section: { fontFamily: fontFamily.heading, fontSize: 20, lineHeight: 26 },
  /** Top bar title, 18/24 at 400 (board 2.2); a pushed screen's title is 600 (board 3.1). */
  topBar: { fontFamily: fontFamily.body, fontSize: 18, lineHeight: 24 },
  /** The rating in the line under a café's name, 20/26 at 600 (8.1, 8.6). */
  rating: { fontFamily: fontFamily.body, fontSize: 20, lineHeight: 26 },
  /** Body and buttons, 16/24. */
  body: { fontFamily: fontFamily.body, fontSize: 16, lineHeight: 24 },
  /** Small, 14/20. */
  small: { fontFamily: fontFamily.body, fontSize: 14, lineHeight: 20 },
  /** Labels and map café names, 13/18. Map names never shrink with distance. */
  label: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18 },
  /** Tab labels, 12/16. */
  tab: { fontFamily: fontFamily.body, fontSize: 12, lineHeight: 16 },
  /** Stepper numbers and the digits of the 6-digit code field, 22/28. */
  stepper: { fontFamily: fontFamily.body, fontSize: 22, lineHeight: 28 },
  /** A person's page only (7.12, 7.22): the name in full on the polaroid, 44/48. */
  pageName: { fontFamily: fontFamily.heading, fontSize: 44, lineHeight: 48 },
  /** A person's page only: how many visits, events and hangouts, 48/54. */
  pageNumber: { fontFamily: fontFamily.heading, fontSize: 48, lineHeight: 54 },
  /** A person's page only: the answer to a prompt, 24/32. */
  pageAnswer: { fontFamily: fontFamily.heading, fontSize: 24, lineHeight: 32 },
} as const satisfies Record<string, Scale>;

export type TypeVariant = keyof typeof typeScale;

/** Weight a variant uses when none is given. */
export const DEFAULT_WEIGHT: Partial<Record<TypeVariant, FontWeight>> = {};

/** Variants set in Lora 500, whatever weight is asked for. */
export const LORA_VARIANTS: readonly TypeVariant[] = [
  'headline',
  'cafeName',
  'code',
  'section',
  'pageName',
  'pageNumber',
  'pageAnswer',
];

/** Variants read out as headings. Codes are Lora but not headings. */
export const HEADING_VARIANTS: readonly TypeVariant[] = [
  'headline',
  'cafeName',
  'section',
  'pageName',
];

/** Tabular figures for numbers in columns, codes and timers. */
export const tabularNums: TextStyle = { fontVariant: ['tabular-nums'] };
