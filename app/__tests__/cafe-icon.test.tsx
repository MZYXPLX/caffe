// The café icon (boards 3.9, 4.1, 4.2; D65): eight buildings in six paints, with status on the
// cup sign, ring and sparkle only.
import { Skia } from '@shopify/react-native-skia';
import { render, screen } from '@testing-library/react-native';

import { CafeIconDrawing } from '../src/components/map/CafeIconSkia';
import { CafeIcon } from '../src/components/ui/CafeIcon';
import { CITY_CAFES } from '../src/data/invented/explore';
import { LOOKS } from '../src/data/invented/looks';
import {
  BUILDINGS,
  cafeIconLabel,
  cafeIconShapes,
  cafeLook,
  cafeSilhouette,
  type CafeLook,
  type CafeTone,
} from '../src/lib/cafeIcon';
import { cafeInk, colors, PAINTS, paints } from '../src/theme';

const TONES: CafeTone[] = ['pink', 'white', 'cyan'];
const LOOK: CafeLook = { building: 'cornerShop', paint: 'bottle' };
const colours = (look: CafeLook, tone: CafeTone, closed = false) =>
  cafeIconShapes(look, { tone, closed }).flatMap((s) => [s.fill, s.stroke]);

describe('café icon drawing', () => {
  it('draws all 48 looks with sound path data', () => {
    for (const building of BUILDINGS) {
      for (const paint of PAINTS) {
        const shapes = cafeIconShapes({ building, paint }, { tone: 'white' });
        expect(shapes.length).toBeGreaterThan(20);
        for (const shape of shapes) {
          expect(shape.d).toMatch(/^M/);
          expect(shape.d).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
    }
  });

  it('paints the building in its own colour, whatever the status', () => {
    for (const building of BUILDINGS) {
      for (const tone of TONES) {
        expect(colours({ building, paint: 'denim' }, tone)).toContain(paints.denim);
      }
    }
  });

  it('changes only the cup sign with status: pink, white or cyan, never the building', () => {
    for (const building of BUILDINGS) {
      const look: CafeLook = { building, paint: 'brick' };
      const pink = cafeIconShapes(look, { tone: 'pink' });
      for (const tone of ['white', 'cyan'] as const) {
        const other = cafeIconShapes(look, { tone });
        expect(other).toHaveLength(pink.length);
        other.forEach((shape, i) => {
          const was = pink[i]!;
          if (shape.fill === colors[tone] || shape.stroke === colors[tone]) {
            expect([was.fill, was.stroke]).toContain(colors.pink);
          } else {
            expect(shape).toEqual(was);
          }
        });
      }
    }
  });

  it('turns the lights off and greys the sign when closed', () => {
    for (const building of BUILDINGS) {
      const open = colours({ building, paint: 'brick' }, 'pink');
      const closed = colours({ building, paint: 'brick' }, 'pink', true);
      expect(open).toContain(cafeInk.light);
      expect(open).toContain(colors.pink);
      expect(closed).not.toContain(cafeInk.light);
      expect(closed).not.toContain(colors.pink);
      expect(closed).toContain(cafeInk.off);
      // The paint stays, dimmed.
      expect(closed).not.toContain(paints.brick);
    }
  });

  it('draws the ring only in focus and the sparkle only with a reward', () => {
    const plain = cafeIconShapes(LOOK, { tone: 'pink' });
    expect(plain.some((s) => s.dash)).toBe(false);
    const both = cafeIconShapes(LOOK, { tone: 'cyan', focused: true, rewardReady: true });
    expect(both.find((s) => s.dash)?.stroke).toBe(colors.cyan);
    expect(both.at(-1)?.fill).toBe(colors.pink);
    const closed = cafeIconShapes(LOOK, { tone: 'cyan', focused: true, closed: true });
    expect(closed.find((s) => s.dash)?.stroke).toBe(colors.textMuted);
  });

  it('keeps a dark copy for cafés shown faded, without the light on the ground', () => {
    const under = cafeSilhouette(LOOK);
    under.forEach((s) => {
      if (s.fill) expect(s.fill).toBe(cafeInk.night);
      if (s.stroke) expect(s.stroke).toBe(cafeInk.night);
      expect(s.opacity ?? 1).toBeGreaterThanOrEqual(0.2);
    });
  });

  it('reads the café out with what its sign means', () => {
    expect(cafeIconLabel('Grove Coffee', { tone: 'pink', rewardReady: true })).toBe(
      'Grove Coffee, your card, reward ready',
    );
    expect(cafeIconLabel('Nightjar', { tone: 'cyan', closed: true })).toBe(
      'Nightjar, counts toward your challenge, closed',
    );
    expect(cafeIconLabel('Juniper', { tone: 'white' })).toBe('Juniper');
  });
});

describe('café looks', () => {
  it('gives every invented café a building and paint, as the boards draw them', () => {
    for (const cafe of CITY_CAFES) expect(cafe.look).toEqual(LOOKS[cafe.id]);
    expect(LOOKS['grove-coffee']).toEqual({ building: 'cornerShop', paint: 'bottle' });
    expect(LOOKS.juniper).toEqual({ building: 'roundCafe', paint: 'mustard' });
    expect(LOOKS.nightjar).toEqual({ building: 'coffeeVan', paint: 'denim' });
    expect(LOOKS.oakline).toEqual({ building: 'roofTerrace', paint: 'cream' });
  });

  it('never gives two cafés in one neighbourhood the same building and paint', () => {
    const seen = new Map<string, string>();
    for (const cafe of CITY_CAFES) {
      const key = `${cafe.area} ${cafe.look!.building} ${cafe.look!.paint}`;
      expect(seen.get(key)).toBeUndefined();
      seen.set(key, cafe.id);
    }
  });

  it('gives a café with no look from the server a fixed one from its id', () => {
    const a = cafeLook({ id: 'new-cafe' });
    expect(cafeLook({ id: 'new-cafe' })).toEqual(a);
    expect(BUILDINGS).toContain(a.building);
    expect(PAINTS).toContain(a.paint);
    expect(cafeLook({ id: 'x', look: LOOK })).toBe(LOOK);
  });
});

describe('CafeIcon', () => {
  it('is hidden beside a written name and an image when labelled', async () => {
    const cafe = { id: 'grove-coffee', name: 'Grove Coffee', look: LOOK };
    await render(<CafeIcon cafe={cafe} tone="pink" testID="icon" />);
    expect(screen.queryByRole('image')).toBeNull();
    await render(<CafeIcon cafe={cafe} tone="pink" rewardReady labelled />);
    expect(
      screen.getByRole('image', { name: 'Grove Coffee, your card, reward ready' }),
    ).toBeOnTheScreen();
  });

  it('keeps the board ratio at any size', async () => {
    await render(
      <CafeIcon cafe={{ id: 'a', name: 'A', look: LOOK }} tone="white" width={48} testID="i" />,
    );
    expect(screen.getByTestId('i', { includeHiddenElements: true })).toHaveStyle({
      width: 48,
      height: 51,
    });
  });
});

describe('CafeIcon on a phone', () => {
  const skia = Skia as { Surface?: unknown };
  afterEach(() => {
    delete skia.Surface;
  });

  it('is one image, made once for every café that looks the same', async () => {
    const canvas = { scale: jest.fn(), translate: jest.fn(), drawPicture: jest.fn() };
    const make = jest.fn(() => ({
      getCanvas: () => canvas,
      flush: jest.fn(),
      makeImageSnapshot: () => ({ encodeToBase64: () => 'aW1hZ2U=' }),
    }));
    skia.Surface = { Make: make };
    const look: CafeLook = { building: 'kiosk', paint: 'olive' };
    await render(
      <>
        <CafeIcon cafe={{ id: 'a', name: 'A', look }} tone="pink" width={64} />
        <CafeIcon cafe={{ id: 'b', name: 'B', look }} tone="pink" width={64} />
        <CafeIcon cafe={{ id: 'b', name: 'B', look }} tone="pink" rewardReady width={64} />
      </>,
    );
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.match(/data:image\/png;base64,aW1hZ2U=/g)).toHaveLength(3);
    expect(drawn).not.toContain('RNSVG');
    expect(make).toHaveBeenCalledTimes(2);
  });
});

describe('CafeIconDrawing on the map', () => {
  it('records each look once and lays a dark copy under a faded café', async () => {
    await render(
      <>
        <CafeIconDrawing look={LOOK} tone="pink" x={50} y={88} />
        <CafeIconDrawing look={LOOK} tone="pink" x={150} y={88} opacity={0.5} />
      </>,
    );
    type Node = { type: string; props: { picture?: unknown }; children?: Node[] | null };
    const pictures: Node[] = [];
    const walk = (node: Node | Node[] | null) => {
      if (!node) return;
      if (Array.isArray(node)) return node.forEach(walk);
      if (node.type === 'SkiaPicture') pictures.push(node);
      (node.children ?? []).forEach((child) => typeof child === 'object' && walk(child));
    };
    walk(screen.toJSON() as never);
    // The first café: its building. The second: the dark copy, then the same building.
    expect(pictures).toHaveLength(3);
    expect(pictures[2]!.props.picture).toBe(pictures[0]!.props.picture);
    const drawn = (pictures[0]!.props.picture as { drawn: { color: string }[] }).drawn;
    expect(drawn.map((d) => d.color)).toContain(paints.bottle);
    expect(drawn.map((d) => d.color)).toContain(colors.pink);
  });
});
