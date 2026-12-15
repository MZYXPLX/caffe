import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';

import { colors, MAX_RADIUS, radii, space, tapTarget } from '../src/theme';

const SRC = join(__dirname, '..', 'src');
const THEME = join(SRC, 'theme');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('Theme tokens', () => {
  it('has every colour token from CLAUDE.md with its value', () => {
    expect(colors).toMatchObject({
      bg: '#090C10',
      surface: '#161C22',
      surfaceInner: '#242C31',
      line: '#384048',
      text: '#F3F5F6',
      textMuted: '#8B96A0',
      pink: '#FF7ABF',
      cyan: '#74E4DF',
      lime: '#DAF77F',
      action: '#962D4F',
      caution: '#F2B66D',
      danger: '#FF8F8F',
      open: '#61B8B2',
      openBg: '#29342D',
    });
  });

  it('has no radius above 24, so nothing is pill-shaped', () => {
    expect(MAX_RADIUS).toBe(24);
    Object.values(radii).forEach((r) => expect(r).toBeLessThanOrEqual(24));
  });

  it('keeps spacing on the 4px grid and tap targets at 48 and 56', () => {
    Object.values(space).forEach((s) => expect(s % 4).toBe(0));
    expect(tapTarget).toEqual({ regular: 48, staff: 56 });
  });

  it('writes no colour literals outside src/theme', () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => !file.startsWith(THEME + sep))
      .filter((file) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it('writes no radius above 24 anywhere in src', () => {
    const big = sourceFiles(SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/[Rr]adius:\s*(\d+)/g)]
        .filter((m) => Number(m[1]) > 24)
        .map((m) => `${relative(SRC, file)}: ${m[0]}`),
    );
    expect(big).toEqual([]);
  });
});
