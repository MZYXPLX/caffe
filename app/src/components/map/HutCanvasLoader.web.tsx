// Web: load CanvasKit (public/canvaskit.wasm, copied by `npm run web`) before the Skia drawing.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { HutCanvasProps } from './HutCanvas';

export function HutCanvasLoader(props: HutCanvasProps) {
  return (
    <WithSkiaWeb
      getComponent={() => import('./HutCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
