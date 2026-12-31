// Turns what k6 measured in one scene into tables: node read.mjs <folder> <scene>
import { existsSync, readFileSync } from 'node:fs';

const [folder, scene] = process.argv.slice(2);
const lines = (file) => (existsSync(`${folder}/${file}`) ? readFileSync(`${folder}/${file}`, 'utf8').split('\n').filter(Boolean) : []);

const cells = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replaceAll('""', '"'));
const [head, ...rows] = lines(`${scene}.csv`);
const at = (name) => cells(head).indexOf(name);
const [METRIC, TIME, VALUE, NAME, STATUS] = ['metric_name', 'timestamp', 'metric_value', 'name', 'status'].map(at);
const seen = {};
for (const row of rows) {
  const cell = cells(row);
  // Refused at the door, within a moment: no answer, so no time either.
  if (cell[METRIC] === 'http_req_duration' && cell[STATUS] === '0' && Number(cell[VALUE]) < 1000) continue;
  const byName = (seen[cell[METRIC]] ??= {});
  (byName[cell[NAME]] ??= []).push({ value: Number(cell[VALUE]), time: Number(cell[TIME]) });
}

const place = (values, part) => values[Math.min(values.length - 1, Math.floor(values.length * part))];
const table = (...all) => all.map((row, i) => `| ${row.join(' | ')} |${i ? '' : `\n|${' --- |'.repeat(row.length)}`}`).join('\n') + '\n';
const times = (list) => {
  const sorted = list.map((x) => x.value).sort((a, b) => a - b);
  return [sorted.length, ...[0.5, 0.95, 1].map((p) => Math.round(place(sorted, p)))];
};
// Everybody opens the app in the first 45 seconds, and what that piles up is gone by two minutes. After that the evening is what it stays.
const start = Math.min(...Object.values(seen.http_req_duration ?? {}).flatMap((list) => list.map((x) => x.time)).reduce((least, x) => (x < least[0] ? [x] : least), [Infinity]));
const later = (list) => list.filter((x) => x.time > start + 120000);
const wrong = Object.fromEntries(Object.entries(seen.wrong ?? {}).map(([name, list]) => [name, list.length]));

console.log(`### ${scene}\n`);
if (scene !== 'jobs') {
  const slowestFirst = (metric) => Object.entries(seen[metric] ?? {}).map(([name, list]) => [name, ...times(list)]).sort((a, b) => b[3] - a[3]);
  if (seen.whole) {
    const rows = slowestFirst('whole').map((row) => {
      const rest = later(seen.whole[row[0]]);
      return [...row, ...(rest.length ? times(rest) : [0, '', '', ''])];
    });
    console.log(table(['whole, ms', 'times', 'middle', 'slowest 5%', 'slowest', 'after two minutes', 'middle', 'slowest 5%', 'slowest'], ...rows));
  }
  const sizes = Object.fromEntries(Object.entries(seen.size ?? {}).map(([name, list]) => [name, times(list)[2]]));
  console.log(
    table(
      ['call, ms', 'times', 'middle', 'slowest 5%', 'slowest', 'errors', 'kB'],
      ...slowestFirst('http_req_duration').map((row) => [...row, wrong[row[0]] ?? 0, ((sizes[row[0]] ?? 0) / 1024).toFixed(1)]),
    ),
  );
}
if (seen.size) {
  const all = Object.values(seen.size).flat();
  const seconds = (Math.max(...(seen.http_req_duration ? Object.values(seen.http_req_duration).flat().map((x) => x.time) : [0])) - all.reduce((least, x) => Math.min(least, x.time), Infinity)) / 1000;
  const megabytes = (list) => list.reduce((sum, x) => sum + x.value, 0) / 1e6;
  console.log(`- ${all.length} calls in ${Math.round(seconds)} s, ${(all.length / seconds).toFixed(0)} a second; answers of ${megabytes(all).toFixed(0)} MB, not compressed`);
  const most = Object.entries(seen.size).map(([name, list]) => [name, megabytes(list)]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.log(`- most of it: ${most.map(([name, mb]) => `${name} ${mb.toFixed(0)} MB`).join(', ')}`);
}
for (const [name, list] of Object.entries(seen.counted ?? {})) console.log(`- ${name}: ${list.length}`);
for (const [name, n] of Object.entries(wrong)) console.log(`- WRONG, ${name}: ${n}`);

if (scene === 'jobs') {
  // A scan counts for a job when it was under way while the job ran. The time of a call is when it ended.
  const scans = seen.http_req_duration?.staff_record_visit ?? [];
  const waits = lines('jobs-waits.txt').map((line) => ({ time: Number(line.split(';')[0]), text: line.slice(line.indexOf(';') + 1) }));
  const during = (from, to) => scans.filter((x) => x.time >= from && x.time - x.value <= to);
  const jobs = lines('jobs-times.txt').map((line) => line.split(';')).map(([name, from, ms]) => ({ name, from: Number(from), to: Number(from) + Number(ms) }));
  console.log(
    table(
      ['job', 'it ran, ms', 'scans meanwhile', 'middle, ms', 'slowest 5%', 'slowest', 'seen waiting for a lock'],
      ...jobs.map(({ name, from, to }) => {
        const near = during(from, to);
        const waiting = waits.filter((w) => w.time >= from && w.time <= to).length;
        return [name, to - from, ...(near.length ? times(near) : [0, '', '', '']), waiting];
      }),
    ),
  );
  for (const line of lines('jobs-failed.txt')) console.log(`- WRONG, ${line}`);
}

// How hard each part of the server worked in the scene: processors kept busy on average, and the memory at the end.
const parts = (when) => Object.fromEntries(lines(`${scene}-${when}.txt`).map((line) => line.split(' ')).map(([name, work, memory]) => [name, { work: Number(work), memory: Number(memory) }]));
const [before, after] = [parts('before'), parts('after')];
if (after.clock) {
  const took = after.clock.work - before.clock.work;
  const busy = Object.keys(after).filter((name) => name.startsWith('supabase_')).map((name) => [name.replace('supabase_', '').replace(/_caffe$/, ''), (after[name].work - before[name].work) / took, after[name].memory / 1e6]);
  console.log('\n' + table(['part', 'processors busy', 'memory, MB'], ...busy.sort((a, b) => b[1] - a[1]).map(([name, n, mb]) => [name, n.toFixed(2), Math.round(mb)])));
  console.log(`- written to the log of the database (WAL): ${((after.wal.work - before.wal.work) / 1e6).toFixed(0)} MB`);
  const seenConnections = lines(`${scene}-connections.txt`).map((line) => line.split('|').map(Number));
  const most = (i) => Math.max(0, ...seenConnections.map((x) => x[i]));
  console.log(`- connections at most: ${most(2)}, at work at once ${most(3)}, waiting for a lock ${most(4)}`);
  // Every half minute: how many processors the database kept busy.
  const halves = [];
  let from = seenConnections[0];
  for (const x of seenConnections) if (x[0] - from[0] >= 30000) (halves.push(((x[1] - from[1]) / 1000 / (x[0] - from[0])).toFixed(2)), (from = x));
  console.log(`- processors the database kept busy, each half minute: ${halves.join(', ')}`);
  for (const line of lines(`${scene}-gateway.txt`)) console.log(`- gateway: ${line.trim()}`);
}
