// What .github/workflows/android-flows.yml needs around run.mjs:
//   node e2e/ci.mjs plan <machines> [flow ...]   shares the flows out, as the workflow's matrix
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
  '01-sign-in': 108,
  '02-wallet-card': 31,
  '03-check-in': 150,
  '04-counter': 139,
  '05-redeem': 163,
  '06-join-at-counter': 173,
  '07-counter-event': 123,
  '08-first-version': 216,
  '09-communities': 180,
  '10-first-review': 125,
  '11-profile': 254,
  '12-offline': 123,
  '13-ask-community': 171,
  '14-person-page': 143,
};
const USUAL = 150;

/** Longest first, each to the machine with the least to do. */
function plan(machines, wanted) {
  const names = fs
    .readdirSync(FLOWS)
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => path.basename(file, '.yaml'));
  const seconds = (name) => SECONDS[name] ?? USUAL;
  const none = wanted[0] === 'none';
  const chosen = names.filter((name) => !none && (!wanted.length || wanted.some((word) => `${name}.yaml`.includes(word))));
  if (!none && !chosen.length) throw new Error(`No flow matches ${wanted.join(', ')}.`);
  const shares = Array.from({ length: Math.min(machines, chosen.length) }, () => ({ flows: [], total: 0 }));
  for (const name of chosen.sort((a, b) => seconds(b) - seconds(a))) {
    const least = shares.reduce((a, b) => (b.total < a.total ? b : a));
    least.flows.push(name);
    least.total += seconds(name);
  }
  const matrix = shares.map(({ flows }, i) => ({ name: `flows ${i + 1}`, flows: flows.sort().join(' '), minutes: 30 }));
  // The small-screen check is one more machine, when boards are named.
  const boards = (process.env.BOARDS ?? '').trim();
  if (boards) matrix.push({ name: 'small screens', boards, minutes: 90 });
  if (!matrix.length) throw new Error('Nothing to run: no flows and no boards.');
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
  const results = new Map(
    found.flatMap((file) => JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'))).map((one) => [one.name, one]),
  );
  const count = { Passed: 0, Unsteady: 0, Failed: 0, 'Did not run': 0 };
  const lines = planned
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, machine }) => {
      const result = results.get(name);
      const second = result?.retried.some((line) => line.startsWith('Second try'));
      const word = !result ? 'Did not run' : !result.passed ? 'Failed' : second ? 'Unsteady' : 'Passed';
      count[word] += 1;
      const notes = result ? [result.step, ...result.retried].filter(Boolean).map(cell).join('<br>') : `See the job "${machine}".`;
      const strong = word === 'Passed' ? word : `**${word}**`;
      return `| ${name} | ${strong} | ${result ? `${result.seconds} s` : ''} | ${machine} | ${notes} |`;
    });
  const total = [...results.values()].reduce((sum, one) => sum + one.seconds, 0);
  console.log(
    [
      '## The tap-through',
      '',
      `${Object.entries(count).filter(([, n]) => n).map(([word, n]) => `${word}: ${n}`).join(', ')}, of ${planned.length} flows. ${total} s of flows in all.`,
      '',
      '| Flow | Result | Time | Machine | Failed step, or what it needed a second look for |',
      '|---|---|---|---|---|',
      ...lines,
      '',
      'Unsteady: passed only at a second try. For a failure, download the artifact "failed" of its machine below: the picture, the words on screen and the logs (e2e/README.md, "Reading a failure").',
    ].join('\n'),
  );
  return count.Failed + count['Did not run'] === 0;
}

const [command, first, ...rest] = process.argv.slice(2);
if (command === 'plan') console.log(JSON.stringify(plan(Number(first), rest)));
else if (command === 'summary') process.exitCode = summary(first) ? 0 : 1;
else throw new Error(`Unknown command: ${command}`);
