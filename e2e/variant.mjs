// Trial only: node e2e/variant.mjs <noover|plain|nosurface>, on a clean tree
import fs from 'node:fs';
const edit = (f, a, b) => {
  const s = fs.readFileSync(f, 'utf8');
  if (s.split(a).length !== 2) throw new Error(`${f} ${a}`);
  fs.writeFileSync(f, s.replace(a, () => b));
};
const explore = 'app/src/app/(tabs)/explore/index.tsx';
({
  noover: () => edit(explore, 'marksFront, roof, over, bubble })', 'marksFront, roof, over: 0, bubble })'),
  plain: () => edit('app/src/components/cafe/surface/Part.tsx', 'if (!stage || !end) return <View {...view} />;', "if (!stage || !end || end === 'box') return <View {...view} />;"),
  nosurface: () => edit(explore, '              surface={mapSurface}\n', ''),
})[process.argv[2]]();
