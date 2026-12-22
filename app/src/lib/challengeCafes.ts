// Which cafés a challenge still needs (D107), for the map's cyan, the lists and the challenge page
// (4.2, 5.12, 11.4). The simulated world and the server's data both take neighbourhoods from here.

/** The first `left` neighbourhoods, by their first café in the order given. */
export function nearestAreas(cafes: readonly { area: string }[], left: number): string[] {
  return [...new Set(cafes.map((cafe) => cafe.area))].slice(0, Math.max(0, left));
}

/**
 * The cafés to visit next for one challenge, of those that count, given nearest first: as many as
 * are left to do. A neighbourhoods challenge needs neighbourhoods, not cafés, so it takes every
 * café of the nearest neighbourhoods left.
 */
export function nearestNeeded<T extends { area: string }>(
  cafes: readonly T[],
  left: number,
  byArea: boolean,
): T[] {
  if (!byArea) return cafes.slice(0, Math.max(0, left));
  const next = new Set(nearestAreas(cafes, left));
  return cafes.filter((cafe) => next.has(cafe.area));
}
