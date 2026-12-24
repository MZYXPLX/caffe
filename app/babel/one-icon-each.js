// `import { ArrowDown } from 'lucide-react-native'` brings the package's whole set of over 2,000
// icons into the app, and runs every one of them at the start: the bundler does not leave out what
// nobody uses. This turns each name into an import of its own file, so only the icons on our screens
// are in the app. Write the import as always. The package's own list says which file a name is in; a
// name that is no icon (a type, LucideProvider) stays as it was written.
const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react-native';

/** The file of each icon name, as the package's own index lists them. */
function readIcons() {
  const index = path.join(path.dirname(require.resolve(PACKAGE)), '..', 'esm', `${PACKAGE}.mjs`);
  const files = new Map();
  const lines = fs.readFileSync(index, 'utf8').matchAll(/export \{([^}]*)\} from '\.\/icons\/([^']+)\.mjs'/g);
  for (const [, names, file] of lines) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) files.set(name, file);
  }
  if (!files.size) throw new Error(`No icons found in ${index}: see app/babel/one-icon-each.js`);
  return files;
}

let icons;

/** @returns {import('@babel/core').PluginObj} */
module.exports = ({ types: t }) => ({
  name: 'one-icon-each',
  visitor: {
    // Before the preset takes types out and turns imports into something else.
    Program(program) {
      for (const statement of program.get('body')) {
        if (!statement.isImportDeclaration() || statement.node.source.value !== PACKAGE) continue;
        if (statement.node.importKind === 'type') continue;
        icons ??= readIcons();
        const kept = [];
        const own = [];
        for (const specifier of statement.node.specifiers) {
          const name = t.isImportSpecifier(specifier) ? specifier.imported.name : undefined;
          const file = specifier.importKind === 'type' ? undefined : icons.get(name);
          if (!file) {
            kept.push(specifier);
            continue;
          }
          own.push(
            t.importDeclaration(
              [t.importDefaultSpecifier(specifier.local)],
              t.stringLiteral(`${PACKAGE}/icons/${file}`),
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
