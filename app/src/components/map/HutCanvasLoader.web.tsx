// Web: load CanvasKit (public/canvaskit.wasm, copied by `npm run web`) before the Skia drawing.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { HutCanvasProps } from './HutCanvas';

export function HutCanvasLoader(props: HutCanvasProps) {
  return (
    <WithSkiaWeb
      // From the site root: a nested route such as /sign-in/landing would look beside itself.
      opts={{ locateFile: (file: string) => `/${file}` }}
      getComponent={() => import('./HutCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
