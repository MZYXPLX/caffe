// Web: load CanvasKit before the Skia drawing, as HutCanvasLoader does.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { MapCanvasProps } from './MapCanvas';

export function MapCanvasLoader(props: MapCanvasProps) {
  return (
    <WithSkiaWeb
      opts={{ locateFile: (file: string) => `/${file}` }}
      getComponent={() => import('./MapCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
