// What the fingerprint of the native code leaves out (docs/PREVIEWS.md). Firebase's file is only on
// EAS and does not change what an update can run on, so builds with and without it match.
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  ignorePaths: ['google-services.json'],
};
