// Large words with a name in them: a word is never broken in two inside itself. A double name breaks at
// its hyphen, and what is still too wide is written smaller.
import { useWindowDimensions } from 'react-native';

import { drawnSize } from '../../lib/androidTextSize';
import { HEADING_MAX_FONT_SCALE, screenGutter, typeScale } from '../../theme';
import { useTextScale } from '../ui/textScale';

/** How wide the letters of Lora are, in shares of its size, from the font's own file. */
const LETTERS: readonly (readonly [letters: string, width: number])[] = [
  ["ijl'’.,", 0.3],
  ['fIJt', 0.4],
  ['rs-?', 0.48],
  ['acegvxyzF', 0.55],
  ['ABKRTVXYC', 0.67],
  ['DGHNOQUw', 0.79],
  ['mMW', 0.95],
];
const LETTER = 0.61;
const widthOf = (word: string) =>
  [...word].reduce(
    (sum, letter) => sum + (LETTERS.find(([letters]) => letters.includes(letter))?.[1] ?? LETTER),
    0,
  );

/** A place to break that nobody sees. */
const BREAK = '\u200b';
/** Android keeps a double name whole, and breaks it anywhere when it does not fit: here it may. */
export const breakAtHyphen = (name: string) => name.replace(/-(?=\S)/g, `-${BREAK}`);

/**
 * The size of words in Lora that wrap in a room this wide: `size`, growing with the phone's text up to
 * `most` times that, and only as far as the longest word still fits on one line.
 */
export function fitWords(words: string, room: number, size: number, most: number) {
  const longest = Math.max(1, ...words.split(/[\s\u200b]+/).map(widthOf));
  const fits = room / longest;
  const fontSize = Math.min(size, Math.floor(fits));
  return { fontSize, most: Math.min(most, Math.max(1, fits / fontSize)) };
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
