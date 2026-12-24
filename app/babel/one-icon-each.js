// `import { ArrowDown } from 'lucide-react-native'` brings the package's whole set of over 2,000
// icons into the app, and runs every one of them at the start: the bundler does not leave out what
// nobody uses. This turns each name into an import of its own file, so only the icons on our screens
// are in the app. Write the import as always. The package's own index says which file a name is in; a
// name that is not in it (a type) stays as it was written, and the TypeScript step takes it out.
// One value left on the package itself brings all of it back: __tests__/one-icon-each.test.ts looks
// at every file of the app for that.
/* global __dirname */
const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react-native';
const HOME = path.join(__dirname, '..', 'node_modules', PACKAGE, 'dist', 'esm');

/** The file of each name the package gives, and the name it has there, from the package's index. */
function readIndex() {
  const index = path.join(HOME, `${PACKAGE}.mjs`);
  const files = new Map();
  const lines = fs
    .readFileSync(index, 'utf8')
    .matchAll(/export \{([^}]*)\} from '\.\/([^']+)\.mjs'/g);
  for (const [, names, file] of lines) {
    for (const [, there, name] of names.matchAll(/(\w+)(?: as (\w+))?/g)) {
      files.set(name ?? there, { file, there });
    }
  }
  if (files.get('ArrowDown')?.file !== 'icons/arrow-down') {
    throw new Error(`${index} has a new form: see app/babel/one-icon-each.js`);
  }
  return files;
}

let index;

/** @returns {import('@babel/core').PluginObj} */
module.exports = ({ types: t }) => ({
  name: 'one-icon-each',
  visitor: {
    // Before the preset takes types out and turns imports into something else.
    Program(program, state) {
      /** An icon has a public path; the few helpers have none, so theirs is the way to the file. */
      const pathOf = (file) => {
        if (file.startsWith('icons/')) return `${PACKAGE}/${file}`;
        const from = path.relative(path.dirname(state.filename), path.join(HOME, `${file}.mjs`));
        return from.split(path.sep).join('/');
      };
      for (const statement of program.get('body')) {
        if (!statement.isImportDeclaration() || statement.node.source.value !== PACKAGE) continue;
        if (statement.node.importKind === 'type') continue;
        index ??= readIndex();
        const kept = [];
        const own = [];
        for (const specifier of statement.node.specifiers) {
          const name = t.isImportSpecifier(specifier) ? specifier.imported.name : undefined;
          const found = specifier.importKind === 'type' ? undefined : index.get(name);
          if (!found) {
            kept.push(specifier);
            continue;
          }
          const local = specifier.local;
          own.push(
            t.importDeclaration(
              [
                found.there === 'default'
                  ? t.importDefaultSpecifier(local)
                  : t.importSpecifier(local, t.identifier(found.there)),
              ],
              t.stringLiteral(pathOf(found.file)),
            ),
          );
        }
        if (!own.length) continue;
        if (kept.length) own.push(t.importDeclaration(kept, statement.node.source));
        statement.replaceWithMultiple(own);
      }
    },
  },
});
