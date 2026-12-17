// Writes design/BOARDS.md and the Screens section of spec/index.html from sheetdata.json.
// Run from the repo root after the sheet changes: node design/source/boards.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const { pages } = JSON.parse(readFileSync('design/source/sheetdata.json', 'utf8'));

// Boards that are not part of this build: cars and people come later.
const WAIT = new Set('20.1 20.2 20.3'.split(' '));
// The owner's answers to the open questions (17 Dec 2026, D71). They win over the drawing.
const ANSWERS = {
  '4.1': 'Yes, two cafés on one street may share a building and colour. The team avoids it when adding a café; an owner can pick any pair.',
  '4.3': 'Busy is 10 or more check-ins in the last hour. Popular is the top 3 in the neighbourhood by check-ins this month. Top rated is the top 3 in the neighbourhood by score, with 5 or more reviews. New is the first 30 days after the café joins. Popular and top rated show only in neighbourhoods with 10 or more partner cafés. At most two additions on one café, the first two in the order above.',
  '7.3': 'Drop Cards nearby: leave that row out.',
  '7.5': 'Deleting the account deletes the reviews too.',
  '7.8': 'Yes, 30 days.',
  '7.10': 'Signing in on a new phone stops the old phone\'s code. The owner answers help on WhatsApp, 12 to 8 pm every day: add that line and "We reply within a day". There is no number yet, so in dev and staging the button shows a simulated result, and production must not ship without a number.',
  '8.13': 'Yes. A customer can hide one person\'s reviews and name, for themselves only.',
  '10.3': 'Yes. A card already started keeps its old number of slots (a server rule for M5; the screen shows the card as drawn).',
  '11.6': 'It opens by itself once after a season ends, then lives in Past seasons.',
  '12.9': 'Names stay hidden until turned on. The app asks once, the first time a person taps Going: show my name, or keep it hidden (the default).',
  '13.2': 'Yes: About is up to 400 characters, and a page has up to 6 photos.',
  '13.3': 'One announcement a day. Messages about a changed or cancelled event do not count.',
  '13.8': 'Yes. Time and café are locked in the last 3 hours before the start. Cancelling still works.',
  '14.1': 'Build the four numbers as drawn, and show them to a real café owner before the pilot.',
  '14.5': 'Yes, 300 characters.',
  '14.7': 'Promise an answer within 3 days, not 2.',
  '14.8': 'Once every 30 days for an owner; the Commotion team any time. After a save, say when it can be changed next.',
  '16.1': 'Drop the Staff settings icon.',
  '18.3': 'Ask a second time after the first full card, then never again.',
  '20.1': 'Style B, Rounded. Later work.',
  '20.3': 'Start with the rickshaw, the motorbike and the small car. Later work.',
};
const GUIDE = /^(1|2|19)\.|^5\.1[23]$|^7\.9$/;

const all = pages.flatMap((p) => (p.groups ?? []).flatMap((g) => g.items));
const byName = Object.fromEntries(all.map((i) => [i.n, i]));
const state = (i) => (WAIT.has(i.no) ? 'wait' : GUIDE.test(i.no) ? 'guide' : 'build');
const link = (s) => {
  const named = (n) => (byName[n] ? `${byName[n].no} ${byName[n].t}` : n);
  return s.replace(/\{(\w+)\}/g, (_, n) => named(n)).trim().replace(/^\w+$/, named);
};
const line = (s) => (s.startsWith('~') ? `(Proposed) ${link(s.slice(1))}` : link(s));
const list = (label, items) =>
  items?.length ? [`- ${label}:`, ...items.map((s) => `  - ${line(s)}`)] : [];

const md = [
  '# Boards',
  '',
  'Every board on the approved design sheet, by number, with its note. Written by `design/source/boards.mjs` from `design/source/sheetdata.json`: do not edit by hand.',
  '',
  '- **build**: approved and safe to build. **wait**: later work, not part of this build; do not build it. **guide**: rules, not a screen.',
  '- Layout, copy and colours are in `design/canvas/<File>.dc.html`; a picture is in `design/images/<File>.webp`.',
  '- "(Proposed)" lines are built as written and may change. Where a board says Caffe, the app says Commotion (D1).',
  '- Old numbers are the ones used before 17 Dec 2026, in the session log and on `/preview`.',
  '',
];
for (const p of pages) {
  md.push(`## ${p.no} ${p.name}`, '');
  if (p.what) md.push(p.what, '');
  if (p.who) md.push(`Who uses it: ${link(p.who)}`, '');
  if (p.rules?.length) md.push(...p.rules.map((r) => `- ${line(r)}`), '');
  for (const i of (p.groups ?? []).flatMap((g) => g.items)) {
    md.push(`### ${i.no} ${i.t}`, '');
    md.push(`\`${i.n}\` · ${state(i)}${i.was ? ` · old number ${i.was}` : ''}`, '');
    const body = [
      ...(i.when ? [`- When: ${line(i.when)}`] : []),
      ...list('On it', i.on),
      ...(i.act?.length
        ? ['- Taps:', ...i.act.map(([a, b]) => `  - ${line(a)}: ${link(b)}`)]
        : []),
      ...list('Rules', i.rules),
      ...list('Odd cases', i.edge),
      ...(i.c ? [`- For the builder: ${link(i.c).replace(/^For the builder: /, '')}`] : []),
      ...(i.q ? [`- ${ANSWERS[i.no] ? 'Question' : 'Open question for the owner'}: ${link(i.q)}`] : []),
      ...(ANSWERS[i.no] ? [`- **The owner's answer (D71), which wins over the drawing:** ${ANSWERS[i.no]}`] : []),
    ];
    if (body.length) md.push(...body, '');
  }
}
writeFileSync('design/BOARDS.md', md.join('\n'));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shots = pages
  .filter((p) => !/^(1|2|19|20)$/.test(String(p.no)))
  .map((p) => {
    const figs = (p.groups ?? [])
      .flatMap((g) => g.items)
      .filter((i) => existsSync(`design/images/${i.n}.webp`))
      .map(
        (i) =>
          `<figure class="bd"><img loading="lazy" src="../design/images/${i.n}.webp" alt="${esc(`${i.no} ${i.t}`)}"><figcaption><b>${i.no} ${esc(i.t)}</b>${WAIT.has(i.no) ? '<i>Later, not in this build.</i> ' : ''}${esc(line(i.when ?? ''))}</figcaption></figure>`,
      );
    return `<div style="margin-top:28px"><h3>${p.no}. ${esc(p.name)}</h3><p class="small">${esc(p.what ?? '')}</p><div class="row" style="align-items:flex-start">${figs.join('\n')}</div></div>`;
  });
const spec = readFileSync('spec/index.html', 'utf8');
const [a, b] = ['<!-- boards:start -->', '<!-- boards:end -->'];
if (spec.includes(a)) {
  const out = `${spec.split(a)[0]}${a}\n${shots.join('\n')}\n${b}${spec.split(b)[1]}`;
  writeFileSync('spec/index.html', out);
}
const count = (s) => all.filter((i) => state(i) === s).length;
console.log(`${count('build')} build, ${count('wait')} wait, ${count('guide')} guide`);
