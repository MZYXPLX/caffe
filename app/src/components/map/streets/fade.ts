import type { StreetScene } from './types';

/** How strong the streets are at the very top, and over how many of their own units they come up. */
const TOP = 0.35;
const OVER = 68;

/** The streets coming up out of the dark at the top of a screen, as every board has them: no hard edge. */
export function fadedAtTop(scene: StreetScene): StreetScene {
  const top = scene.view[1];
  return {
    view: scene.view,
    shapes: scene.shapes.map((shape) => {
      const [d, fill, stroke, strokeWidth, opacity, strokeOpacity, round] = shape;
      const y = Number(/^M\s*-?[\d.]+[ ,]\s*(-?[\d.]+)/.exec(d)?.[1] ?? NaN);
      const strength = TOP + ((y - top) / OVER) * (1 - TOP);
      if (!(strength < 1)) return shape;
      const faded = opacity * Math.max(0, strength);
      return [d, fill, stroke, strokeWidth, faded, strokeOpacity, round];
    }),
  };
}
