// The map's finger handling, apart from React Native so it can be tested: one finger pans, two
// pinch, a double tap zooms in and a single tap on the ground clears the selection.
import { explore as size } from '../../theme';
import {
  commitGesture,
  gestureFor,
  zoom,
  zoomAt,
  type Camera,
  type Gesture,
  type Point,
} from './geo';

export type PanProps = {
  camera: Camera;
  anchor: Point;
  /** The middle of the view, which the drawn layer scales about. */
  centre: Point;
  /** Move and scale the drawn layer while fingers are down. */
  show: (gesture: Gesture) => void;
  /** Redraw from this camera. */
  commit: (camera: Camera) => void;
  /** Ease to this camera (the double tap). */
  moveTo: (camera: Camera) => void;
  /** A tap on empty ground. */
  clear: () => void;
  /** A finger came down: stop any easing under way. */
  stop: () => void;
};

export const STILL: Gesture = { tx: 0, ty: 0, scale: 1 };

const midpoint = (p: Point[]) =>
  p.length > 1 ? { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 } : p[0]!;

const spread = (p: Point[]) =>
  p.length > 1 ? Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y) : 0;

export function panTracker() {
  let props: PanProps | null = null;
  // The gesture so far, and what it is measured from while the same fingers are down.
  let gesture = STILL;
  let base = STILL;
  let from: Point[] = [];
  let moved = false;
  let startedAt: Point = { x: 0, y: 0 };
  let lastTap = { time: 0, x: 0, y: 0 };

  return {
    /** The latest camera and handlers. */
    set(next: PanProps) {
      props = next;
    },
    /** Fingers down, as points within the map. */
    start(points: Point[]) {
      props?.stop();
      from = points;
      startedAt = points[0]!;
      gesture = base = STILL;
      moved = false;
    },
    move(points: Point[]) {
      if (!props) return;
      // A finger came or went: measure from here on.
      if (points.length !== from.length) {
        from = points;
        base = gesture;
        return;
      }
      const { camera, centre } = props;
      const was = midpoint(from);
      const is = midpoint(points);
      const ratio = spread(from) ? spread(points) / spread(from) : 1;
      const scale = Math.min(
        zoom.max / camera.k,
        Math.max(zoom.min / camera.k, base.scale * ratio),
      );
      // The spot of the untouched layer that was under the fingers stays under them.
      const held = {
        x: centre.x + (was.x - base.tx - centre.x) / base.scale,
        y: centre.y + (was.y - base.ty - centre.y) / base.scale,
      };
      gesture = gestureFor(held, is, scale, centre);
      if (points.length > 1 || Math.hypot(is.x - startedAt.x, is.y - startedAt.y) > size.tapSlop) {
        moved = true;
      }
      if (moved) props.show(gesture);
    },
    end(now: number = Date.now()) {
      if (!props) return;
      if (moved) {
        props.commit(commitGesture(props.camera, gesture, props.anchor, props.centre));
        return;
      }
      const near = Math.hypot(startedAt.x - lastTap.x, startedAt.y - lastTap.y) < 40;
      if (near && now - lastTap.time < size.doubleTapMs) {
        props.moveTo(zoomAt(props.camera, startedAt, 2, props.anchor));
        lastTap = { time: 0, x: 0, y: 0 };
        return;
      }
      lastTap = { time: now, ...startedAt };
      props.clear();
    },
  };
}
