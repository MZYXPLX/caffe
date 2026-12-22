// Writes the one SQL call that loads the sample world, from a folder outside this repository that
// holds cafes.json and communities.json. The output holds real names: never commit it.
//
//   node supabase/sample/make-call.mjs <folder> [seed number]
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [folder, seedText = '1'] = process.argv.slice(2);
const seed = Number(seedText);
if (!folder || !Number.isInteger(seed) || Math.abs(seed) > 2147483647) {
  console.error('Usage: node supabase/sample/make-call.mjs <folder> [seed number]');
  process.exit(1);
}

const repo = fileURLToPath(new URL('../../', import.meta.url));
const fromRepo = relative(repo, resolve(folder));
if (!fromRepo.startsWith('..') && !isAbsolute(fromRepo)) {
  console.error('The folder is inside the repository, which is public. Keep the lists outside it.');
  process.exit(1);
}

// Only the keys the loader reads go into the call.
const list = (file, keys) =>
  JSON.parse(readFileSync(join(folder, file), 'utf8')).map((row) =>
    Object.fromEntries(keys.map((key) => [key, row[key] ?? null])),
  );
const literal = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

const cafes = list('cafes.json', ['osm_type', 'osm_id', 'name', 'lat', 'lon', 'area', 'brand', 'opening_hours']);
const communities = list('communities.json', ['name', 'kind', 'about']);

const out = join(folder, 'load-sample.sql');
writeFileSync(out, `select private.sample_load(${literal(cafes)}, ${literal(communities)}, ${seed});\n`);
console.log(`${out}: ${cafes.length} cafes, ${communities.length} communities, ${statSync(out).size} bytes`);
