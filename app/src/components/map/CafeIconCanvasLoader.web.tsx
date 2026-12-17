// Web: load CanvasKit (public/canvaskit.wasm, copied by `npm run web`) before the Skia drawing.
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { CafeIconCanvasProps } from './CafeIconCanvas';

export function CafeIconCanvasLoader(props: CafeIconCanvasProps) {
  return (
    <WithSkiaWeb
      // From the site root: a nested route such as /sign-in/landing would look beside itself.
      opts={{ locateFile: (file: string) => `/${file}` }}
      getComponent={() => import('./CafeIconCanvas')}
      componentProps={props}
      fallback={null}
    />
  );
}
