// The café icon (board 3.9, D65): which building and paint a café has, what its status draws,
// and the finished drawing as shapes. Pure TypeScript, no drawing library: the SVG icon in lists
// and the Skia map both draw from `cafeIconShapes`.
import { colors, PAINTS, type Paint } from '../../theme';
import { additionShapes, type Addition } from './additions';
import {
  BUILDINGS,
  drawBuilding,
  focusRingShape,
  lotShape,
  rewardSparkleShape,
  silhouette,
  type Building,
  type IconShape,
} from './draw';

export { ADDITIONS, additionShapes, MOST_ADDITIONS, type Addition } from './additions';
export {
  BUILDING_NAME,
  BUILDING_WHAT,
  BUILDINGS,
  ellipsePath,
  focusRingShape,
  ICON_VIEW,
  polyPath,
  rewardSparkleShape,
  type Building,
  type IconShape,
} from './draw';

/** A café's own look: one of eight buildings in one of six paints. Never a status. */
export type CafeLook = { building: Building; paint: Paint };

/**
 * What the café means to this customer, drawn on the cup sign, the label and the ring only:
 * pink where they hold a card, cyan where it counts toward an active challenge, white for every
 * other café (board 4.2). The building never changes with it.
 */
export type CafeTone = 'pink' | 'cyan' | 'white';

export type CafeIconStatus = {
  tone: CafeTone;
  /** Closed now: the café dims and its lights go off. */
  closed?: boolean;
  /** The one café in focus on the map: a dashed ring in the tone's colour. */
  focused?: boolean;
  /** A reward is waiting here: a pink sparkle above, drawn into the scene. */
  rewardReady?: boolean;
  /**
   * What is going on, drawn into the scene: at most two, picked by `cafeAdditions` (boards 4.3
   * to 4.5). When given, it says whether the reward's spark shows, in place of `rewardReady`.
   */
  additions?: readonly Addition[];
};

/** What each tone says to a screen reader. */
export const TONE_MEANING: Record<CafeTone, string> = {
  pink: 'your card',
  cyan: 'counts toward your challenge',
  white: '',
};

/** The café's building and paint as the server sends them, or null when it sends none. */
export function parseCafeLook(json: unknown): CafeLook | null {
  if (!json || typeof json !== 'object') return null;
  const { building, paint } = json as { building?: unknown; paint?: unknown };
  return (BUILDINGS as readonly unknown[]).includes(building) &&
    (PAINTS as readonly unknown[]).includes(paint)
    ? { building: building as CafeLook['building'], paint: paint as CafeLook['paint'] }
    : null;
}

/**
 * A café's look. Every café has one from the day it is added (D65), and the server's reads carry
 * it. One without, as in the simulated world, gets a fixed look from its id, so it never changes
 * between visits.
 */
export function cafeLook(cafe: { id: string; look?: CafeLook | null }): CafeLook {
  if (cafe.look) return cafe.look;
  let hash = 0;
  for (const ch of cafe.id) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const n = Math.abs(hash);
  return {
    building: BUILDINGS[n % BUILDINGS.length],
    paint: PAINTS[Math.floor(n / BUILDINGS.length) % PAINTS.length],
  };
}

/** The colour token of a status: for the cup sign, the name label and the ring. */
export function toneColor(tone: CafeTone): string {
  return colors[tone];
}

const buildingCache = new Map<string, IconShape[]>();

/** The lot and building with its cup sign. Drawn once per look, tone and open or closed. */
export function buildingShapes(look: CafeLook, tone: CafeTone, closed: boolean): IconShape[] {
  const key = `${look.building}.${look.paint}.${tone}.${closed ? 1 : 0}`;
  let shapes = buildingCache.get(key);
  if (!shapes) {
    shapes = [lotShape, ...drawBuilding(look.building, look.paint, toneColor(tone), closed)];
    buildingCache.set(key, shapes);
  }
  return shapes;
}

/** Everything a café icon draws, back to front: the building, then the ring and sparkle. */
export function cafeIconShapes(look: CafeLook, status: CafeIconStatus): IconShape[] {
  const closed = status.closed ?? false;
  const shapes = buildingShapes(look, status.tone, closed);
  const extra: IconShape[] = [];
  if (status.focused) extra.push(focusRingShape(toneColor(status.tone), closed));
  if (status.additions) extra.push(...additionShapes(look.building, status.additions, closed));
  else if (status.rewardReady) extra.push(rewardSparkleShape);
  return extra.length ? [...shapes, ...extra] : shapes;
}

/** A flat dark copy of the building, to lay under a café shown faded on the map. */
export function cafeSilhouette(look: CafeLook): IconShape[] {
  return silhouette(buildingShapes(look, 'white', false));
}

/**
 * Words for a screen reader: "Grove Coffee, your card, reward ready, closed". The map adds the
 * walk and hours (CLAUDE.md, Accessibility).
 */
export function cafeIconLabel(name: string, status: CafeIconStatus): string {
  return [
    name,
    TONE_MEANING[status.tone] || null,
    status.rewardReady ? 'reward ready' : null,
    status.closed ? 'closed' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** Height of an icon `width` wide: the board's 112 by 118. */
export function cafeIconHeight(width: number): number {
  return Math.round((width * 118) / 112);
}
