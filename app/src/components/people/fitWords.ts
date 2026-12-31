// Large words with a name in them: a word is never broken in two inside itself. A double name breaks at
// its hyphen, and what is still too wide is written smaller.
import { useWindowDimensions } from 'react-native';

import { drawnSize } from '../../lib/androidTextSize';
import { HEADING_MAX_FONT_SCALE, screenGutter, typeScale } from '../../theme';
import { useTextScale } from '../ui/textScale';

/** How wide the letters of Lora are, in shares of its size, from the font's own file. */
const LETTERS: readonly (readonly [letters: string, width: number])[] = [
  ["'’", 0.2],
  ['.,', 0.25],
  ['ijl', 0.285],
  ['fI', 0.35],
  ['tJ', 0.4],
  ['r', 0.45],
  ['s-?', 0.48],
  ['avz', 0.518],
  ['cexy', 0.536],
  ['gkF', 0.555],
  ['boqS', 0.579],
  ['dpL', 0.594],
  ['hnuPZ', 0.61],
  ['ABERTY', 0.638],
  ['VX', 0.67],
  ['CK', 0.694],
  ['DGU', 0.755],
  ['HNOQw', 0.787],
  ['m', 0.903],
  ['M', 0.936],
  ['W', 1.002],
];
const LETTER = 0.61;
/** The space between two words. */
export const SPACE = 0.263;
const widthOf = (word: string) =>
  [...word].reduce(
    (sum, letter) => sum + (LETTERS.find(([letters]) => letters.includes(letter))?.[1] ?? LETTER),
    0,
  );

/** A place to break that nobody sees. */
const BREAK = '\u200b';
/** Android keeps a double name whole, and breaks it anywhere when it does not fit: here it may. */
export const breakAtHyphen = (name: string) => name.replace(/-(?=\S)/g, `-${BREAK}`);

/** The width of the longest of these words, in shares of the size it is written at. */
export const widestOf = (words: string) => Math.max(1, ...words.split(/[\s\u200b]+/).map(widthOf));

/**
 * The size of words in Lora that wrap in a room this wide: `size`, growing with the phone's text up to
 * `most` times that, and only as far as the longest word still fits on one line.
 */
export function fitWords(words: string, room: number, size: number, most: number) {
  const fits = room / widestOf(words);
  const fontSize = Math.min(size, Math.floor(fits));
  return { fontSize, most: Math.min(most, Math.max(1, fits / fontSize)) };
}

/**
 * How many lines words in Lora take at this size: on each as many as fit. `after` is what stands behind the
 * last word, and goes under it when there is no room. With it every word is a box of its own: one that breaks
 * at its hyphen has its lines to itself.
 */
export function linesOf(words: string, room: number, size: number, after = 0): number {
  const all = words.trim().split(/\s+/);
  // What fits exactly fits: a sum of letters is off by a hair.
  const most = room + 0.01;
  let lines = 1;
  let at = 0;
  all.forEach((word, i) => {
    const whole = word.replaceAll(BREAK, '');
    const breaks = after > 0 && whole !== word && widthOf(whole) * size > most;
    if (breaks && at > 0) {
      lines += 1;
      at = 0;
    }
    (after > 0 && !breaks ? [whole] : word.split(BREAK)).forEach((part, j) => {
      const wide = widthOf(part) * size;
      const gap = at > 0 && j === 0 ? SPACE * size : 0;
      if (at > 0 && at + gap + wide > most) {
        lines += 1;
        at = wide;
      } else at += gap + wide;
    });
    if (breaks) at = most;
    if (i === all.length - 1 && after > 0 && at + after > most) lines += 1;
  });
  return lines;
}

/** A screen's title that names somebody: its words, and how large they are. */
export function useFittedTitle(title: string, level: 'headline' | 'cafeName') {
  const { width } = useWindowDimensions();
  const scale = useTextScale();
  const room = width - 2 * screenGutter(width);
  const size = typeScale[level].fontSize;
  const drawn = Math.min(drawnSize(size, scale), size * HEADING_MAX_FONT_SCALE);
  const words = title.replace(/\S+/g, (word) =>
    widthOf(word) * drawn > room ? breakAtHyphen(word) : word,
  );
  const { fontSize, most } = fitWords(words, room, size, HEADING_MAX_FONT_SCALE);
  return { words, look: { style: { fontSize }, maxFontSizeMultiplier: most } };
}
