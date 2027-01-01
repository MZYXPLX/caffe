// Trial only: the café's page is loaded once it is laid out, not as the app starts.
import fs from 'node:fs';
const f = 'app/src/app/(tabs)/explore/index.tsx';
let s = fs.readFileSync(f, 'utf8');
const put = (a, b) => {
  if (s.split(a).length !== 2) throw new Error(a);
  s = s.replace(a, () => b);
};
put("import { PageOnMap } from '../../../components/cafe/surface/PageOnMap';\n", '');
put("  forwardRef,\n  startTransition,\n", "  forwardRef,\n  lazy,\n  Suspense,\n  startTransition,\n");
put("const GET_READY = 600;", "const PageOnMap = lazy(() =>\n  import('../../../components/cafe/surface/PageOnMap').then((all) => ({ default: all.PageOnMap })),\n);\nconst GET_READY = 600;");
s = s.replace(/<PageOnMap\n[\s\S]*?\/>/, (one) => '<Suspense fallback={null}>' + one + '</Suspense>');
fs.writeFileSync(f, s);
