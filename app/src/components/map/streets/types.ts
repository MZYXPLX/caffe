/**
 * One part of a night street: path data, fill and stroke as indexes into STREET_INK (-1 for
 * none), stroke width, opacity, stroke opacity, and 1 for round caps and joins.
 */
export type StreetShape = readonly [
  d: string,
  fill: number,
  stroke: number,
  strokeWidth: number,
  opacity: number,
  strokeOpacity: number,
  round: 0 | 1,
];

/** A drawn piece of street, in its board's own units: view is x, y, width, height. */
export type StreetScene = {
  view: readonly [number, number, number, number];
  shapes: readonly StreetShape[];
};
