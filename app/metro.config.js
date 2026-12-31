// The bundler, as Expo sets it up. A production build also leaves out what storeBuild.js lists.
/* global __dirname */
const { getDefaultConfig } = require('expo/metro-config');
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');

const config = getDefaultConfig(__dirname);

if (process.env.APP_ENV === 'prod') {
  const { LEFT_OUT, STAND_INS, SWITCHES } = require('./storeBuild');

  // The bundler never sees these files, so the router finds no such screen. Paths come both whole and
  // from the app folder, with either slash.
  const pattern = (file) =>
    file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('/', '[\\\\/]') +
    (file.endsWith('/') ? '' : '$');
  const { blockList = [] } = config.resolver;
  config.resolver.blockList = [
    ...[blockList].flat(),
    new RegExp(`(?:^|[\\\\/])(?:${LEFT_OUT.map(pattern).join('|')})`),
  ];

  // A screen that stays asks for the file it knows, and is given the one that stands in for it.
  const nameOf = (file) => file.replace(/\.[jt]sx?$/, '').replace(/[\\/]index$/, '');
  const standIns = new Map(
    Object.entries(STAND_INS).map(([file, standIn]) => [
      nameOf(path.join(__dirname, file)),
      path.join(__dirname, standIn),
    ]),
  );
  const { resolveRequest } = config.resolver;
  config.resolver.resolveRequest = (context, name, platform) => {
    if (name.startsWith('.')) {
      const asked = path.resolve(path.dirname(context.originModulePath), name);
      const filePath = standIns.get(nameOf(asked));
      if (filePath) return { type: 'sourceFile', filePath };
    }
    return (resolveRequest ?? context.resolveRequest)(context, name, platform);
  };

  // What babel/store-build.js writes into a file depends on more than that file, which is all the
  // bundler's cache looks at.
  const made = createHash('sha1')
    .update(JSON.stringify(SWITCHES))
    .update(fs.readFileSync(path.join(__dirname, 'babel/store-build.js')))
    .digest('hex');
  config.cacheVersion = `${config.cacheVersion ?? ''} store ${made}`;
}

module.exports = config;
