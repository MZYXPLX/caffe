// Colour tokens from CLAUDE.md "Design rules". Only some for now; the rest arrive in M1.
export const colors = {
  bg: '#090C10',
  text: '#F3F5F6',
  textMuted: '#8B96A0',
} as const;

export type ColorToken = keyof typeof colors;
