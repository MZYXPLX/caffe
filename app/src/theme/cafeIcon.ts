// Drawing colours of the café icons (boards 3.9, 4.1 and 4.2; source design/source/cafes.js).
// These are the greys, glass and garden greens inside the little buildings. They never carry a
// meaning and are never used outside the café drawing. Status colours (pink, white, cyan) and the
// building paints come from colors.ts.

export const cafeInk = {
  /** The night, and every outline between parts of a building. */
  night: '#090C10',
  /** The lot the café stands on, and its edge. */
  lot: '#161C22',
  lotEdge: '#384048',
  /** A closed café's paint is mixed this far toward the inner surface. */
  closedPaintTo: '#242C31',
  closedPaintMix: 0.62,

  /** Walls: left, right and roof, lit and closed. */
  wallLeft: '#3C4750',
  wallRight: '#2D373F',
  wallTop: '#4A5660',
  wallLeftClosed: '#252D34',
  wallRightClosed: '#1C2329',
  wallTopClosed: '#2C353D',

  /** Window light, and the window with the light off. */
  light: '#F3F5F6',
  windowClosed: '#12181D',
  windowClosedRight: '#0E1317',
  doorClosed: '#161C22',

  /** Awning stripes and trims when closed, or beside a cream building. */
  stripeClosed: '#38424A',
  stripeClosedRight: '#2B343C',
  stripeClosedHem: '#242C31',
  stripeOnCream: '#56626C',
  stripeOnCreamRight: '#434E57',
  /** Trims of an unpainted closed building, and a closed table top. */
  trimClosed: '#48525B',

  /** Furniture: stools, table legs, posts, the hubcaps of the van. */
  furniture: '#8B96A0',
  furnitureClosed: '#38424A',
  /** The cup sign and the van's tyres when the lights are off. */
  off: '#5C6670',

  /** Trees, planters and the garden lot. */
  trunk: '#2F5546',
  leaf: '#1F3A30',
  leafEdge: '#3C6B58',
  leafClosed: '#12211C',
  leafEdgeClosed: '#1F3A30',
  gardenLot: '#14251F',
  gardenLotClosed: '#0E1614',
  gardenLotEdge: '#1F3A30',
} as const;

/** Mixes two #RRGGBB colours: `t` 0 is `a`, 1 is `b`. */
export function mixColor(a: string, b: string, t: number): string {
  const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const A = parts(a);
  const B = parts(b);
  return (
    '#' +
    A.map((v, i) =>
      Math.round(v + (B[i] - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
      .join('')
      .toUpperCase()
  );
}
