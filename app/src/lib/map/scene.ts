// What the map draws for one camera: where each hut, cluster, label and the walking route go, in
// view coordinates. No drawing here, so it can be tested.
import type { Explore } from '../../data';
import { explore as size } from '../../theme';
import {
  cafesWord,
  groupNear,
  hutTone,
  isOpen,
  placeLabels,
  rewardReady,
  shownCafes,
  timeOfDay,
  toCluster,
  type Box,
  type Cluster,
  type Filters,
  type Placed,
  type Tone,
} from './cafes';
import { project, toGround, trimEnd, walkRoute, zoom, type Camera, type Point } from './geo';

export type SceneInput = {
  explore: Explore;
  filters: Filters;
  selectedId: string | null;
  camera: Camera;
  anchor: Point;
  view: { width: number; height: number };
  /** The height at the bottom of the view hidden by the card. */
  covered: number;
  /** How large labels are drawn: the system font scale, capped. */
  textScale: number;
};

export type SceneHut = {
  id: string;
  /** Where it stands. */
  at: Point;
  width: number;
  tone: Tone;
  closed: boolean;
  selected: boolean;
  rewardReady: boolean;
  /** Set for several cafés in one stack. */
  cluster: Cluster | null;
  cafe: Placed['cafe'] | null;
};

export type SceneLabel = {
  /** The hut's id. */
  id: string;
  text: string;
  /** The middle of the label's bottom edge. */
  at: Point;
  tone: Tone | 'muted';
  filled: boolean;
  diamond: boolean;
};

export type Scene = {
  /** Zoomed out far enough that near huts merge. */
  clustered: boolean;
  /** Back to front. */
  huts: SceneHut[];
  labels: SceneLabel[];
  you: Point | null;
  route: Point[] | null;
  areas: { name: string; at: Point }[];
  /** Cafés whose huts are inside the view. */
  inView: number;
};

/** Average width of a 13px label character, and the label's padding, border and diamond. */
const CHAR = 6.8;
const CHIP = 22;
const DIAMOND = 15;
const EDGE = 8;

export function hutWidth(k: number, clustered: boolean, isCluster: boolean): number {
  if (isCluster) return size.hutCluster;
  if (clustered) return size.hutFar;
  return k >= 0.8 ? size.hutStreet : size.hutCluster;
}

const PRIORITY: Record<Tone | 'muted', number> = { pink: 2, lime: 3, cyan: 4, muted: 5 };

export function buildScene(input: SceneInput): Scene {
  const { explore, filters, selectedId, camera, anchor, view, covered, textScale } = input;
  const origin = explore.centre;
  const spot = (place: { lat: number; lon: number }) =>
    project(toGround(place, origin), camera, anchor);
  const clustered = camera.k < zoom.neighbourhood;

  // Zoomed out, a stack counts closed cafés too and dims only when all are closed (map guide),
  // so "Open now" waits until you are close enough to see each café.
  const shown = shownCafes(explore, clustered ? { ...filters, openNow: false } : filters);
  const spots: Placed[] = shown.map((cafe) => ({
    cafe,
    at: spot(cafe),
  }));
  // The selected café always stands on its own.
  const groups = clustered
    ? [
        ...groupNear(spots.filter((s) => s.cafe.id !== selectedId)),
        ...spots.filter((s) => s.cafe.id === selectedId).map((s) => [s]),
      ]
    : spots.map((s) => [s]);

  const huts: SceneHut[] = groups
    .map((group): SceneHut => {
      if (group.length > 1) {
        const cluster = toCluster(group, explore.clock);
        return {
          id: cluster.id,
          at: cluster.at,
          width: hutWidth(camera.k, clustered, true),
          tone: cluster.tone,
          closed: cluster.closed,
          selected: false,
          rewardReady: false,
          cluster,
          cafe: null,
        };
      }
      const { cafe, at } = group[0]!;
      return {
        id: cafe.id,
        at,
        width: hutWidth(camera.k, clustered, false),
        tone: hutTone(cafe),
        closed: !isOpen(cafe, explore.clock),
        selected: cafe.id === selectedId,
        rewardReady: rewardReady(cafe),
        cluster: null,
        cafe,
      };
    })
    .sort((a, b) => a.at.y - b.at.y);

  const visible = (at: Point) =>
    at.x > -20 && at.x < view.width + 20 && at.y > 0 && at.y < view.height - covered + 40;

  type Candidate = Box & SceneLabel & { priority: number; short?: string };
  const boxFor = (text: string, at: Point, diamond: boolean) => {
    const width = text.length * CHAR * textScale + CHIP + (diamond ? DIAMOND : 0);
    const height = 18 * textScale + 10;
    // Kept inside the screen's edges.
    const x = Math.min(Math.max(at.x, EDGE + width / 2), view.width - EDGE - width / 2);
    return { x, box: { left: x - width / 2, top: at.y - height, width, height } };
  };

  const candidates: Candidate[] = huts
    .filter((hut) => visible(hut.at))
    .map((hut) => {
      const at = { x: hut.at.x, y: hutRoof(hut) - size.labelGap };
      let text: string;
      let short: string | undefined;
      if (hut.cluster) {
        text = hut.cluster.label;
      } else if (hut.selected) {
        text = hut.cafe!.name;
      } else if (hut.closed) {
        short = `Closed · opens ${timeOfDay(hut.cafe!.opens)}`;
        text = `${hut.cafe!.shortName} · ${short}`;
      } else {
        const walk = hut.cafe!.walkMinutes;
        text = walk === null ? hut.cafe!.name : `${hut.cafe!.name} · ${walk} min`;
      }
      const tone = hut.closed && !hut.selected ? 'muted' : hut.tone;
      const challenge = hut.cluster ? hut.cluster.challenge : hut.cafe!.challenge;
      const diamond = tone === 'pink' && challenge;
      const { x, box } = boxFor(text, at, diamond);
      // Within a rank, the shorter walk wins the room.
      const near = (hut.cafe?.walkMinutes ?? 999) / 10_000;
      const priority = (hut.selected ? 0 : hut.rewardReady ? 1 : PRIORITY[tone]) + near;
      return {
        ...box,
        id: hut.id,
        text,
        short,
        at: { x, y: at.y },
        tone,
        filled: hut.selected,
        diamond,
        priority,
      };
    });

  // A closed café's label that has no room is tried again without the name (canvas 3d).
  const placed = placeLabels(candidates);
  const dropped = candidates.filter((c) => c.short && !placed.includes(c));
  const retried = placeLabels([
    ...placed.map((c) => ({ ...c, priority: -1 })),
    ...dropped.map((c) => {
      const { x, box } = boxFor(c.short!, c.at, c.diamond);
      return { ...c, ...box, text: c.short!, at: { x, y: c.at.y } };
    }),
  ]);

  const here = explore.position ? toGround(explore.position, origin) : null;
  const selected = huts.find((hut) => hut.selected);
  const route =
    here && selected
      ? trimEnd(
          walkRoute(here, toGround(selected.cafe!, origin)).map((g) => project(g, camera, anchor)),
          selected.width * 0.36,
        )
      : null;

  return {
    clustered,
    huts,
    labels: retried.map(({ id, text, at, tone, filled, diamond }) => ({
      id,
      text,
      at,
      tone,
      filled,
      diamond,
    })),
    you: here ? project(here, camera, anchor) : null,
    route,
    areas: clustered ? explore.areas.map((a) => ({ name: a.name, at: spot(a) })) : [],
    inView: huts
      .filter((hut) => visible(hut.at))
      .reduce((total, hut) => total + (hut.cluster?.cafes.length ?? 1), 0),
  };
}

/** The top of a hut's roof on screen. */
function hutRoof(hut: { at: Point; width: number }): number {
  // Canvas Hut view box: the roof point is at 22.5 and the ground point at 88, of 112 across.
  return hut.at.y - ((88 - 22.5) * hut.width) / 112;
}

export const inViewText = (count: number) => `${count} ${cafesWord(count)} in view`;
