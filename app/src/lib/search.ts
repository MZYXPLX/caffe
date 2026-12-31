// Searching cafés and neighbourhoods by name (canvas 5b and 5c). A search matches the starts of
// words, whatever the letter case or accents: "gulb" finds Gulberg III, "cafe" finds Café, and
// "gulberg 3" finds Gulberg III. The invented source searches with this; the server searches the same
// way (search_cafes), giving the same shape.
import type { AreaGroup, CafeSearch, MapCafe, Neighbourhood } from '../data/types';
import { areaGroup } from './areas';
import { rankOrder } from './rankedList';

/** How many cafés a search gives by name, and of the neighbourhood it found, as the server does. */
export const MOST_NAMED = 50;
export const MOST_IN_AREA = 100;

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

/**
 * How well a name fits a search: 0 it is that name, 1 it starts with it, 2 every word of the search starts
 * a word of it, null not at all. Fern House is also Fernhouse. An empty search fits nothing.
 */
export function matchOf(name: string, query: string): 0 | 1 | 2 | null {
  const typed = normalise(query);
  const plain = normalise(name);
  if (!typed || !plain) return null;
  const figures = plain
    .split(' ')
    .map((word) => ROMAN[word] ?? word)
    .join(' ');
  const forms: [form: string, typed: string][] = [
    [plain, typed],
    [figures, typed],
    [plain.replaceAll(' ', ''), typed.replaceAll(' ', '')],
  ];
  if (forms.some(([form, t]) => form === t)) return 0;
  if (forms.some(([form, t]) => form.startsWith(t))) return 1;
  const words = ` ${plain} ${figures}`;
  return typed.split(' ').every((part) => words.includes(` ${part}`)) ? 2 : null;
}

/** Whether a name fits a search at all. */
export const nameMatches = (name: string, query: string): boolean => matchOf(name, query) !== null;

/** The better of two fits. */
const best = (...fits: (number | null)[]): number | null =>
  fits.reduce((a, b) => (a === null ? b : b === null ? a : Math.min(a, b)), null);

/** Every neighbourhood with cafés, the most cafés first, then by name. */
export function neighbourhoodsOf(cafes: readonly Pick<MapCafe, 'area'>[]): Neighbourhood[] {
  const counts = new Map<string, number>();
  for (const cafe of cafes) counts.set(cafe.area, (counts.get(cafe.area) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, cafes: count }))
    .sort((a, b) => b.cafes - a.cafes || a.name.localeCompare(b.name));
}

/** Every group of two or more neighbourhoods, the most cafés first, then by name. */
function groupsOf(areas: readonly Neighbourhood[]): AreaGroup[] {
  const groups = new Map<string, AreaGroup>();
  for (const { name, cafes } of areas) {
    const group = areaGroup(name);
    const known = groups.get(group) ?? { name: group, cafes: 0, areas: [] };
    groups.set(group, {
      name: group,
      cafes: known.cafes + cafes,
      areas: [...known.areas, name],
    });
  }
  return [...groups.values()]
    .filter((group) => group.areas.length > 1)
    .sort((a, b) => b.cafes - a.cafes || a.name.localeCompare(b.name));
}

/** What fits a search, the best first; equals stay in the order they came in. */
function fitting<T>(list: readonly T[], fit: (item: T) => number | null): T[] {
  return list
    .map((item) => ({ item, fits: fit(item) }))
    .filter((row): row is { item: T; fits: number } => row.fits !== null)
    .sort((a, b) => a.fits - b.fits)
    .map(({ item }) => item);
}

/**
 * What a search finds among one city's cafés. An empty search lists the city, every group and every
 * neighbourhood, to pick one from. Otherwise the best matches first: the groups and neighbourhoods named,
 * the cafés in the best of them, and the cafés named elsewhere.
 */
export function searchCity(
  city: { city: string; clock: number; cafes: readonly MapCafe[] },
  query: string,
): CafeSearch {
  const all = neighbourhoodsOf(city.cafes);
  const whole: Neighbourhood = { name: city.city, cafes: city.cafes.length };
  const { clock } = city;
  if (searchWords(query).length === 0) {
    const groups = groupsOf(all);
    const none = { inArea: null, named: [], namedTotal: 0 };
    return { query, city: whole, groups, neighbourhoods: all, ...none, clock };
  }

  const groups = fitting(groupsOf(all), (group) => matchOf(group.name, query));
  const neighbourhoods = fitting(
    all,
    (hood) => matchOf(hood.name, query) ?? (nameMatches(areaGroup(hood.name), query) ? 3 : null),
  );
  // A group before its neighbourhoods, where they fit the same.
  const places: AreaGroup[] = [
    ...groups,
    ...neighbourhoods.map((hood) => ({ ...hood, areas: [hood.name] })),
  ].sort((a, b) => b.cafes - a.cafes);
  const place = fitting(places, (p) => matchOf(p.name, query) ?? 3)[0] ?? null;
  const inside = (cafe: MapCafe) => place !== null && place.areas.includes(cafe.area);
  const inArea = place && {
    area: place.name,
    areas: place.areas,
    total: place.cafes,
    cafes: rankOrder(city.cafes.filter(inside), 'city').slice(0, MOST_IN_AREA),
  };
  const named = fitting(rankOrder(city.cafes, 'city'), (cafe) =>
    inside(cafe) ? null : best(matchOf(cafe.name, query), matchOf(cafe.shortName, query)),
  );
  return {
    query,
    city: nameMatches(city.city, query) ? whole : null,
    groups,
    neighbourhoods,
    inArea,
    named: named.slice(0, MOST_NAMED),
    namedTotal: named.length,
    clock,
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
