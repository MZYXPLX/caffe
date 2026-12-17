// Web: load CanvasKit (public/canvaskit.wasm, copied by `npm run web`) before the Skia drawing.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { StreetCanvasProps } from './StreetCanvas';

export function StreetCanvasLoader(props: StreetCanvasProps) {
  return (
    <WithSkiaWeb
      opts={{ locateFile: (file: string) => `/${file}` }}
      getComponent={() => import('./StreetCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
