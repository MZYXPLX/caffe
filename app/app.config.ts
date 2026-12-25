import fs from 'node:fs';
import path from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

type AppEnv = 'dev' | 'staging' | 'prod';

const APP_ENVS: readonly AppEnv[] = ['dev', 'staging', 'prod'];

function readAppEnv(): AppEnv {
  const value = process.env.APP_ENV ?? 'dev';
  if (!APP_ENVS.includes(value as AppEnv)) {
    throw new Error(`APP_ENV must be one of ${APP_ENVS.join(', ')}, got "${value}"`);
  }
  return value as AppEnv;
}

const appEnv = readAppEnv();

const NAMES: Record<AppEnv, string> = {
  dev: 'Commotion dev',
  staging: 'Commotion staging',
  prod: 'Commotion',
};

// Android package and iOS bundle id per environment, so all three can sit on one phone. The prod
// id is permanent once a build is uploaded to Google Play or the App Store.
const APP_IDS: Record<AppEnv, string> = {
  dev: 'app.thecommotion.dev',
  staging: 'app.thecommotion.staging',
  prod: 'app.thecommotion',
};

const APP_ID = APP_IDS[appEnv];

// EAS project on the owner's Expo account. Not a secret.
const EAS_PROJECT_ID = 'fedb606a-eb6a-480b-a343-263047b62a05';

// Google sign-in: the client ids the owner makes in Google Cloud. Public labels, not secrets. The
// iPhone one is also written into the native app, so a change needs a new build.
const GOOGLE_WEB_CLIENT_ID =
  '390362680810-ncl9sg6vq06siv4g7kqhdunac41ja3pf.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_IDS: Record<AppEnv, string> = {
  dev: '',
  staging: '390362680810-7lvhadi2m832000i46oeqj6e8ngbo6bd.apps.googleusercontent.com',
  prod: '390362680810-20lnpd5kklnba1j9ncfl9fgpncpoo5p1.apps.googleusercontent.com',
};
const googleIosClientId = GOOGLE_IOS_CLIENT_IDS[appEnv];
// 123-abc.apps.googleusercontent.com becomes com.googleusercontent.apps.123-abc.
const googleIosUrlScheme = `com.googleusercontent.apps.${
  googleIosClientId.replace(/\.apps\.googleusercontent\.com$/, '') || 'not-set'
}`;

// Android pushes need Firebase's google-services.json. The repository is public, so the file is not
// in it: EAS hands it over as the file variable GOOGLE_SERVICES_JSON, and it is put here, where git
// ignores it. It is left out of the fingerprint (fingerprint.config.js), so nobody needs it to
// publish an update. Without it, or without this app id in it, the app builds but takes no pushes.
const GOOGLE_SERVICES_FILE = 'google-services.json';

function hasGoogleServices(): boolean {
  const file = path.join(__dirname, GOOGLE_SERVICES_FILE);
  const given = process.env.GOOGLE_SERVICES_JSON;
  if (given && fs.existsSync(given) && path.resolve(given) !== file) fs.copyFileSync(given, file);
  if (!fs.existsSync(file)) return false;
  const { client = [] } = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    client?: { client_info?: { android_client_info?: { package_name?: string } } }[];
  };
  return client.some((c) => c.client_info?.android_client_info?.package_name === APP_ID);
}

const googleServices = hasGoogleServices();

// Crash reports to the team through Sentry: the project's address, which Sentry calls the DSN. A
// public label, not a secret. While it is empty nothing starts and nothing is sent. It is left out
// of the fingerprint (fingerprint.config.js), so a preview update can switch the reports on in the
// installed app (docs/contracts/native.md, "Crash reports").
const SENTRY_DSN = '';

// EAS sets EAS_BUILD on its build machines. A staging or prod build without Google's client ids would
// have to be made and installed again before anyone can sign in, so it stops at its first step.
if (process.env.EAS_BUILD === 'true' && !googleServices) {
  console.warn(`No google-services.json with ${APP_ID} in it: this build takes no Android pushes.`);
}
if (process.env.EAS_BUILD === 'true' && appEnv !== 'dev') {
  const missing = [
    !GOOGLE_WEB_CLIENT_ID && 'GOOGLE_WEB_CLIENT_ID in app.config.ts',
    !googleIosClientId && `GOOGLE_IOS_CLIENT_IDS.${appEnv} in app.config.ts`,
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(
      `Not ready to build: ${missing.join('; ')}. See docs/PREVIEWS.md, "Before a build".`,
    );
  }
}

// Web links that open the app: a one-time card, a friend code, a community's invite, a one-time team
// link, and /go/ as the spare for later kinds, since a new path needs a new build. Everything else on
// the site, /get included, stays in the browser. iPhones read the same list from the site itself
// (docs/contracts/native.md).
const LINK_DOMAIN = 'thecommotion.app';
const LINK_PATHS = ['/c/', '/f/', '/i/', '/l/', '/go/'];

// Same values as `bg` and `action` in src/theme/colors.ts. Native config cannot import the theme.
const BG = '#090C10';
const ACTION = '#962D4F';

// The sentences iPhones show when the app asks. Apple wants every use named (rule 5.1.1). Each
// native package sets the same keys, so the wording is kept in one place. iPhones have no sentence
// for notifications: the app's own screen explains those first.
const CAMERA_TEXT =
  'Commotion uses the camera to scan codes, take photos for your profile or a chat, and record your verification video.';
const PHOTOS_TEXT =
  'Commotion opens your photos so you can choose one for your profile, a community, a chat or proof of a payment.';

// Android permissions that packages bring along and no feature needs. What stays, and why, is in
// docs/contracts/native.md, "Permissions on Android".
const UNUSED_PERMISSIONS = [
  // expo-brightness asks for this to change the phone's own brightness setting. The app only
  // brightens its own window while a code shows, which needs no permission.
  'android.permission.WRITE_SETTINGS',
  // expo-image-picker asks for storage. Android's photo picker hands over the chosen photo
  // without it, so the app never reads the phone's files.
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  // expo-secure-store: only for values behind a fingerprint or face, which the app has none of.
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  // expo-network: being online or not needs ACCESS_NETWORK_STATE only.
  'android.permission.ACCESS_WIFI_STATE',
  // expo-notifications: to set reminders made on the phone again after a restart. Every push of
  // ours comes from the server.
  'android.permission.RECEIVE_BOOT_COMPLETED',
  // Drawing over other apps: the developer menu uses it, so a development build keeps it.
  ...(appEnv === 'dev' ? [] : ['android.permission.SYSTEM_ALERT_WINDOW']),
];

// Apple's list of system calls that need a stated reason. The packages carry their own lists, which
// Apple does not read once they are compiled into the app, so theirs are repeated here. What the app
// collects about people is answered in App Store Connect, not here.
const PRIVACY_MANIFEST = {
  NSPrivacyTracking: false,
  NSPrivacyAccessedAPITypes: [
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
      NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
    },
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
      NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'],
    },
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
      NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
    },
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
      NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
    },
  ],
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: NAMES[appEnv],
  slug: 'caffe',
  owner: 'mzyxplx',
  scheme: 'caffe',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: BG,
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: false,
    usesAppleSignIn: true,
    associatedDomains: [`applinks:${LINK_DOMAIN}`],
    // Only HTTPS and the check-in code's standard hashing, which Apple exempts.
    config: { usesNonExemptEncryption: false },
    privacyManifests: PRIVACY_MANIFEST,
  },
  android: {
    package: APP_ID,
    ...(googleServices ? { googleServicesFile: `./${GOOGLE_SERVICES_FILE}` } : {}),
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        category: ['BROWSABLE', 'DEFAULT'],
        data: LINK_PATHS.map((pathPrefix) => ({ scheme: 'https', host: LINK_DOMAIN, pathPrefix })),
      },
    ],
    adaptiveIcon: {
      backgroundColor: BG,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    blockedPermissions: UNUSED_PERMISSIONS,
  },
  web: {
    favicon: './assets/favicon.png',
  },
  // Over-the-air updates for the preview build (D52). The runtime version is a fingerprint of
  // everything native, so an update can only reach a build with the same native code.
  runtimeVersion: {
    policy: 'fingerprint',
  },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    // Nothing ships to production: a prod build never asks for updates.
    enabled: appEnv !== 'prod',
  },
  plugins: [
    'expo-router',
    'expo-font',
    // Android's memory checker closes the app at its start now and then: the file says why.
    './plugins/without-gwp-asan',
    // Session and check-in secret live in the OS keystore. Keeps them out of Android backups. The
    // app never asks for a face or fingerprint.
    ['expo-secure-store', { faceIDPermission: false }],
    // Staff mode scans check-in codes with this. The verification video uses
    // react-native-vision-camera, which has no plugin and shares this camera permission. No
    // microphone: the video has no sound.
    [
      'expo-camera',
      {
        cameraPermission: CAMERA_TEXT,
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: BG,
        // The centred logo of the opening screen (6.17), its name two thirds of the screen wide.
        image: './assets/splash-icon.png',
        imageWidth: 349,
        // Android 12 and later show a round piece of it, 192 across: the icon alone, from
        // design/logo/mark-white.svg, as large as in the logo above.
        android: {
          image: './assets/splash-android.png',
          imageWidth: 192,
        },
      },
    ],
    // Location only while the app is open, to put the nearest cafés first and to offer Check in at
    // the café (150 m). Never in the background, and no motion or precise-location prompts.
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Commotion uses your location while the app is open to show the nearest cafés first and to offer check-in when you are at a café.',
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        locationFullAccuracyPermission: false,
        motionUsagePermission: false,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    // Photos picked from the photo library: profile, communities, chat, proof of payment.
    [
      'expo-image-picker',
      {
        photosPermission: PHOTOS_TEXT,
        cameraPermission: CAMERA_TEXT,
        microphonePermission: false,
      },
    ],
    // Pushes on both platforms: the iPhone push entitlement here, Firebase on Android through
    // google-services.json above. The icon and its colour are Android's (an iPhone shows the app's
    // own icon): the free seat mark in white, on the action colour. A push that names no
    // channel goes to `events`; the app makes the channels (docs/contracts/pushes.md).
    [
      'expo-notifications',
      {
        icon: './assets/notification-icon.png',
        color: ACTION,
        defaultChannel: 'events',
        enableRemoteNotifications: true,
      },
    ],
    // Sign in with Apple: a native sheet on iPhone. On Android it is a web page, opened with
    // expo-web-browser.
    'expo-apple-authentication',
    'expo-web-browser',
    // Sign in with Google: Credential Manager on Android, Google's own sheet on iPhone.
    ['react-native-nitro-google-signin', { iosUrlScheme: googleIosUrlScheme }],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv,
    google: { webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: googleIosClientId },
    sentryDsn: SENTRY_DSN,
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
});
