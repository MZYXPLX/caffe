// The catalogue part: what the invented cafés are doing.

export type CataloguePart = {
  /** Cafés shown as new, with under 5 reviews (board 4d shows Grove so). */
  newCafes: string[];
  /** The map has every café of the city, as the real one has, and not only the ten of its board. */
  wholeCity?: boolean;
  /** The only cafés there are, with their reviews so far (launch day); absent for every one. */
  only?: { id: string; reviews: number; rating: number | null }[];
};
