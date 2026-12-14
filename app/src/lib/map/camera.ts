// Where the map looks: at the start, when a café is selected, when a cluster is tapped and when
// you ask to come back to yourself.
import type { Explore, MapCafe } from '../../data';
import { explore as size } from '../../theme';
import type { Cluster } from './cafes';
import { toGround, zoom, type Camera, type Point } from './geo';

export type View = { width: number; height: number };

/** The card at the bottom on a first look, roughly. */
const CARD = 150;

/** The fixed point of the view the camera's ground spot is drawn at. */
export function anchorFor({ width, height }: View): Point {
  return { x: width / 2, y: Math.round(Math.max(height * 0.3, (height - CARD) / 2 + 6)) };
}

/** Street zoom around the customer, so the near cafés sit above the card (canvas 3a). */
export function streetCamera({ width, height }: View): Camera {
  const fit = Math.min(width / 390, (height - CARD) / 360);
  return { k: zoom.street * Math.min(1, Math.max(0.65, fit)), east: 82, north: 175 };
}

/** The whole city, the neighbourhoods as clusters (canvas 3c). */
export function cityCamera({ width }: View): Camera {
  return { k: 0.032 * Math.min(1, width / 390), east: 1200, north: -1800 };
}

/** The café in the middle of what is left above `covered`, at street zoom. */
export function cafeCamera(
  explore: Explore,
  cafe: MapCafe,
  from: Camera,
  view: View,
  covered: number,
): Camera {
  const k = from.k < zoom.neighbourhood ? streetCamera(view).k : from.k;
  const { east, north } = toGround(cafe, explore.centre);
  const anchor = anchorFor(view);
  // The hut stands above its ground point, so that point goes a little under the middle.
  const middle = (view.height - covered) / 2 + size.hutStreet * 0.3;
  return { k, east, north: north - (2 * (anchor.y - middle)) / k };
}

/** Close enough that a cluster's huts stand apart. */
export function clusterCamera(explore: Explore, cluster: Cluster, view: View): Camera {
  const spots = cluster.cafes.map((cafe) => toGround(cafe, explore.centre));
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  const middle = (values: number[]) => (Math.max(...values) + Math.min(...values)) / 2;
  const easts = spots.map((s) => s.east);
  const norths = spots.map((s) => s.north);
  const fit = Math.min(
    (view.width * 0.6) / Math.max(1, span(easts)),
    (view.height * 0.8) / Math.max(1, span(norths)),
  );
  return {
    k: Math.min(streetCamera(view).k, Math.max(zoom.neighbourhood, fit)),
    east: middle(easts),
    north: middle(norths),
  };
}
