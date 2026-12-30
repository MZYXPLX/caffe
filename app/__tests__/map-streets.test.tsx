// The night streets under the Explore map: every band is in the one street canvas from the first
// frame, at every height and after a filter changes the cafés, and the map's night colour is
// behind them, so a gap is never white.
import { Skia } from '@shopify/react-native-skia';
import { render, screen } from '@testing-library/react-native';
import { PixelRatio, StyleSheet } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { MapStreets, StreetBands } from '../src/components/map/MapStreets';
import { ROW } from '../src/lib/map/scroll';
import { BAND, bandsOnScreen, streetBand, streetMap } from '../src/lib/map/streets';
import { colors } from '../src/theme';

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };

function Streets({ width, height, cafes }: { width: number; height: number; cafes: number }) {
  const pos = useSharedValue(0);
  const front = useSharedValue(height - 200);
  return <MapStreets width={width} height={height} cafes={cafes} pos={pos} front={front} />;
}

/** Every drawn element of a type. */
function drawn(type: string): Node[] {
  const found: Node[] = [];
  const walk = (node: Node | string | null) => {
    if (!node || typeof node === 'string') return;
    if (node.type === type) found.push(node);
    node.children?.forEach(walk);
  };
  walk(screen.toJSON() as Node);
  return found;
}

describe('the street layer', () => {
  it('draws every band in one canvas on the first render, at any height', async () => {
    for (const height of [640, 844, 1000]) {
      const view = await render(<Streets width={390} height={height} cafes={11} />);
      expect(drawn('SkiaCanvas')).toHaveLength(1);
      const bands = streetMap(390, 11, height).bands;
      expect(drawn('SkiaPicture')).toHaveLength(bands.length);
      // The bands the screen at the front needs are all among them.
      const [near, far] = bandsOnScreen(height - 200, height);
      const indexes = new Set(bands.map((b) => b.index));
      for (let band = near; band <= far; band++) expect(indexes.has(band)).toBe(true);
      await view.unmount();
    }
  });

  it('draws every band again when a filter changes the cafés', async () => {
    const view = await render(<Streets width={360} height={780} cafes={11} />);
    await view.rerender(<Streets width={360} height={780} cafes={3} />);
    expect(drawn('SkiaCanvas')).toHaveLength(1);
    expect(drawn('SkiaPicture')).toHaveLength(streetMap(360, 3, 780).bands.length);
  });

  it('draws only the band that comes as a long map moves on', async () => {
    const drawing = jest.requireMock<{ Canvas: (props: object) => null }>(
      '@shopify/react-native-skia',
    );
    const canvas = jest.spyOn(drawing, 'Canvas');
    const bands = (near: number, far: number) => (
      <StreetBands width={390} height={560} cafes={60} world={7000} spans={[[near, far]]} />
    );
    const view = await render(bands(0, 3));
    expect(drawn('SkiaCanvas')).toHaveLength(4);
    canvas.mockClear();
    await view.rerender(bands(1, 4));
    expect(canvas).toHaveBeenCalledTimes(1);
    // The same stretch again draws nothing.
    canvas.mockClear();
    await view.rerender(bands(1, 4));
    expect(canvas).not.toHaveBeenCalled();
    canvas.mockRestore();
  });

  it('stands on the night colour', async () => {
    await render(<Streets width={390} height={844} cafes={11} />);
    const root = screen.toJSON() as Node;
    expect(StyleSheet.flatten(root.props.style as never)).toMatchObject({
      backgroundColor: colors.bg,
    });
  });
});

// The very first start after an install held the app still for most of a second, while the phone's
// graphics chip got ready for every kind of shape in a street. So the chip only gets a ready image.
describe('a street on a phone', () => {
  const skia = Skia as { Surface?: unknown };
  const made: { drawn: unknown[]; image: { width: () => number; height: () => number } }[] = [];
  const Make = jest.fn((width: number, height: number) => {
    const one = { drawn: [] as unknown[], image: { width: () => width, height: () => height } };
    made.push(one);
    return {
      getCanvas: () => ({
        scale: jest.fn(),
        translate: jest.fn(),
        drawPicture: (picture: unknown) => one.drawn.push(picture),
      }),
      flush: jest.fn(),
      makeImageSnapshot: () => one.image,
    };
  });
  const bands = (near: number, far: number, height = 560) => (
    <StreetBands width={390} height={height} cafes={60} world={7000} spans={[[near, far]]} />
  );
  beforeEach(() => {
    made.length = 0;
    Make.mockClear();
    skia.Surface = { Make };
  });
  afterEach(() => {
    delete skia.Surface;
  });

  it('is an image drawn beforehand, with no shape left for the canvas', async () => {
    await render(bands(0, 2));
    expect(drawn('SkiaPicture')).toHaveLength(0);
    expect(drawn('SkiaImage').map((one) => one.props.image)).toEqual(made.map((m) => m.image));
    expect(made).toHaveLength(3);
    for (const { drawn: pictures } of made) {
      expect(pictures).toHaveLength(1);
      expect((pictures[0] as { drawn: unknown[] }).drawn.length).toBeGreaterThan(20);
    }
  });

  it('has a pixel of the image on each pixel of the screen', async () => {
    await render(bands(0, 0));
    const ratio = PixelRatio.get();
    const { image, width, height } = drawn('SkiaImage')[0]!.props as {
      image: { width: () => number; height: () => number };
      width: number;
      height: number;
    };
    expect(image.width()).toBe(Math.ceil(390 * ratio));
    expect([width * ratio, height * ratio]).toEqual([image.width(), image.height()]);
  });

  it('is drawn once, also when the map gets a few px taller as the app opens', async () => {
    const view = await render(bands(0, 2, 545));
    await view.rerender(bands(0, 2, 560));
    await view.rerender(bands(0, 3, 560));
    expect(Make).toHaveBeenCalledTimes(4);
  });

  it('is drawn straight into the canvas where the phone cannot make an image', async () => {
    Make.mockImplementationOnce(() => null as never);
    Make.mockImplementationOnce(() => {
      throw new Error('no memory');
    });
    await render(bands(0, 1));
    expect(drawn('SkiaImage')).toHaveLength(0);
    expect(drawn('SkiaPicture')).toHaveLength(2);
  });
});

describe('a band of the map', () => {
  it('leaves out nothing a screen of any height can show', () => {
    for (const cafes of [0, 1, 11, 60]) {
      for (let height = 400; height < 400 + ROW; height += 5) {
        for (const { index, scene } of streetMap(390, cafes, height).bands) {
          const kept = new Set(streetBand(390, cafes, height, index)!.scene.shapes.map(String));
          expect(scene.shapes.filter((shape) => !kept.has(String(shape)))).toEqual([]);
        }
      }
    }
    expect(streetBand(390, 11, 545, 1)).toBe(streetBand(390, 11, 560, 1));
    expect(streetBand(390, 11, 545, 1)!.scene.view[3]).toBeGreaterThan(BAND);
  });
});
