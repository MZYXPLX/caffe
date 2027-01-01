// What the app in the stores leaves out. Apple forbids screens that are in an app and asleep
// (guidelines 2.3.1 and 2.5.19), so in a production build (APP_ENV=prod) these files are not only
// closed, they are not there: metro.config.js keeps them away from the bundler, and babel/store-build.js
// takes the switches out of the screens that stay. The code itself stays in the repository, and dev and
// staging builds have all of it. A link to a screen that is not there goes the way of every address the
// app does not know, +not-found, which leads to Explore.
//
// Something is missing by mistake? The build stops by itself: a file that stays and asks for one that is
// left out has nothing to find. __tests__/store-build.test.ts keeps this list true, and
// scripts/check-store-bundle.mjs reads the finished bundle (App CI).
/* global __dirname */
const fs = require('fs');
const path = require('path');

const PHONES = ['android', 'ios'];

/**
 * A switch as a production build has it. Its own file stays the only place to turn it: the words after
 * the = are read there and worked out for production. On if it is on for either phone.
 */
function switchIn(file, name) {
  const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const [, value] = text.match(new RegExp(`export const ${name}: boolean =\\s*([^;]+);`)) ?? [];
  if (!value) throw new Error(`${file} has no ${name} to read: see app/storeBuild.js`);
  return PHONES.some(
    (OS) =>
      new Function('getAppEnv', 'Platform', `return (${value})`)(() => 'prod', { OS }) === true,
  );
}

const SWITCHES = {
  LEADERBOARD_SHOWN: switchIn('src/lib/leaderboardShown.ts', 'LEADERBOARD_SHOWN'),
  PHONE_CODES: switchIn('src/lib/phoneCodes.ts', 'PHONE_CODES'),
  PUSHES_WORK: switchIn('src/lib/firstVersion.ts', 'PUSHES_WORK'),
};

const NOTHING = 'src/storeBuild/nothing.tsx';

/**
 * `files`: a file, or a folder with everything in it. `standIns`: what a screen that stays finds
 * instead of a file that is left out.
 */
const PARTS = [
  {
    why: 'For the people who build the app: the preview page, the gallery and the invented world.',
    on: false,
    files: [
      'src/app/preview.tsx',
      'src/app/gallery.tsx',
      'src/app/not-built.tsx',
      'src/components/gallery/',
      'src/components/payments/PaymentControls.tsx',
      'src/components/tickets/DoorControls.tsx',
      'src/components/verify/VerificationControls.tsx',
      'src/data/invented/',
      'src/data/sim/',
    ],
    standIns: {
      'src/data/sim/index.ts': 'src/storeBuild/sim.ts',
      'src/components/CrashReport.tsx': NOTHING,
      'src/components/EnvStatus.tsx': NOTHING,
      'src/components/PreviewBar.tsx': NOTHING,
      'src/components/SimBanner.tsx': NOTHING,
      'src/components/UpdateNotice.tsx': NOTHING,
      // What stands in for a camera where a phone has none to give: the web, and the invented world.
      'src/components/staff/SimulatedScan.tsx': NOTHING,
      'src/components/verify/camera/SimFace.tsx': NOTHING,
      'src/components/verify/camera/SimulatedCamera.tsx': NOTHING,
      'src/components/verify/VideoReport.tsx': NOTHING,
    },
  },
  {
    why: 'Expo Go opens the test build on an iPhone while there is no build of ours for one.',
    on: false,
    files: [],
    standIns: {
      'src/components/ExpoGoNotes.tsx': NOTHING,
      'src/lib/expoGo.ts': NOTHING,
    },
  },
  {
    why: "The router's own list of every screen, which it adds to an app by itself.",
    on: false,
    files: [],
    standIns: { 'node_modules/expo-router/build/views/Sitemap.js': NOTHING },
  },
  {
    why: 'The leaderboard, challenges, seasons and XP wait until after the launch (LEADERBOARD_SHOWN).',
    on: SWITCHES.LEADERBOARD_SHOWN,
    files: [
      'src/app/(tabs)/leaderboard/',
      'src/app/leaderboard/',
      'src/components/outlines/season.tsx',
      'src/components/season/',
    ],
    standIns: {
      'src/components/home/ChallengeSection.tsx': NOTHING,
      'src/components/home/SeasonSection.tsx': NOTHING,
      'src/components/season/SeasonResultOpener.tsx': NOTHING,
      'src/components/ui/ChallengeCard.tsx': NOTHING,
      'src/components/ui/LeaderboardRow.tsx': NOTHING,
      'src/components/ui/LeaderboardSwitch.tsx': NOTHING,
    },
  },
  {
    why: 'Signing in with a phone number is switched off (PHONE_CODES), and so is adding a customer by one.',
    on: SWITCHES.PHONE_CODES,
    files: [
      'src/app/sign-in/phone.tsx',
      'src/app/sign-in/code.tsx',
      'src/app/sign-in/landing.tsx',
      'src/app/sign-in/welcome.tsx',
      'src/app/profile/delete/code.tsx',
    ],
    standIns: { 'src/components/staff/AddCustomer.tsx': NOTHING },
  },
  {
    why: 'Pushes do not reach a phone yet (PUSHES_WORK), so nothing asks about notifications.',
    on: SWITCHES.PUSHES_WORK,
    files: ['src/app/ask-notifications.tsx'],
    standIns: {},
  },
  {
    // With a number: true here, 'profile/help' in ROOT_SCREENS (lib/firstVersion.ts), and the rows
    // that lead to it.
    why: 'Help is answered on WhatsApp, and there is no number yet.',
    on: false,
    files: ['src/app/profile/help.tsx'],
    standIns: {},
  },
];

const leftOut = PARTS.filter((part) => !part.on);
const STAND_INS = Object.assign({}, ...leftOut.map((part) => part.standIns));
const LEFT_OUT = leftOut.flatMap((part) => [...part.files, ...Object.keys(part.standIns)]);

/** Whether a production build leaves this file out. `file` is seen from the app folder. */
const isLeftOut = (file) => {
  const name = file.split(path.sep).join('/');
  return LEFT_OUT.some((one) => (one.endsWith('/') ? name.startsWith(one) : name === one));
};

module.exports = { PARTS, LEFT_OUT, STAND_INS, SWITCHES, isLeftOut };
