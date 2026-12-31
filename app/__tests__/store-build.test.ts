// storeBuild.js: what a production build leaves out. A file that stays never asks for one that is left
// out, a stand-in has every name that is asked of it, and the switches are written into the screens. The
// finished bundle is read by scripts/check-store-bundle.mjs in App CI.
import { transformSync } from '@babel/core';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import ts from 'typescript';

import { isLeftOut, LEFT_OUT, PARTS, STAND_INS, SWITCHES } from '../storeBuild';

const APP = join(__dirname, '..');
const inApp = (file: string) => relative(APP, file).replace(/\\/g, '/');
const FILES = (readdirSync(join(APP, 'src'), { recursive: true }) as string[])
  .map((file) => `src/${file.replace(/\\/g, '/')}`)
  .filter((file) => /\.tsx?$/.test(file));

/** What a file takes from other files of ours, types left aside: they are gone before the bundler looks. */
function asks(file: string): { from: string; names: string[] }[] {
  const source = ts.createSourceFile(file, readFileSync(join(APP, file), 'utf8'), 99, false);
  return source.statements.flatMap((statement) => {
    const isImport = ts.isImportDeclaration(statement);
    if (!isImport && !ts.isExportDeclaration(statement)) return [];
    const from = statement.moduleSpecifier as ts.StringLiteral | undefined;
    if (!from?.text.startsWith('.')) return [];
    const clause = isImport ? statement.importClause : statement;
    if (isImport && statement.importClause?.isTypeOnly) return [];
    if (!isImport && statement.isTypeOnly) return [];
    const list = isImport ? statement.importClause?.namedBindings : statement.exportClause;
    const named =
      list && (ts.isNamedImports(list) || ts.isNamedExports(list))
        ? list.elements
            .filter((one) => !one.isTypeOnly)
            .map((one) => (one.propertyName ?? one.name).text)
        : null;
    if (named?.length === 0 && !(isImport && statement.importClause?.name)) return [];
    const base = resolve(APP, dirname(file), from.text);
    const found = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base].find(
      (one) => existsSync(one) && statSync(one).isFile(),
    );
    return clause && found ? [{ from: inApp(found), names: named ?? ['*'] }] : [];
  });
}

/** Everything the store build has: the screens that stay, and all they lead to. */
function kept(): Map<string, { from: string; names: string[] }[]> {
  const seen = new Map<string, { from: string; names: string[] }[]>();
  const open = FILES.filter((file) => file.startsWith('src/app/') && !isLeftOut(file));
  while (open.length) {
    const file = open.pop()!;
    if (seen.has(file) || isLeftOut(file)) continue;
    const wants = asks(file);
    seen.set(file, wants);
    open.push(...wants.map(({ from }) => STAND_INS[from] ?? from));
  }
  return seen;
}

describe('the list', () => {
  it('names files that are there, each part with its reason', () => {
    const named = PARTS.flatMap((part) => [
      ...part.files,
      ...Object.keys(part.standIns),
      ...Object.values(part.standIns),
    ]);
    expect(named.filter((file) => !existsSync(join(APP, file)))).toEqual([]);
    for (const { why } of PARTS) expect(why).toMatch(/\w+ .+\.$/);
  });

  it('keeps no file that asks for one it leaves out', () => {
    const lost = [...kept()].flatMap(([file, wants]) =>
      wants
        .filter(({ from }) => isLeftOut(from) && !STAND_INS[from])
        .map(({ from }) => `${file} asks for ${from}`),
    );
    expect(lost).toEqual([]);
  });

  it('gives every name that is asked of a stand-in', () => {
    const missing = [...kept()].flatMap(([file, wants]) =>
      wants
        .filter(({ from }) => STAND_INS[from])
        .flatMap(({ from, names }) => {
          const text = readFileSync(join(APP, STAND_INS[from]!), 'utf8');
          return names
            .filter((name) => !new RegExp(`export const ${name}\\b`).test(text))
            .map((name) => `${file} asks ${STAND_INS[from]} for ${name}`);
        }),
    );
    expect(missing).toEqual([]);
  });

  it('is without the invented world and the season, and nothing leads back to them', () => {
    const files = [...kept().keys()];
    expect(files.filter((file) => /data\/(sim|invented)|gallery|season\//.test(file))).toEqual([]);
    expect(files).toEqual(expect.arrayContaining(['src/storeBuild/sim.ts', 'src/lib/auth.tsx']));
    expect(LEFT_OUT.length).toBeGreaterThan(20);
  });
});

it('reads the switches as production has them', () => {
  expect(SWITCHES).toEqual({ LEADERBOARD_SHOWN: false, PHONE_CODES: false, PUSHES_WORK: false });
});

it('writes the switches into a screen, so the half that is off is dropped', () => {
  const written = transformSync(
    `import { getAppEnv } from '../lib/appEnv';
     import { LEADERBOARD_SHOWN as shown, inFirstVersion, useFirstVersion } from '../lib/firstVersion';
     export { LEADERBOARD_SHOWN } from '../lib/leaderboardShown';
     export const a = getAppEnv() === 'prod' ? 'store' : 'preview';
     export const b = shown ? 'xp' : inFirstVersion('root', 'x');
     export const c = useFirstVersion() ? 'first' : 'help';`,
    { babelrc: false, configFile: false, plugins: [join(APP, 'babel/store-build.js')] },
  )!.code!;
  expect(written).toContain(`const a = "prod" === 'prod' ? 'store' : 'preview'`);
  expect(written).toContain(`const b = false ? 'xp' : inFirstVersion('root', 'x')`);
  expect(written).toContain(`const c = true ? 'first' : 'help'`);
  expect(written).toContain(`export { LEADERBOARD_SHOWN } from`);
});
