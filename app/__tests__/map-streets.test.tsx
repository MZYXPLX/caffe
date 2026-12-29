// The night streets under the Explore map: every band is in the one street canvas from the first
// frame, at every height and after a filter changes the cafés, and the map's night colour is
// behind them, so a gap is never white.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { MapStreets, StreetBands } from '../src/components/map/MapStreets';
import { bandsOnScreen, streetMap } from '../src/lib/map/streets';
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
