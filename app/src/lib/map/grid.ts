// The ground under the map: 2:1 diamonds with a few filled tiles (canvas Map scene), as two SVG
// path strings. It is anchored to the ground, so it moves with the map and never slides.
import { project, type Camera, type Point } from './geo';

/** The ground width of a street cell at its smallest, in metres. Cells double as you zoom out. */
const CELL_METRES = 80;

/** How wide a cell should look: 96 on the street, 48 zoomed out. */
const cellTarget = (k: number) => (k >= 0.45 ? 96 : 48);

/** The same cells are filled every time. */
const filled = (i: number, j: number) =>
  ((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0) % 11 === 0;

const n = (value: number) => Math.round(value * 10) / 10;

export function gridPaths(
  camera: Camera,
  anchor: Point,
  size: { width: number; height: number },
): { lines: string; tiles: string } {
  const doubles = Math.round(Math.log2(cellTarget(camera.k) / (CELL_METRES * camera.k)));
  const w = CELL_METRES * 2 ** doubles * camera.k;
  const h = w / 2;
  const origin = project({ east: 0, north: 0 }, camera, anchor);
  const { width, height } = size;

  // Two families of lines, y = 0.5x + c and y = -0.5x + c, each `h` apart.
  let lines = '';
  const family = (c0: number, rise: number, low: number, high: number) => {
    for (let c = c0 + Math.ceil((low - c0) / h) * h; c <= high; c += h) {
      lines += `M0 ${n(c)}L${n(width)} ${n(c + rise)}`;
    }
  };
  family(origin.y - origin.x / 2, width / 2, -width / 2, height);
  family(origin.y + origin.x / 2, -width / 2, 0, height + width / 2);

  // Cell centres sit at origin + ((s + 1) * w / 2, d * h / 2), with s and d of one parity.
  let tiles = '';
  const s0 = Math.floor(-origin.x / (w / 2)) - 2;
  const s1 = Math.ceil((width - origin.x) / (w / 2)) + 1;
  const d0 = Math.floor(-origin.y / (h / 2)) - 1;
  const d1 = Math.ceil((height - origin.y) / (h / 2)) + 1;
  for (let s = s0; s <= s1; s++) {
    for (let d = d0 + (Math.abs(d0 - s) % 2); d <= d1; d += 2) {
      if (!filled((s + d) / 2, (s - d) / 2)) continue;
      const x = origin.x + ((s + 1) * w) / 2;
      const y = origin.y + (d * h) / 2;
      const rx = w * 0.35;
      const ry = h * 0.35;
      tiles += `M${n(x - rx)} ${n(y)}L${n(x)} ${n(y - ry)}L${n(x + rx)} ${n(y)}L${n(x)} ${n(y + ry)}Z`;
    }
  }
  return { lines, tiles };
}
