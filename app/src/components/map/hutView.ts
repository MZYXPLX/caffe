// The hut's view box, apart from the drawing so that placing a hut needs no Skia.

/** Canvas Hut board: 112 by 118, with x starting at -6. */
export const HUT_VIEW = {
  x: -6,
  width: 112,
  height: 118,
  /** The middle of the base plate: where the hut stands on the ground. */
  ground: { x: 50, y: 88 },
  /** The top point of the top face: labels sit just above it. */
  roof: 22.5,
} as const;

/** How a hut `width` px wide sits on a ground point: its top-left corner and height. */
export function hutPlace(at: { x: number; y: number }, width: number) {
  const scale = width / HUT_VIEW.width;
  const left = at.x - (HUT_VIEW.ground.x - HUT_VIEW.x) * scale;
  const top = at.y - HUT_VIEW.ground.y * scale;
  return {
    left,
    top,
    width,
    height: HUT_VIEW.height * scale,
    scale,
    /** The top of the roof, where a label hangs from. */
    roof: top + HUT_VIEW.roof * scale,
  };
}
