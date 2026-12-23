// The codes people read out and type: a counter phone's (K7P4-8QMX) and a one-time link's
// (K7P4-8QMX-2RTN). No 0, 1, I, L or O in one. The server takes them however they are typed.

/** Letters and digits only, large, at most `length` of them. */
export const cleanShortCode = (raw: string, length: number): string =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, length);

/** In groups of four, as it is shown everywhere. */
export const groupShortCode = (code: string): string => (code.match(/.{1,4}/g) ?? []).join('-');

/** Spelled out, so a screen reader does not try to say it as a word. */
export const spokenShortCode = (code: string): string =>
  code.replace(/-/g, ',').split('').join(' ').replace(/ , /g, ', ');
