// What .github/workflows/android-flows.yml needs around run.mjs:
//   node e2e/ci.mjs plan <most> [flow ...]       shares the flows out, as the workflow's matrix
//   node e2e/ci.mjs summary <folder>             the table on the run's page, from every results.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FLOWS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'flows');

/**
 * Seconds each flow takes on GitHub, only to share them out evenly. A flow that is not here counts as
 * USUAL and still runs. Copy new times from a run's table when the machines finish far apart.
 */
const SECONDS = {
  '00-first-start': 40,
  '01-sign-in': 93,
  '02-wallet-card': 29,
  '03-check-in': 136,
  '04-counter': 122,
  '05-redeem': 116,
  '06-join-at-counter': 152,
  '07-counter-event': 113,
  '08-first-version': 184,
  '09-communities': 170,
  '10-first-review': 120,
  '11-profile': 253,
  '12-offline': 106,
  '13-ask-community': 155,
  '14-person-page': 133,
  '50-first-evening': 157,
  '51-out-tonight': 230,
  '52-a-shift': 270,
  '53-the-card': 158,
  '54-no-internet': 210,
  '55-not-welcome': 226,
};
const USUAL = 150;
/** Flow seconds one machine should have at most, while there are machines left to add. */
const SHARE = 330;
/** GitHub runs 20 machines at a time for the whole repository. */
const MOST_TIMES = 15;

/** Every flow that run.mjs can run: the .yaml files right in flows/. */
const flowNames = () =>
  fs
    .readdirSync(FLOWS)
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => path.basename(file, '.yaml'));

/** Flow files that nothing would ever run: a .yml, or one in a folder other than common/. */
const strays = () =>
  fs
    .readdirSync(FLOWS, { recursive: true })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.ya?ml$/i.test(file) && !file.startsWith('common/') && !/^[^/]+\.yaml$/.test(file));

/** Longest first, each to the machine with the least to do. */
function plan(most, wanted) {
  const names = flowNames();
  const seconds = (name) => SECONDS[name] ?? USUAL;
  const none = wanted[0] === 'none';
  const chosen = names.filter((name) => !none && (!wanted.length || wanted.some((word) => `${name}.yaml`.includes(word))));
  if (!none && !chosen.length) throw new Error(`No flow matches ${wanted.join(', ')}.`);
  // TIMES: the same flows on that many machines, to see whether they are steady. Each machine starts with
  // another flow, as the first one meets a phone that has only just woken up.
  const times = Number(process.env.TIMES || 1);
  if (times > 1) {
    const minutes = Math.max(30, Math.ceil(chosen.reduce((sum, name) => sum + seconds(name), 0) / 30));
    return Array.from({ length: Math.min(times, MOST_TIMES) }, (_, i) => {
      const from = i % chosen.length;
      return { name: `flows ${i + 1}`, flows: [...chosen.slice(from), ...chosen.slice(0, from)].join(' '), minutes };
    });
  }
  const needed = Math.ceil(chosen.reduce((sum, name) => sum + seconds(name), 0) / SHARE);
  const shares = Array.from({ length: Math.min(most, needed, chosen.length) }, () => ({ flows: [], total: 0 }));
  for (const name of chosen.sort((a, b) => seconds(b) - seconds(a))) {
    const least = shares.reduce((a, b) => (b.total < a.total ? b : a));
    least.flows.push(name);
    least.total += seconds(name);
  }
  const matrix = shares.map(({ flows }, i) => ({ name: `flows ${i + 1}`, flows: flows.sort().join(' '), minutes: 30 }));
  // The small-screen check is one more machine, when boards are named.
  const boards = (process.env.BOARDS ?? '').trim();
  if (boards) matrix.push({ name: 'small screens', boards, minutes: 90 });
  // And so are the movements.
  const motion = (process.env.MOTION ?? '').trim();
  for (const [name, what] of [['quiet 360', 'quiet'], ['fresh 360', 'fresh-360'], ['second 360', 'second-360'], ['second 390', 'second-390']]) matrix.push({ name: `opens ${name}`, motion: what, minutes: 60 });
  if (!matrix.length) throw new Error('Nothing to run: no flows, no boards and no movements.');
  return matrix;
}

const cell = (text) => text.replaceAll('|', '\\|').replaceAll('`', "'").replace(/\s+/g, ' ');

/** Every planned flow has a line, also one whose machine never got to it. */
function summary(folder) {
  const planned = JSON.parse(process.env.PLAN || '[]').flatMap((one) =>
    (one.flows ?? '').split(' ').filter(Boolean).map((name) => ({ name, machine: one.name })),
  );
  const found = fs.existsSync(folder)
    ? fs.readdirSync(folder, { recursive: true }).filter((file) => path.basename(file) === 'results.json')
    : [];
  // Each machine's answers are in a folder with its name. Without one (a single download), by flow alone.
  const results = new Map(
    found.flatMap((file) =>
      JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')).map((one) => {
        const machine = file.match(/^results ([^\\/]+)/)?.[1];
        return [machine ? `${machine}/${one.name}` : one.name, one];
      }),
    ),
  );
  const count = { Passed: 0, 'Silent, then passed': 0, Unsteady: 0, Failed: 0, 'Did not run': 0 };
  const lines = planned
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, machine }) => {
      const result = results.get(`${machine}/${name}`) ?? results.get(name);
      const second = result?.retried.some((line) => line.startsWith('Second try'));
      const word = !result ? 'Did not run' : !result.passed ? 'Failed' : result.second ? 'Silent, then passed' : second ? 'Unsteady' : 'Passed';
      count[word] += 1;
      const notes = result ? [result.step, ...result.retried].filter(Boolean).map(cell).join('<br>') : `See the job "${machine}".`;
      const strong = word === 'Passed' ? word : `**${word}**`;
      return `| ${name} | ${strong} | ${result ? `${result.seconds} s` : ''} | ${machine} | ${notes} |`;
    });
  // The folder against the plan: a flow file that no machine was given must not pass unseen.
  const asked = (process.env.FLOWS ?? '').trim();
  const left = flowNames().filter((name) => !planned.some((one) => one.name === name));
  const lost = [...strays(), ...(asked ? [] : left.map((name) => `${name}.yaml`))];
  const warnings = [
    ...(lost.length
      ? [`**No machine ran these files in e2e/flows: ${lost.join(', ')}.** A flow is a file named NN-name.yaml right in that folder.`, '']
      : []),
    ...(asked && left.length
      ? [`**Not all flows:** this run was asked for "${asked}", so it did not run ${left.join(', ')}.`, '']
      : []),
  ];
  // Kept out of the flows by run.mjs (openOnce), so it is told here: a start that gets slower shows.
  const starts = [...results.values()].map((one) => one.firstStart).filter(Boolean);
  const busy = starts.map((one) => one.busy).sort((a, b) => a - b);
  const late = starts.filter((one) => one.late).length;
  const total = [...results.values()].reduce((sum, one) => sum + one.seconds, 0);
  console.log(
    [
      '## The tap-through',
      '',
      `${Object.entries(count).filter(([, n]) => n).map(([word, n]) => `${word}: ${n}`).join(', ')}, of ${planned.length} flows. ${total} s of flows in all.`,
      '',
      ...warnings,
      '| Flow | Result | Time | Machine | Failed step, or what it needed a second look for |',
      '|---|---|---|---|---|',
      ...lines,
      '',
      ...(starts.length
        ? [`The app's very first start after an install, once on each machine: its main thread was busy for ${busy[0]} to ${busy.at(-1)} ms at a stretch, and on ${late} of ${starts.length} Android gave up waiting for it (2 s).`, '']
        : []),
      ...(count['Silent, then passed']
        ? ['Silent, then passed: Maestro stopped answering in the middle, no check had failed and the app was proven alive, so the flow ran once more. The proof is in the artifact "failed" of its machine, in the folder "silent".', '']
        : []),
      'Unsteady: passed only at a second try. For a failure, download the artifact "failed" of its machine below: the picture, the words on screen and the logs (e2e/README.md, "Reading a failure").',
    ].join('\n'),
  );
  return count.Failed + count['Did not run'] + lost.length === 0;
}

const [command, first, ...rest] = process.argv.slice(2);
if (command === 'plan') console.log(JSON.stringify(plan(Number(first), rest)));
else if (command === 'summary') process.exitCode = summary(first) ? 0 : 1;
else throw new Error(`Unknown command: ${command}`);
