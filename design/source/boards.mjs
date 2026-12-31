// Writes design/BOARDS.md and the Screens section of spec/index.html from sheetdata.json.
// Run from the repo root after the sheet changes: node design/source/boards.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const { pages } = JSON.parse(readFileSync('design/source/sheetdata.json', 'utf8'));

// Boards that are not part of this build: cars and people come later.
const WAIT = new Set('20.1 20.2 20.3'.split(' '));
const GUIDE = /^(1|2|19)\.|^5\.1[23]$|^7\.9$/;

const all = pages.flatMap((p) => (p.groups ?? []).flatMap((g) => g.items));
const byName = Object.fromEntries(all.map((i) => [i.n, i]));
// Boards drawn since 19 Dec 2026 carry the sheet's own tag: New screen, Changed or Switched off.
// The owner approved all of them on 29 Dec 2026.
const state = (i) =>
  WAIT.has(i.no)
    ? 'wait'
    : i.st === 'off'
      ? 'off'
      : i.st === 'new'
        ? 'new'
        : i.st === 'changed'
          ? 'changed'
          : GUIDE.test(i.no)
            ? 'guide'
            : 'build';
const NOTE = {
  new: 'New since 19 Dec 2026. ',
  changed: 'Changed since 19 Dec 2026. ',
  off: 'Switched off: a record, not in the app. ',
};
const named = (n) => (byName[n] ? `${byName[n].no} ${byName[n].t}` : n);
const link = (s) => s.replace(/\{(\w+)\}/g, (_, n) => named(n)).trim();
// Where a tap goes may be a board's file name alone. Words on a screen never are: "Reviews" stays.
const goes = (s) => link(s).replace(/^\w+$/, named);
const line = (s) => (s.startsWith('~') ? `(Proposed) ${link(s.slice(1))}` : link(s));
const list = (label, items) =>
  items?.length ? [`- ${label}:`, ...items.map((s) => `  - ${line(s)}`)] : [];

const md = [
  '# Boards',
  '',
  'Every board on the approved design sheet, by number, with its note. Written by `design/source/boards.mjs` from `design/source/sheetdata.json`: do not edit by hand.',
  '',
  '- **build**: approved and safe to build. **wait**: later work, not part of this build; do not build it. **guide**: rules, not a screen.',
  '- **new**: a board drawn since 19 Dec 2026 (tagged "New screen" on the sheet). **changed**: an older board changed since then (tagged "Changed"). The owner approved both on 29 Dec 2026: build them as drawn.',
  '- **off**: switched off (tagged "Switched off"). It is not in the app and no live screen leads to it. It keeps its number as a record: do not build it.',
  '- Layout, copy and colours are in `design/canvas/<File>.dc.html`; a picture is in `design/images/<File>.webp`.',
  '- "(Proposed)" lines are built as written and may change.',
  '- Old numbers are the ones used before 17 Dec 2026, in the session log and on `/preview`.',
  '- Page 11 was the leaderboard until 29 Dec 2026 and is the ticket and the door now. The boards that came off are in `archive/boards-off-the-sheet-2026-12-31/`.',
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
      ...(i.chg ? [`- What changed: ${link(i.chg)}`] : []),
      ...(i.when ? [`- When: ${line(i.when)}`] : []),
      ...list('On it', i.on),
      ...(i.act?.length
        ? ['- Taps:', ...i.act.map(([a, b]) => `  - ${line(a)}: ${goes(b)}`)]
        : []),
      ...list('Rules', i.rules),
      ...list('Odd cases', i.edge),
      ...(i.c ? [`- For the builder: ${link(i.c).replace(/^For the builder: /, '')}`] : []),
      ...(i.q ? [`- Open question for the owner: ${link(i.q)}`] : []),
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
          `<figure class="bd"><img loading="lazy" src="../design/images/${i.n}.webp" alt="${esc(`${i.no} ${i.t}`)}"><figcaption><b>${i.no} ${esc(i.t)}</b>${WAIT.has(i.no) ? '<i>Later, not in this build.</i> ' : ''}${NOTE[state(i)] ? `<i>${NOTE[state(i)]}</i>` : ''}${esc(line(i.when ?? ''))}</figcaption></figure>`,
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
console.log(
  `${count('build')} build, ${count('new')} new, ${count('changed')} changed, ${count('off')} off, ${count('wait')} wait, ${count('guide')} guide`,
);
