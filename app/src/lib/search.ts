// Searching cafés and neighbourhoods by name (canvas 5b and 5c). A search matches the starts of
// words, whatever the letter case or accents: "gulb" finds Gulberg III, "cafe" finds Café, and
// "gulberg 3" finds Gulberg III. The invented source searches with this; the server will search
// its own way, giving the same shape.
import type { CafeSearch, MapCafe, Neighbourhood } from '../data/types';
import { rankOrder } from './rankedList';

/** Lower case, no accents, words split by anything that is not a letter or a figure. */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Roman numerals as Lahore writes neighbourhoods: Gulberg III is also Gulberg 3. */
const ROMAN: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
};

/** The words of a search, normalised; none for an empty or blank search. */
export const searchWords = (query: string) => normalise(query).split(' ').filter(Boolean);

/** Every word of the search starts a word of the name. An empty search matches nothing. */
export function nameMatches(name: string, query: string): boolean {
  const parts = searchWords(query);
  if (parts.length === 0) return false;
  const words = normalise(name)
    .split(' ')
    .map((word) => (ROMAN[word] ? [word, ROMAN[word]] : [word]));
  return parts.every((part) => words.some((forms) => forms.some((w) => w.startsWith(part))));
}

/** Every neighbourhood with partner cafés, the most cafés first, then by name. */
export function neighbourhoodsOf(cafes: readonly Pick<MapCafe, 'area'>[]): Neighbourhood[] {
  const counts = new Map<string, number>();
  for (const cafe of cafes) counts.set(cafe.area, (counts.get(cafe.area) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, cafes: count }))
    .sort((a, b) => b.cafes - a.cafes || a.name.localeCompare(b.name));
}

/**
 * What a search finds among one city's cafés. An empty search lists the city and every
 * neighbourhood, to pick one from. Otherwise: the neighbourhoods named, every café in the first
 * of them, and the cafés named elsewhere.
 */
export function searchCity(
  city: { city: string; clock: number; cafes: readonly MapCafe[] },
  query: string,
): CafeSearch {
  const all = neighbourhoodsOf(city.cafes);
  const whole: Neighbourhood = { name: city.city, cafes: city.cafes.length };
  if (searchWords(query).length === 0) {
    return { query, city: whole, neighbourhoods: all, inArea: null, named: [], clock: city.clock };
  }

  const neighbourhoods = all.filter((hood) => nameMatches(hood.name, query));
  const first = neighbourhoods[0]?.name ?? null;
  const inArea =
    first === null
      ? null
      : {
          area: first,
          cafes: rankOrder(
            city.cafes.filter((cafe) => cafe.area === first),
            'area',
          ),
        };
  const named = rankOrder(
    city.cafes.filter(
      (cafe) =>
        cafe.area !== first &&
        (nameMatches(cafe.name, query) || nameMatches(cafe.shortName, query)),
    ),
    'city',
  );
  return {
    query,
    city: nameMatches(city.city, query) ? whole : null,
    neighbourhoods,
    inArea,
    named,
    clock: city.clock,
  };
}

/** The search found nothing at all (canvas 5c). */
export const foundNothing = (search: CafeSearch) =>
  search.city === null &&
  search.neighbourhoods.length === 0 &&
  search.inArea === null &&
  search.named.length === 0;

/**
 * A name in pieces, with the part the search matched marked, for showing it in bold (canvas 5b:
 * "**Gulb**erg III"). A Roman numeral found by its figure is marked whole.
 */
export function matchParts(name: string, query: string): { text: string; match: boolean }[] {
  const parts = searchWords(query);
  const pieces: { text: string; match: boolean }[] = [];
  const push = (text: string, match: boolean) => {
    if (!text) return;
    const last = pieces[pieces.length - 1];
    if (last && last.match === match) last.text += text;
    else pieces.push({ text, match });
  };
  name.split(/(\s+)/).forEach((word) => {
    const plain = normalise(word);
    const roman = ROMAN[plain];
    const hit = parts.find((part) => plain.startsWith(part));
    if (plain && hit) {
      // Accents come off one letter at a time, so the match covers as many letters of the word.
      push(word.slice(0, hit.length), true);
      push(word.slice(hit.length), false);
    } else if (roman && parts.some((part) => roman.startsWith(part))) {
      push(word, true);
    } else {
      push(word, false);
    }
  });
  return pieces;
}
