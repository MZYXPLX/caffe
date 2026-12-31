import type { StreetScene } from './types';

/** How strong the streets are at the very top, and over how many of their own units they come up. */
const TOP = 0.35;
const OVER = 68;

/**
 * The streets coming up out of the dark at the top of a screen, as every board has them: no hard edge.
 * `from` is how strong they are there; `below`, over how many of their units they go down into it again,
 * under words that stand on them.
 */
export function fadedAtTop(
  scene: StreetScene,
  { from = TOP, over = OVER, below = 0 }: { from?: number; over?: number; below?: number } = {},
): StreetScene {
  const top = scene.view[1];
  const end = top + scene.view[3];
  return {
    view: scene.view,
    shapes: scene.shapes.map((shape) => {
      const [d, fill, stroke, strokeWidth, opacity, strokeOpacity, round] = shape;
      const y = Number(/^M\s*-?[\d.]+[ ,]\s*(-?[\d.]+)/.exec(d)?.[1] ?? NaN);
      const strength = Math.min(
        from + ((y - top) / over) * (1 - from),
        below > 0 ? (end - y) / below : 1,
      );
      if (!(strength < 1)) return shape;
      const faded = opacity * Math.max(0, strength);
      return [d, fill, stroke, strokeWidth, faded, strokeOpacity, round];
    }),
  };
}
