// The map that moves: one finger pans, two pinch, a double tap zooms in (canvas map guide). It
// uses React Native's PanResponder, so no new native package is needed. While a finger is down
// the drawn layer is only moved and scaled; the huts are redrawn when it lifts.
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
} from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import type { Explore } from '../../data';
import type { Filters } from '../../lib/map/cafes';
import { anchorFor, cafeCamera, clusterCamera, streetCamera } from '../../lib/map/camera';
import { between, type Camera, type Gesture, type Point } from '../../lib/map/geo';
import { panTracker } from '../../lib/map/pan';
import { buildScene, type SceneHut } from '../../lib/map/scene';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, explore as size } from '../../theme';
import { useTextScalePreview } from '../ui/textScale';
import { MapScene } from './MapScene';

export type MapHandle = {
  /** Back to the customer at street zoom. */
  locate: () => void;
};

export type MapViewProps = {
  explore: Explore;
  filters: Filters;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  view: { width: number; height: number };
  camera: Camera;
  onCamera: (camera: Camera) => void;
  /** The height at the bottom hidden by the card. */
  covered: number;
  fontScale: number;
  ref?: Ref<MapHandle>;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Calls `step` each frame with 0 to 1 over `ms`. Returns a way to stop it. */
function run(ms: number, step: (t: number) => void): () => void {
  const start = Date.now();
  let frame = 0;
  const tick = () => {
    const t = Math.min(1, (Date.now() - start) / ms);
    step(easeOut(t));
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

export function MapView({
  explore,
  filters,
  selectedId,
  onSelect,
  view,
  camera,
  onCamera,
  covered,
  fontScale,
  ref,
}: MapViewProps) {
  const reduceMotion = useReduceMotion();
  const preview = useTextScalePreview();
  const anchor = anchorFor(view);
  const centre = { x: view.width / 2, y: view.height / 2 };
  const textScale = Math.min(size.maxLabelScale, Math.max(fontScale, preview));
  const scene = buildScene({
    explore,
    filters,
    selectedId,
    camera,
    anchor,
    view,
    covered,
    textScale,
  });

  // The drag or pinch under way, applied to the drawn layer.
  const [move] = useState(() => ({
    tx: new Animated.Value(0),
    ty: new Animated.Value(0),
    scale: new Animated.Value(1),
  }));
  const show = ({ tx, ty, scale }: Gesture) => {
    move.tx.setValue(tx);
    move.ty.setValue(ty);
    move.scale.setValue(scale);
  };
  // Once the new camera is drawn, the layer goes back to rest in the same frame.
  useLayoutEffect(() => {
    move.tx.setValue(0);
    move.ty.setValue(0);
    move.scale.setValue(1);
  }, [camera, move]);

  const stopMove = useRef<() => void>(() => {});
  const moveTo = (target: Camera) => {
    stopMove.current();
    if (reduceMotion !== false) {
      onCamera(target);
      return;
    }
    const from = camera;
    stopMove.current = run(size.cameraMs, (t) => onCamera(between(from, target, t)));
  };

  // Selecting a café eases it to the middle and draws the route from you.
  const [drawing, setDrawing] = useState({ id: selectedId, progress: 1 });
  const progress = reduceMotion !== false || drawing.id === selectedId ? drawing.progress : 0;
  const previous = useRef(selectedId);
  useEffect(() => {
    if (previous.current === selectedId) return;
    previous.current = selectedId;
    const cafe = explore.cafes.find((c) => c.id === selectedId);
    if (!cafe) return;
    moveTo(cafeCamera(explore, cafe, camera, view, covered));
    if (reduceMotion !== false) return;
    return run(size.routeMs, (t) => setDrawing({ id: selectedId, progress: t }));
    // Only a change of selection starts this; the camera it reads is the one at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  useEffect(() => () => stopMove.current(), []);

  useImperativeHandle(ref, () => ({ locate: () => moveTo(streetCamera(view)) }));

  function press(hut: SceneHut) {
    if (hut.cluster) moveTo(clusterCamera(explore, hut.cluster, view));
    else onSelect(hut.id);
  }

  const [tracker] = useState(panTracker);
  useLayoutEffect(() => {
    tracker.set({
      camera,
      anchor,
      centre,
      show,
      commit: onCamera,
      moveTo,
      clear: () => onSelect(null),
      stop: () => stopMove.current(),
    });
  });

  // Where the map is on the screen, to turn a touch into a point within it.
  const area = useRef<ComponentRef<typeof View>>(null);
  const [origin] = useState(() => ({ x: 0, y: 0 }));
  const measure = () => {
    area.current?.measureInWindow?.((x, y) => Object.assign(origin, { x, y }));
  };

  const [responder] = useState(() => {
    const points = (event: GestureResponderEvent): Point[] => {
      const { touches, pageX, pageY } = event.nativeEvent;
      const list = touches?.length ? touches : [{ pageX, pageY }];
      return list.slice(0, 2).map((t) => ({ x: t.pageX - origin.x, y: t.pageY - origin.y }));
    };
    const dragging = (_: unknown, g: { dx: number; dy: number; numberActiveTouches: number }) =>
      g.numberActiveTouches > 1 || Math.hypot(g.dx, g.dy) > size.tapSlop;

    return PanResponder.create({
      // A touch on a hut or a label is theirs until it moves.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: dragging,
      onMoveShouldSetPanResponderCapture: dragging,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => tracker.start(points(event)),
      onPanResponderMove: (event) => tracker.move(points(event)),
      onPanResponderRelease: () => tracker.end(),
      onPanResponderTerminate: () => tracker.end(),
    });
  });

  return (
    <View
      ref={area}
      testID="map"
      onLayout={measure}
      style={[styles.area, view]}
      {...responder.panHandlers}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateX: move.tx }, { translateY: move.ty }, { scale: move.scale }] },
        ]}
      >
        <MapScene
          scene={scene}
          explore={explore}
          camera={camera}
          anchor={anchor}
          view={view}
          routeProgress={reduceMotion !== false ? 1 : progress}
          onHut={press}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
});
