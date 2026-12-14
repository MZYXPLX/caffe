// S1 step 3: the Explore map's rules with nothing drawn: the isometric projection, gestures, the
// walking route, which cafés are open and shown, hut colours, clusters and labels.
import { inventedExplore, POSITION } from '../src/data/invented/explore';
import {
  groupNear,
  hutTone,
  isOpen,
  MAX_LABELS,
  nearbyCount,
  nothingOpen,
  opensFirst,
  placeLabels,
  shownCafes,
  spokenCafe,
  statusText,
  timeOfDay,
  toCluster,
} from '../src/lib/map/cafes';
import { anchorFor, cafeCamera, cityCamera, streetCamera } from '../src/lib/map/camera';
import {
  clampCamera,
  commitGesture,
  gestureFor,
  project,
  toGround,
  trimEnd,
  unproject,
  walkRoute,
  zoom,
  zoomAt,
} from '../src/lib/map/geo';
import { gridPaths } from '../src/lib/map/grid';
import { panTracker, type PanProps } from '../src/lib/map/pan';
import { buildScene, type SceneInput } from '../src/lib/map/scene';

const data = inventedExplore('default');
const night = inventedExplore('nothingOpen');
const cafe = (id: string) => data.cafes.find((c) => c.id === id)!;
const ids = (cafes: { id: string }[]) => cafes.map((c) => c.id);
const at = (hour: number, minute = 0) => hour * 60 + minute;
const ALL = { openNow: false, myCards: false };
const OPEN = { openNow: true, myCards: false };

const anchor = { x: 180, y: 300 };
const camera = { k: 1.2, east: 0, north: 0 };

describe('projection', () => {
  it('draws north up at half height, and east at full width', () => {
    expect(project({ east: 100, north: 0 }, camera, anchor)).toEqual({ x: 300, y: 300 });
    expect(project({ east: 0, north: 100 }, camera, anchor)).toEqual({ x: 180, y: 240 });
  });

  it('can be turned back from a screen point', () => {
    const ground = { east: 431, north: -87 };
    const back = unproject(project(ground, camera, anchor), camera, anchor);
    expect(back.east).toBeCloseTo(ground.east);
    expect(back.north).toBeCloseTo(ground.north);
  });

  it('measures real coordinates in metres from the middle', () => {
    const north = toGround({ lat: POSITION.lat + 0.001, lon: POSITION.lon }, POSITION);
    expect(north.north).toBeCloseTo(111.32);
    expect(north.east).toBeCloseTo(0);
  });

  it('keeps the view inside Lahore and between the zoom limits', () => {
    const far = clampCamera({ k: 90, east: 1e7, north: -1e7 });
    expect(far).toEqual({ k: zoom.max, east: 12_000, north: -9_000 });
  });
});

describe('gestures', () => {
  const centre = { x: 180, y: 400 };

  it('draws after a gesture what the gesture was showing', () => {
    const from = { x: 100, y: 200 };
    const to = { x: 140, y: 260 };
    const gesture = gestureFor(from, to, 1.5, centre);
    const next = commitGesture(camera, gesture, anchor, centre);
    const held = unproject(from, camera, anchor);
    const now = project(held, next, anchor);
    expect(now.x).toBeCloseTo(to.x);
    expect(now.y).toBeCloseTo(to.y);
    expect(next.k).toBeCloseTo(1.8);
  });

  it('zooms about the point under the fingers', () => {
    const point = { x: 60, y: 120 };
    const next = zoomAt(camera, point, 2, anchor);
    const held = project(unproject(point, camera, anchor), next, anchor);
    expect(held.x).toBeCloseTo(point.x);
    expect(held.y).toBeCloseTo(point.y);
  });

  function tracker() {
    const props: PanProps = {
      camera,
      anchor,
      centre,
      show: jest.fn(),
      commit: jest.fn(),
      moveTo: jest.fn(),
      clear: jest.fn(),
      stop: jest.fn(),
    };
    const pan = panTracker();
    pan.set(props);
    return { pan, props };
  }

  it('pans with one finger and redraws when it lifts', () => {
    const { pan, props } = tracker();
    pan.start([{ x: 100, y: 100 }]);
    pan.move([{ x: 160, y: 130 }]);
    expect(props.show).toHaveBeenLastCalledWith({ tx: 60, ty: 30, scale: 1 });
    pan.end();
    // 60px right is 50m west; 30px down is 50m north.
    const next = jest.mocked(props.commit).mock.calls[0]![0];
    expect(next.east).toBeCloseTo(-50);
    expect(next.north).toBeCloseTo(50);
    expect(props.clear).not.toHaveBeenCalled();
  });

  it('pinches with two fingers', () => {
    const { pan, props } = tracker();
    pan.start([
      { x: 140, y: 400 },
      { x: 220, y: 400 },
    ]);
    pan.move([
      { x: 100, y: 400 },
      { x: 260, y: 400 },
    ]);
    pan.end();
    expect(jest.mocked(props.commit).mock.calls[0]![0].k).toBeCloseTo(2.4);
  });

  it('carries on without a jump when a second finger comes down', () => {
    const { pan, props } = tracker();
    pan.start([{ x: 100, y: 100 }]);
    pan.move([{ x: 150, y: 100 }]);
    pan.move([
      { x: 150, y: 100 },
      { x: 250, y: 100 },
    ]);
    pan.move([
      { x: 150, y: 100 },
      { x: 250, y: 100 },
    ]);
    const [gesture] = jest.mocked(props.show).mock.calls.at(-1)!;
    expect(gesture.tx).toBeCloseTo(50);
    expect(gesture.scale).toBe(1);
  });

  it('takes a tap on the ground as clearing, and a second one as zooming in', () => {
    const { pan, props } = tracker();
    pan.start([{ x: 100, y: 100 }]);
    pan.end(1000);
    expect(props.clear).toHaveBeenCalledTimes(1);
    pan.start([{ x: 104, y: 102 }]);
    pan.end(1150);
    expect(jest.mocked(props.moveTo).mock.calls[0]![0].k).toBeCloseTo(2.4);
    expect(props.commit).not.toHaveBeenCalled();
  });
});

describe('walking route', () => {
  it('follows the two street directions with two turns', () => {
    const from = { east: 0, north: 0 };
    const to = { east: 80, north: 320 };
    const points = walkRoute(from, to);
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual(from);
    expect(points[3]).toEqual(to);
    // Every leg is at 45 degrees on the ground: a street direction.
    for (let i = 1; i < points.length; i++) {
      const east = points[i]!.east - points[i - 1]!.east;
      const north = points[i]!.north - points[i - 1]!.north;
      expect(Math.abs(east)).toBeCloseTo(Math.abs(north));
    }
  });

  it('stops short of the hut it leads to', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 10 },
    ];
    expect(trimEnd(line, 30)).toEqual([
      { x: 0, y: 0 },
      { x: 80, y: 0 },
    ]);
  });
});

describe('opening hours', () => {
  it('knows open from closed, past midnight too', () => {
    const late = { opens: at(16), closes: at(28) };
    expect(isOpen(late, at(3))).toBe(true);
    expect(isOpen(late, at(4))).toBe(false);
    expect(isOpen(late, at(17))).toBe(true);
    expect(isOpen({ opens: at(7, 30), closes: at(18) }, at(18))).toBe(false);
  });

  it('writes times as the app does', () => {
    expect(timeOfDay(at(7, 30))).toBe('7:30 am');
    expect(timeOfDay(at(18))).toBe('6 pm');
    expect(timeOfDay(at(24))).toBe('midnight');
    expect(statusText(cafe('grove-coffee'), at(17))).toBe('Open until 6 pm');
    expect(statusText(cafe('grove-coffee'), at(3, 10))).toBe('Closed · opens 7:30 am');
  });

  it('knows when nothing within a walk is open, and what opens first', () => {
    expect(nothingOpen(data)).toBe(false);
    expect(nothingOpen(night)).toBe(true);
    const near = night.cafes.filter((c) => (c.walkMinutes ?? 99) <= 20);
    expect(opensFirst(near, night.clock)?.shortName).toBe('Grove');
  });

  it('cannot say nothing is open nearby when location is off', () => {
    expect(nothingOpen({ ...inventedExplore('locationOff'), clock: at(3, 10) })).toBe(false);
  });
});

describe('filters', () => {
  it('leaves closed cafés out with Open now on', () => {
    expect(ids(shownCafes(data, ALL))).toContain('saltbox');
    expect(ids(shownCafes(data, OPEN))).not.toContain('saltbox');
  });

  it('keeps only cafés you hold a card at with My cards', () => {
    const mine = shownCafes(data, { openNow: false, myCards: true });
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((c) => c.punches !== null)).toBe(true);
  });

  it('keeps the closed cafés nearby, dimmed, when nothing is open', () => {
    const shown = ids(shownCafes(night, OPEN));
    expect(shown).toContain('grove-coffee');
    // Far away and closed: not kept.
    expect(shown).not.toContain('tinsmith');
    // Far away but open past midnight.
    expect(shown).toContain('osier');
  });

  it('counts the open cafés a short walk away', () => {
    expect(nearbyCount(data, OPEN)).toBe(5);
    expect(nearbyCount(data, { openNow: true, myCards: true })).toBe(3);
  });
});

describe('huts', () => {
  it('is pink with a card, lime for a challenge without one, cyan otherwise', () => {
    expect(hutTone(cafe('grove-coffee'))).toBe('pink');
    expect(hutTone(cafe('nightjar'))).toBe('lime');
    expect(hutTone(cafe('juniper'))).toBe('cyan');
  });

  it('is described in words, never by colour alone', () => {
    expect(spokenCafe(cafe('grove-coffee'), data.clock, true)).toBe(
      'Grove Coffee, your card, counts toward a challenge, 4 min walk, open until 6 pm, selected',
    );
    expect(spokenCafe(cafe('lantern'), data.clock, false)).toContain('reward ready');
  });

  it('merges near ones into a stack with the strongest colour inside', () => {
    const spots = [
      { cafe: cafe('juniper'), at: { x: 0, y: 0 } },
      { cafe: cafe('nightjar'), at: { x: 40, y: 0 } },
      { cafe: cafe('grove-coffee'), at: { x: 80, y: 0 } },
      { cafe: cafe('ferrow'), at: { x: 400, y: 0 } },
    ];
    const groups = groupNear(spots);
    expect(groups.map((g) => g.length).sort()).toEqual([1, 3]);
    const cluster = toCluster(
      groups.find((g) => g.length === 3)!,
      at(17),
    );
    expect(cluster).toMatchObject({
      tone: 'pink',
      challenge: true,
      closed: false,
      label: 'Gulberg III · 3 cafés',
    });
    expect(
      toCluster(
        groups.find((g) => g.length === 3)!,
        at(3, 10),
      ).closed,
    ).toBe(true);
  });
});

describe('labels', () => {
  const box = (priority: number, left: number) => ({
    priority,
    left,
    top: 0,
    width: 100,
    height: 30,
  });

  it('keeps the more important of two that would overlap', () => {
    expect(placeLabels([box(5, 0), box(1, 50)])).toEqual([box(1, 50)]);
  });

  it('draws at most six', () => {
    const many = Array.from({ length: 10 }, (_, i) => box(i, i * 200));
    expect(placeLabels(many)).toHaveLength(MAX_LABELS);
  });
});

const view = { width: 360, height: 560 };
const scene = (overrides: Partial<SceneInput> = {}) =>
  buildScene({
    explore: data,
    filters: OPEN,
    selectedId: null,
    camera: streetCamera(view),
    anchor: anchorFor(view),
    view,
    covered: 150,
    textScale: 1,
    ...overrides,
  });

describe('the scene', () => {
  it('draws huts back to front, with where you stand and no route', () => {
    const { huts, you, route, clustered, areas } = scene();
    expect(clustered).toBe(false);
    expect(you).not.toBeNull();
    expect(route).toBeNull();
    expect(areas).toEqual([]);
    const ys = huts.map((h) => h.at.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });

  it('labels a hut with its name and walk, inside the screen', () => {
    const { labels } = scene();
    const grove = labels.find((l) => l.id === 'grove-coffee')!;
    expect(grove).toMatchObject({ text: 'Grove Coffee · 4 min', tone: 'pink', diamond: true });
    for (const label of labels) {
      expect(label.at.x).toBeGreaterThan(0);
      expect(label.at.x).toBeLessThan(view.width);
    }
  });

  it('fills the selected label, names it alone and draws the walk to it', () => {
    const { labels, route, huts } = scene({ selectedId: 'grove-coffee' });
    expect(labels.find((l) => l.id === 'grove-coffee')).toMatchObject({
      text: 'Grove Coffee',
      filled: true,
    });
    expect(huts.find((h) => h.id === 'grove-coffee')!.selected).toBe(true);
    expect(route!.length).toBeGreaterThan(1);
  });

  it('dims closed cafés and says when they open', () => {
    const { huts, labels } = scene({ explore: night });
    expect(huts.find((h) => h.id === 'grove-coffee')!.closed).toBe(true);
    const grove = labels.find((l) => l.id === 'grove-coffee')!;
    expect(grove.tone).toBe('muted');
    expect(grove.text).toMatch(/Closed · opens 7:30 am$/);
  });

  it('has no position, walk times or route with location off', () => {
    const { you, route, labels } = scene({
      explore: inventedExplore('locationOff'),
      selectedId: 'grove-coffee',
    });
    expect(you).toBeNull();
    expect(route).toBeNull();
    expect(labels.every((l) => !l.text.includes('min'))).toBe(true);
  });

  it('groups by neighbourhood when zoomed out, and names the areas', () => {
    const { clustered, huts, labels, areas, inView } = scene({
      camera: cityCamera(view),
      covered: 0,
    });
    expect(clustered).toBe(true);
    expect(areas.map((a) => a.name)).toContain('Johar Town');
    const names = labels.map((l) => l.text);
    expect(names).toEqual(
      expect.arrayContaining(['Gulberg III · 6 cafés', 'Model Town · 4 cafés']),
    );
    expect(huts.some((h) => h.cluster)).toBe(true);
    // Closed cafés are counted in their stack.
    expect(inView).toBe(data.cafes.length);
  });

  it('puts a selected café in the middle of what is uncovered', () => {
    const grove = cafe('grove-coffee');
    const next = cafeCamera(data, grove, streetCamera(view), view, 0);
    const spot = project(toGround(grove, data.centre), next, anchorFor(view));
    expect(spot.x).toBeCloseTo(view.width / 2);
    expect(spot.y).toBeCloseTo(view.height / 2 + 96 * 0.3);
  });

  it('draws a ground grid for the view', () => {
    const grid = gridPaths(camera, anchor, view);
    expect(grid.lines.startsWith('M')).toBe(true);
    expect(grid.tiles).toContain('Z');
  });
});
