// A search that found nothing may be a slip of the finger (board 8.8: "forgives small spelling slips").
// The server matches letters as typed, so the phone looks among the names it has: each word that starts
// no word of a café or an area becomes the nearest one that does.
import type { CafeSearch, Explore } from '../data/types';
import { foundNothing, normalise, searchCity, searchWords } from './search';

/** One slip in a word of 4 letters or more, two from 8. Shorter words are too like each other. */
const slipsIn = (word: string) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/**
 * How many slips turn `typed` into the start of `word`: a letter wrong, missing, too many, or two the
 * wrong way round. More than `most` is Infinity.
 */
export function slips(typed: string, word: string, most: number): number {
  const width = Math.min(word.length, typed.length + most);
  let before: number[] = [];
  let last = Array.from({ length: width + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i++) {
    const row = [i];
    for (let j = 1; j <= width; j++) {
      const same = typed[i - 1] === word[j - 1];
      let least = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1])
        least = Math.min(least, before[j - 2]! + 1);
      row.push(least);
    }
    if (Math.min(...row) > most) return Infinity;
    before = last;
    last = row;
  }
  // The start of the word is enough, as for a word typed right.
  const least = Math.min(...last);
  return least > most ? Infinity : least;
}

/** What the search finds with its slips mended; null when no name is near, or nothing was wrong. */
export function closeSearch(
  explore: Pick<Explore, 'city' | 'clock' | 'cafes'>,
  query: string,
): CafeSearch | null {
  const known = new Set<string>();
  for (const { name, shortName, area } of explore.cafes)
    for (const word of normalise(`${name} ${shortName} ${area}`).split(' ')) known.add(word);
  const words = [...known];
  let mended = false;
  const right = searchWords(query).map((typed) => {
    const most = slipsIn(typed);
    if (most === 0 || words.some((word) => word.startsWith(typed))) return typed;
    let best = typed;
    let fewest = most + 1;
    for (const word of words) {
      const n = slips(typed, word, most);
      if (n < fewest || (n === fewest && word < best)) [best, fewest] = [word, n];
    }
    mended ||= best !== typed;
    return best;
  });
  if (!mended) return null;
  const found = searchCity(explore, right.join(' '));
  return foundNothing(found) ? null : found;
}
