// Web: load CanvasKit (public/canvaskit.wasm, copied by `npm run web`) before the Skia drawing.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { MapStreetsCanvasProps } from './MapStreetsCanvas';

export function MapStreetsCanvasLoader(props: MapStreetsCanvasProps) {
  return (
    <WithSkiaWeb
      opts={{ locateFile: (file: string) => `/${file}` }}
      getComponent={() => import('./MapStreetsCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
