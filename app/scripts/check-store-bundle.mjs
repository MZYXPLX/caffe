// Reads a finished production bundle and fails if anything that storeBuild.js leaves out is in it, by
// file and by word. App CI runs it on every change (.github/workflows/app-ci.yml). By hand:
//   APP_ENV=prod npx expo export --platform android --no-bytecode --source-maps --output-dir dist/store
//   node scripts/check-store-bundle.mjs dist/store
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { LEFT_OUT, isLeftOut } = createRequire(import.meta.url)('../storeBuild.js');

/** Words that only a screen that is left out says. One that is in the bundle again is a way back in. */
const WORDS = [
  // The invented world, the preview page and the gallery.
  'Grove Coffee',
  'Simulated world',
  'this opens WhatsApp',
  'Only test builds show this',
  'Opens the preview page',
  'It is only shown on test builds',
  'Not built yet',
  'needs the real app',
  'need the real app',
  'exp://sign-in',
  // The leaderboard, seasons and challenges.
  'Past seasons',
  'Top of the season',
  'New and completed challenges',
  // Phone numbers.
  'We sent 6 digits',
  'Ask before adding a number',
  // Help.
  'I have a new phone',
  'Answers, and how to reach us',
];
/** And words of screens that stay: without them this would pass on a bundle it cannot read. */
const STAYS = ['Coffee on Sunday', 'Terms and privacy policy'];

const out = process.argv[2];
if (!out) throw new Error('Say where the export is: node scripts/check-store-bundle.mjs <folder>');

const problems = [];
let bundles = 0;
for (const phone of ['android', 'ios']) {
  const folder = join(out, '_expo/static/js', phone);
  let files;
  try {
    files = readdirSync(folder);
  } catch {
    continue;
  }
  for (const file of files.filter((one) => one.endsWith('.js'))) {
    bundles += 1;
    const text = readFileSync(join(folder, file), 'utf8');
    const map = JSON.parse(readFileSync(join(folder, `${file}.map`), 'utf8'));
    const sources = (map.sections?.flatMap((part) => part.map.sources) ?? map.sources)
      .map((source) => source.replaceAll('\\', '/'))
      .filter((source) => !source.includes('node_modules/'))
      .map((source) => source.slice(Math.max(0, source.search(/(?<=^|\/)src\//))));
    if (sources.filter((source) => source.startsWith('src/app/')).length < 40) {
      problems.push(`${file}: the map does not name the screens, so nothing can be said of it.`);
    }
    for (const source of sources.filter(isLeftOut)) problems.push(`${file} holds ${source}`);
    for (const word of WORDS.filter((one) => text.includes(one))) {
      problems.push(`${file} says "${word}"`);
    }
    for (const word of STAYS.filter((one) => !text.includes(one))) {
      problems.push(`${file} does not say "${word}", which a screen that stays says.`);
    }
    console.log(`${phone}: ${sources.length} files of ours, ${(text.length / 1e6).toFixed(1)} MB`);
  }
}
if (!bundles) problems.push(`No bundle in ${out}.`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Nothing of the ${LEFT_OUT.length} files and folders left out is in it.`);
