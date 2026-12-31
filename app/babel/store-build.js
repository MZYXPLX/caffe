// A production build alone: writes the answer in place of each question about the build and of each
// switch in storeBuild.js. `getAppEnv() === 'prod' ? null : <PreviewLink />` becomes `'prod' === 'prod'
// ? …`, and the bundler then drops the half that can never run, so nothing that is switched off is left
// in a screen that stays. getAppEnv() reads the same APP_ENV when the app runs (app.config.ts).
const { SWITCHES } = require('../storeBuild');

/** What these answer in production. */
const CALLS = {
  getAppEnv: 'prod',
  firstVersionOn: true,
  useFirstVersion: true,
  inExpoGo: false,
};
/** The files all of them come from, by the end of the import. */
const HOME = /(?:^|\/)(?:appEnv|expoGo|firstVersion|leaderboardShown|phoneCodes)$/;

/** @returns {import('@babel/core').PluginObj} */
module.exports = ({ types: t }) => ({
  name: 'store-build',
  visitor: {
    Program(program) {
      for (const statement of program.get('body')) {
        if (!statement.isImportDeclaration() || !HOME.test(statement.node.source.value)) continue;
        for (const specifier of statement.get('specifiers')) {
          if (!specifier.isImportSpecifier()) continue;
          const name = specifier.node.imported.name;
          if (!(name in CALLS) && !(name in SWITCHES)) continue;
          for (const use of program.scope.getBinding(specifier.node.local.name).referencePaths) {
            if (!use.isIdentifier() || use.parentPath.isExportSpecifier()) continue;
            if (name in SWITCHES) use.replaceWith(t.valueToNode(SWITCHES[name]));
            else if (use.parentPath.isCallExpression({ callee: use.node })) {
              use.parentPath.replaceWith(t.valueToNode(CALLS[name]));
            }
          }
        }
      }
    },
  },
});
