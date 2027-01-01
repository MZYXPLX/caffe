// The whole street layer of the Explore map in one Skia canvas (5.13). Every band's picture is
// drawn into it, moved by the map's shift on the UI thread; Skia skips a picture that lies off
// the canvas, so bands off screen cost nothing, and no band can be late to appear. One canvas
// also keeps the map to one surface for the streets (on the web, one WebGL context).
import { Canvas, Group, Picture } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import type { StreetBand } from '../../lib/map/streets';
import { streetPicture } from './StreetCanvas';
import { useSureToDraw } from './useSureToDraw';

export type MapStreetsCanvasProps = {
  bands: readonly StreetBand[];
  width: number;
  height: number;
  /** Where the map's y = 0 stands on the canvas. */
  shift: SharedValue<number>;
};

export default function MapStreetsCanvas({ bands, width, height, shift }: MapStreetsCanvasProps) {
  const transform = useDerivedValue(() => [{ translateY: shift.value }]);
  const canvas = useSureToDraw(bands);
  return (
    <Canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Group transform={transform}>
        {bands.map((band) => (
          <Picture key={band.index} picture={streetPicture(band.scene)} />
        ))}
      </Group>
    </Canvas>
  );
}
