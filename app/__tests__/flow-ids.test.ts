// Every testID a tap-through flow names (e2e/flows) is one the app has. A flow that waits for an id that is
// gone fails only on the phone, half an hour later, and one that waits for it to go away passes for no
// reason. The words on screen are not checked here.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { findBoard } from '../src/data/sim/boards';

const ROOT = join(__dirname, '..', '..');
const FLOWS = join(ROOT, 'e2e', 'flows');
const SRC = join(ROOT, 'app', 'src');

/** Taken out of the app for good: a flow checks that they stay out. */
const GONE_FOR_GOOD = ['redeem-read-out'];

const filesIn = (folder: string, ending: RegExp): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => ending.test(name))
    .map((name) => join(folder, name));

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function idsOfApp() {
  /** Every text in the code that could be an id. */
  const whole = new Set<string>();
  /** `friend-${id}`: with a part that changes. */
  const patterns: RegExp[] = [];
  /** `${testID}-more`: what a component adds to the id it was given. */
  const added: RegExp[] = [];
  for (const file of filesIn(SRC, /\.tsx?$/)) {
    const text = readFileSync(file, 'utf8');
    for (const [, id] of text.matchAll(/['"]([\w-]+)['"]/g)) whole.add(id!);
    for (const [, id] of text.matchAll(/`((?:[\w:-]|\$\{[^{}`]*\})+)`/g)) {
      const [start, ...rest] = id!.split(/\$\{[^{}]*\}/);
      const body = (parts: string[], between = '.+') => parts.map(escaped).join(between);
      if (rest.length === 0) whole.add(id!);
      else if (start) patterns.push(new RegExp(`^${body([start, ...rest])}$`));
      // One word at most: "-check-in" is no key of a `${testID}-${key}`.
      else if (id!.startsWith('${testID}-') || /^-[a-z]{3}/.test(rest[0]!))
        added.push(new RegExp(`^${body(rest, '\\w+')}$`));
    }
  }
  const words = new Set([...whole].map((word) => word.toLowerCase()));
  return (id: string): boolean => {
    if (whole.has(id) || patterns.some((one) => one.test(id))) return true;
    const cuts = [...id.matchAll(/-/g)].map((dash) => dash.index);
    if (
      cuts.some((at) => words.has(id.slice(0, at)) && added.some((one) => one.test(id.slice(at))))
    ) {
      return true;
    }
    if (!id.includes('.*')) return false;
    // `digits-pad-${digit}`: the last word is the flow's own, and a component adds it.
    const last = id.lastIndexOf('-');
    if (id.slice(last) === '-.*' && words.has(id.slice(0, last)) && added.some((a) => a.test('-0')))
      return true;
    const asked = new RegExp(`^${id}$`);
    return [...whole].some((one) => asked.test(one));
  };
}

/** `{id: join}`, `{id: 'a|b'}` and `ID: join`, one by one; what a flow puts in itself becomes `.*`. */
function idsOfFlows() {
  return filesIn(FLOWS, /\.yaml$/).flatMap((file) => {
    const text = readFileSync(file, 'utf8').replace(/^\s*#.*$/gm, '');
    const where = relative(FLOWS, file).split(sep).join('/');
    return [...text.matchAll(/\b(?:id|ID): *(?:'([^']+)'|"([^"]+)"|([^\s,}'"]+))/g)]
      .map(([, one, two, three]) => (one ?? two ?? three)!)
      .flatMap((id) => id.replace(/\$\{[^}]*\}/g, '.*').split('|'))
      .filter((id) => id !== '.*')
      .map((id) => ({ id, where }));
  });
}

it('finds every id of the flows in the app', () => {
  const inApp = idsOfApp();
  const flows = idsOfFlows();
  expect(flows.length).toBeGreaterThan(500);
  // It does see one that is not there.
  expect(inApp('home-first-here')).toBe(true);
  expect(inApp('home-check-in')).toBe(false);
  expect(inApp('no-such-pad-.*')).toBe(false);
  const missing = flows.filter(({ id }) => !inApp(id) && !GONE_FOR_GOOD.includes(id));
  expect(missing.map(({ id, where }) => `${where}: ${id}`)).toEqual([]);
});

// A state is named in words: "the fifth of 7.1" becomes another one as soon as somebody adds a state.
it('opens the preview at boards that are there, by number or by name', () => {
  const links = filesIn(FLOWS, /\.yaml$/).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/preview\?board=([^\s'"&]+)(&n=\d+)?/g)].map(
      ([, board, nth]) => ({ file: relative(FLOWS, file), board: decodeURIComponent(board!), nth }),
    ),
  );
  expect(links.length).toBeGreaterThan(20);
  expect(links.filter(({ board, nth }) => nth || !findBoard(board))).toEqual([]);
});
