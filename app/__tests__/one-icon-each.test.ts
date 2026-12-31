// app/babel/one-icon-each.js: the app holds the icons it shows and not the package's whole set of
// over 2,000. One file that still takes a value from the package itself would bring all of them
// back, so this reads every file of the app.
import { transformSync } from '@babel/core';
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', 'src');
const files = fs
  .readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => path.join(SRC, name))
  .filter((name) => fs.readFileSync(name, 'utf8').includes('lucide-react-native'));

function step(filename: string, code: string): string {
  const done = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [path.join(__dirname, '..', 'babel', 'one-icon-each.js')],
  });
  return done?.code ?? '';
}

describe('one icon each', () => {
  it('leaves no file that brings the whole set', () => {
    expect(files.length).toBeGreaterThan(50);
    const whole = files.filter((file) =>
      [
        ...step(file, fs.readFileSync(file, 'utf8')).matchAll(
          /^import (.*) from "lucide-react-native"/gm,
        ),
      ]
        .flatMap(([, names]) =>
          names!.startsWith('type ') ? [] : names!.replace(/[{}]/g, '').split(','),
        )
        .some((name) => !name.trim().startsWith('type ')),
    );
    expect(whole).toEqual([]);
  });

  it('takes each icon from its own file, and leaves types as they are', () => {
    const from = path.join(SRC, 'components', 'ui', 'Some.tsx');
    expect(
      step(
        from,
        "import { ArrowDown, Home as House, type LucideIcon } from 'lucide-react-native';",
      ),
    ).toBe(
      [
        'import ArrowDown from "lucide-react-native/icons/arrow-down";',
        'import House from "lucide-react-native/icons/house";',
        "import { type LucideIcon } from 'lucide-react-native';",
      ].join('\n'),
    );
    expect(step(from, "import { createLucideIcon } from 'lucide-react-native';")).toBe(
      'import createLucideIcon from "../../../node_modules/lucide-react-native/dist/esm/createLucideIcon.mjs";',
    );
  });
});
