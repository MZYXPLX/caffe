// Expo's own set-up, plus one step of ours. Tests leave ours out: they need no small bundle, and
// package.json points them at the icon package's other form.
module.exports = (api) => ({
  presets: ['babel-preset-expo'],
  plugins: api.env('test') ? [] : ['./babel/one-icon-each'],
});
