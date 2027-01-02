// Trial only: node e2e/variant.mjs <nopage|noearly>, on a clean tree
import fs from 'node:fs';
const f = 'app/src/app/(tabs)/explore/index.tsx';
const a = '? [later(GET_READY, { sheet: subjectId }), later(GET_PAGE_READY, { page: subjectId })]';
const s = fs.readFileSync(f, 'utf8');
if (s.split(a).length !== 2) throw new Error(a);
fs.writeFileSync(f, s.replace(a, () => ({ nopage: '? [later(GET_READY, { sheet: subjectId })]', noearly: '? []' })[process.argv[2]]));
