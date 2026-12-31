// What the fingerprint of the native code leaves out (docs/PREVIEWS.md). Neither changes what an
// update can run on, so a build and an update match with and without them:
// - Firebase's file, which is only on EAS;
// - Sentry's address in app.config.ts, which only the JavaScript reads. Filling it in later must not
//   ask for a new build.
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  ignorePaths: ['google-services.json'],
  fileHookTransform(source, chunk) {
    if (source.type !== 'contents' || source.id !== 'expoConfig' || !chunk) return chunk;
    const config = JSON.parse(chunk.toString());
    delete config.extra?.sentryDsn;
    return JSON.stringify(config);
  },
};
