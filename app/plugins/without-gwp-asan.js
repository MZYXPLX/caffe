// Turns Android's memory checker, GWP-ASan, off in our app (android:gwpAsanMode="never").
//
// From Android 14 on, the phone switches the checker on by itself in about 1 of 128 starts of an app
// that does not say otherwise. For some of the memory the app then gives back, the checker notes the
// calls that led there, and it cannot follow them on the stack of its own that Hermes compiles
// JavaScript on: it reads past its own memory and the app closes about two seconds after its start.
// Nothing is wrong with the app's memory. Known at Hermes as github.com/meta/hermes/issues/2225,
// open on 24 Dec 2026, seen on Intel and AMD processors (emulators) and not on a phone's.
//
// It can go when that issue is closed and React Native ships a Hermes with the fix.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:gwpAsanMode'] = 'never';
    return mod;
  });
