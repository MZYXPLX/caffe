// Trial only: node e2e/variant.mjs later, on a clean tree: a touch asks for no laying out for 2.5 s
import fs from 'node:fs';
const f = 'app/src/app/(tabs)/explore/index.tsx';
let s = fs.readFileSync(f, 'utf8');
for (const a of ['if (subjectId) setReady(readied(subjectId, { page: subjectId }));', 'if (stop !== BOX) setReady(readied(subjectId, { sheet: subjectId, ...page }));', 'if (subjectId) setReady(readied(subjectId, { sheet: subjectId }));']) {
  if (s.split(a).length !== 2) throw new Error(a);
  s = s.replace(a, () => a.replace('setReady(', 'setTimeout(() => setReady(').replace(/;$/, ', 2500);'));
}
fs.writeFileSync(f, s);
