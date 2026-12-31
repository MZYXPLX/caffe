// Expo's own set-up, plus two steps of ours. Tests leave ours out: they need no small bundle, and
// package.json points them at the icon package's other form.
module.exports = (api) => {
  api.cache.using(() => process.env.APP_ENV);
  if (api.env('test')) return { presets: ['babel-preset-expo'], plugins: [] };
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      './babel/one-icon-each',
      // The app in the stores: storeBuild.js.
      ...(process.env.APP_ENV === 'prod' ? ['./babel/store-build'] : []),
    ],
  };
};
