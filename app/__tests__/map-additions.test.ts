// N2: which additions a café shows on the map (boards 4.3 to 4.5; CLAUDE.md, Café icons; D71),
// and what each draws into the scene.
import type { MapCafe } from '../src/data';
import { additionShapes, ADDITIONS, BUILDINGS, cafeIconShapes } from '../src/lib/cafeIcon';
import { cafeAdditions, trueAdditions } from '../src/lib/map/additions';
import { cafeInk, colors, mixColor } from '../src/theme';
import { boardExplore } from '../testing/world';

const at = (hour: number, minute = 0) => hour * 60 + minute;

/** A café in a big neighbourhood, open 8 am to 10 pm, with nothing going on. */
function cafe(id: string, over: Partial<MapCafe> = {}): MapCafe {
  return {
    id,
    name: id,
    shortName: id,
    area: 'Gulberg III',
    city: 'Lahore',
    lat: 31.5,
    lon: 74.3,
    opens: at(8),
    closes: at(22),
    slots: 6,
    punches: null,
    challenge: false,
    walkMinutes: 5,
    rating: 4,
    reviews: 20,
    rank: { area: 'Gulberg', inArea: 8, inCity: 30 },
    activity: { checkInsLastHour: 0, checkInsThisMonth: 10, daysSinceJoined: 400, cafesInArea: 10 },
    ...over,
  };
}
const quiet = (n: number) => Array.from({ length: n }, (_, k) => cafe(`quiet-${k}`));
const ctx = (others: MapCafe[] = quiet(9), now = at(17)) => ({ now, events: [], cafes: others });

describe('the additions on a café', () => {
  it('keeps the order: reward, event, closing, busy, top rated, popular, new', () => {
    expect(ADDITIONS).toEqual(['reward', 'event', 'closing', 'busy', 'top', 'popular', 'new']);
  });

  it('shows the first two that are true, never more', () => {
    const all = cafe('all', {
      punches: 6,
      closes: at(17, 20),
      rank: { area: 'Gulberg', inArea: 1, inCity: 1 },
      activity: {
        checkInsLastHour: 15,
        checkInsThisMonth: 999,
        daysSinceJoined: 2,
        cafesInArea: 12,
      },
    });
    const events = [{ day: 0, ends: at(21) }];
    const context = { now: at(17), events, cafes: [all, ...quiet(9)] };
    expect(trueAdditions(all, context)).toEqual([...ADDITIONS]);
    expect(cafeAdditions(all, context)).toEqual(['reward', 'event']);
  });

  it('counts only an event tonight that has not ended', () => {
    const c = cafe('c');
    expect(cafeAdditions(c, { ...ctx(), events: [{ day: 0, ends: at(21) }] })).toEqual(['event']);
    expect(cafeAdditions(c, { ...ctx(), events: [{ day: 2, ends: at(21) }] })).toEqual([]);
    expect(cafeAdditions(c, { ...ctx(), events: [{ day: 0, ends: at(16) }] })).toEqual([]);
  });

  it('says closing soon in the last 30 minutes, also past midnight', () => {
    expect(cafeAdditions(cafe('c'), ctx(undefined, at(21, 30)))).toEqual(['closing']);
    expect(cafeAdditions(cafe('c'), ctx(undefined, at(21, 29)))).toEqual([]);
    const late = cafe('late', { opens: at(16), closes: at(25) });
    expect(cafeAdditions(late, ctx(undefined, at(0, 40)))).toEqual(['closing']);
    expect(cafeAdditions(late, ctx(undefined, at(23)))).toEqual([]);
    // Closed: nothing closes soon.
    expect(cafeAdditions(cafe('c'), ctx(undefined, at(22, 10)))).toEqual([]);
  });

  it('is busy from 10 check-ins in the last hour, only while open', () => {
    const busy = (n: number) =>
      cafe('b', { activity: { ...cafe('b').activity!, checkInsLastHour: n } });
    expect(cafeAdditions(busy(10), ctx())).toEqual(['busy']);
    expect(cafeAdditions(busy(9), ctx())).toEqual([]);
    expect(cafeAdditions(busy(30), ctx(undefined, at(3)))).toEqual([]);
  });

  it('is top rated in the top 3 of the neighbourhood with 5 reviews, where there are 10 cafés', () => {
    const top = (inArea: number, reviews = 20, cafesInArea = 10) =>
      cafe('t', {
        reviews,
        rank: { area: 'Gulberg', inArea, inCity: inArea },
        activity: { ...cafe('t').activity!, cafesInArea },
      });
    expect(cafeAdditions(top(3), ctx())).toEqual(['top']);
    expect(cafeAdditions(top(4), ctx())).toEqual([]);
    expect(cafeAdditions(top(1, 4), ctx())).toEqual([]);
    expect(cafeAdditions(top(1, 20, 9), ctx())).toEqual([]);
  });

  it('is popular in the top 3 of the neighbourhood by check-ins this month', () => {
    const busyMonth = (id: string, n: number) =>
      cafe(id, { activity: { ...cafe(id).activity!, checkInsThisMonth: n } });
    const area = [busyMonth('a', 500), busyMonth('b', 400), busyMonth('c', 300), ...quiet(7)];
    const fourth = busyMonth('d', 200);
    expect(cafeAdditions(area[2]!, ctx([...area, fourth]))).toEqual(['popular']);
    expect(cafeAdditions(fourth, ctx([...area, fourth]))).toEqual([]);
    // A small neighbourhood shows neither popular nor top rated.
    const small = { ...area[0]!, activity: { ...area[0]!.activity!, cafesInArea: 6 } };
    expect(cafeAdditions(small, ctx(area))).toEqual([]);
  });

  it('turns the string of lights off at a closed café, keeping its star (4.2, 8.3)', () => {
    const lit = cafe('a', {
      rank: { area: 'Gulberg', inArea: 1, inCity: 1 },
      activity: { ...cafe('a').activity!, checkInsThisMonth: 900 },
    });
    const area = [lit, ...quiet(9)];
    expect(cafeAdditions(lit, ctx(area))).toEqual(['top', 'popular']);
    // At 3 am it is closed: no lights, the star stays.
    expect(trueAdditions(lit, ctx(area, at(3)))).toEqual(['top']);
  });

  it('is new for the first 30 days', () => {
    const joined = (days: number) =>
      cafe('n', { activity: { ...cafe('n').activity!, daysSinceJoined: days } });
    expect(cafeAdditions(joined(29), ctx())).toEqual(['new']);
    expect(cafeAdditions(joined(30), ctx())).toEqual([]);
  });

  it('gives the simulated map its additions: Lantern a star and its reward (4.4)', () => {
    const data = boardExplore();
    const of = (id: string) => {
      const c = data.cafes.find((x) => x.id === id)!;
      const events = data.events.filter((e) => e.cafeId === id);
      return cafeAdditions(c, { now: data.clock, events, cafes: data.cafes });
    };
    expect(of('lantern')).toEqual(['reward', 'top']);
    expect(of('juniper')).toEqual(['event']);
    expect(of('grove-coffee')).toEqual(['busy', 'top']);
  });
});

describe('the additions in the scene', () => {
  it('draws something into every building for each, except the event tonight', () => {
    for (const building of BUILDINGS) {
      for (const kind of ADDITIONS) {
        const shapes = additionShapes(building, [kind]);
        expect(shapes.length > 0).toBe(kind !== 'event');
      }
    }
  });

  it('moves the reward spark left when a flag stands on the right', () => {
    const [alone] = additionShapes('cornerShop', ['reward']);
    expect(alone!.d.startsWith('M82 ')).toBe(true);
    const both = additionShapes('cornerShop', ['reward', 'new']);
    expect(both.find((s) => s.fill === colors.pink)!.d.startsWith('M18 ')).toBe(true);
  });

  it('edges the lot in amber when closing soon, never the building', () => {
    const [edge] = additionShapes('kiosk', ['closing']);
    expect(edge!.stroke).toBe(colors.caution);
    expect(edge!.fill).toBeUndefined();
  });

  it('dims the star and flag with a closed building', () => {
    const fills = (closed: boolean) =>
      additionShapes('cornerShop', ['top', 'new'], closed)
        .map((shape) => shape.fill)
        .filter(Boolean);
    expect(fills(false)).toEqual([colors.white, colors.white]);
    const dimmed = fills(true);
    expect(dimmed).toHaveLength(2);
    for (const fill of dimmed) expect(fill).not.toBe(colors.white);
    // The same dimming as the building's own paint.
    expect(dimmed[0]).toBe(mixColor(colors.white, cafeInk.closedPaintTo, cafeInk.closedPaintMix));
    // And the icon passes it on.
    const look = { building: 'cornerShop', paint: 'bottle' } as const;
    const icon = cafeIconShapes(look, { tone: 'white', closed: true, additions: ['top'] });
    expect(icon.some((shape) => shape.fill === dimmed[0])).toBe(true);
  });

  it('adds them to the icon in place of the plain reward spark', () => {
    const look = { building: 'cottage', paint: 'brick' } as const;
    const plain = cafeIconShapes(look, { tone: 'pink', rewardReady: true });
    const withStar = cafeIconShapes(look, {
      tone: 'pink',
      rewardReady: true,
      additions: ['reward', 'top'],
    });
    expect(withStar.length).toBeGreaterThan(plain.length);
  });
});
