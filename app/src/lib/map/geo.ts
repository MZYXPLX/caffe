// The Explore map's geometry, with no drawing in it so it can be tested. The ground is metres
// east and north of where the map starts; the screen shows it isometric, 2:1 (canvas map guide):
// north is up and drawn at half height, so the two street directions run at 26.6 degrees. There
// is no rotation and no tilt.
import type { Place } from '../../data';

export type Ground = { east: number; north: number };
export type Point = { x: number; y: number };
/** `k` px per metre, with the ground spot `east`, `north` drawn at the view's anchor. */
export type Camera = Ground & { k: number };
/** A drag or pinch not yet taken into the camera: the drawn layer is scaled, then moved. */
export type Gesture = { tx: number; ty: number; scale: number };

const METRES_PER_DEGREE_LAT = 111_320;
/** At Lahore's latitude, 31.5 degrees north. */
const METRES_PER_DEGREE_LON = 94_900;

export const zoom = {
  /** The three stops, for a view 390 wide. */
  street: 1.2,
  neighbourhood: 0.45,
  city: 0.03,
  min: 0.02,
  max: 2.4,
} as const;

/** The view stays inside Lahore: how far its middle may go from where the map starts. */
const BOUNDS = { east: 12_000, north: 9_000 } as const;

export function toGround(place: Place, origin: Place): Ground {
  return {
    east: (place.lon - origin.lon) * METRES_PER_DEGREE_LON,
    north: (place.lat - origin.lat) * METRES_PER_DEGREE_LAT,
  };
}

export function project(ground: Ground, camera: Camera, anchor: Point): Point {
  return {
    x: anchor.x + (ground.east - camera.east) * camera.k,
    y: anchor.y - ((ground.north - camera.north) * camera.k) / 2,
  };
}

export function unproject(point: Point, camera: Camera, anchor: Point): Ground {
  return {
    east: camera.east + (point.x - anchor.x) / camera.k,
    north: camera.north - (2 * (point.y - anchor.y)) / camera.k,
  };
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function clampCamera({ k, east, north }: Camera): Camera {
  return {
    k: clamp(k, zoom.min, zoom.max),
    east: clamp(east, -BOUNDS.east, BOUNDS.east),
    north: clamp(north, -BOUNDS.north, BOUNDS.north),
  };
}

/**
 * The gesture that scales by `scale` and keeps what was under `from` beneath `to`. `centre` is
 * the middle of the drawn layer, which the scaling turns about.
 */
export function gestureFor(from: Point, to: Point, scale: number, centre: Point): Gesture {
  return {
    scale,
    tx: to.x - centre.x - scale * (from.x - centre.x),
    ty: to.y - centre.y - scale * (from.y - centre.y),
  };
}

/** The camera that draws, without any transform, what the gesture is showing. */
export function commitGesture(
  camera: Camera,
  { tx, ty, scale }: Gesture,
  anchor: Point,
  centre: Point,
): Camera {
  // The spot of the untransformed layer that now shows at the anchor becomes the middle.
  const under = {
    x: centre.x + (anchor.x - tx - centre.x) / scale,
    y: centre.y + (anchor.y - ty - centre.y) / scale,
  };
  return clampCamera({ ...unproject(under, camera, anchor), k: camera.k * scale });
}

/** Zoom by `factor`, keeping the ground under `at` where it is. */
export function zoomAt(camera: Camera, at: Point, factor: number, anchor: Point): Camera {
  const k = clamp(camera.k * factor, zoom.min, zoom.max);
  const held = unproject(at, camera, anchor);
  const moved = unproject(at, { ...camera, k }, anchor);
  return clampCamera({
    k,
    east: camera.east + held.east - moved.east,
    north: camera.north + held.north - moved.north,
  });
}

/** Between two cameras, `t` from 0 to 1. The zoom moves by ratio, so it feels even. */
export function between(from: Camera, to: Camera, t: number): Camera {
  return {
    k: from.k * (to.k / from.k) ** t,
    east: from.east + (to.east - from.east) * t,
    north: from.north + (to.north - from.north) * t,
  };
}

/**
 * The walk from one spot to another along the two street directions, north-east and
 * north-west, with two turns, so it reads as a walk and not a straight line (map guide).
 */
export function walkRoute(from: Ground, to: Ground): Ground[] {
  const east = to.east - from.east;
  const north = to.north - from.north;
  // How far along each street direction.
  const northEast = (east + north) / 2;
  const northWest = (north - east) / 2;
  const first = { east: from.east - northWest / 3, north: from.north + northWest / 3 };
  const second = { east: first.east + northEast, north: first.north + northEast };
  return [from, first, second, to];
}

/** A screen line cut short by `by` px at its far end, so it stops at a hut's edge. */
export function trimEnd(points: Point[], by: number): Point[] {
  const line = [...points];
  let left = by;
  while (line.length > 1) {
    const end = line[line.length - 1]!;
    const before = line[line.length - 2]!;
    const length = Math.hypot(end.x - before.x, end.y - before.y);
    if (length > left) {
      const keep = (length - left) / length;
      line[line.length - 1] = {
        x: before.x + (end.x - before.x) * keep,
        y: before.y + (end.y - before.y) * keep,
      };
      return line;
    }
    left -= length;
    line.pop();
  }
  return line;
}
