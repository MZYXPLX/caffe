// The catalogue part: what the invented cafés are doing.

export type CataloguePart = {
  /** Cafés shown as new, with under 5 reviews (board 4d shows Grove so). */
  newCafes: string[];
  /** The only cafés there are, with their reviews so far (launch day); absent for every one. */
  only?: { id: string; reviews: number; rating: number | null }[];
};
