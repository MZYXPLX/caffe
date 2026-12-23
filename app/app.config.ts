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

// Android package and iOS bundle id per environment, so all three can sit on one phone.
// prod is a PLACEHOLDER: D42 (production app id) is undecided. Do not upload a prod build to
// Google Play or the App Store with this id; the id is permanent once uploaded.
const APP_IDS: Record<AppEnv, string> = {
  dev: 'com.caffeapp.dev',
  staging: 'com.caffeapp.staging',
  prod: 'com.caffeapp',
};

const APP_ID = APP_IDS[appEnv];

// EAS project on the owner's Expo account. Not a secret.
const EAS_PROJECT_ID = 'fedb606a-eb6a-480b-a343-263047b62a05';

// Same value as `bg` in src/theme/colors.ts. Native config cannot import the theme module.
const BG = '#090C10';

const CAMERA_TEXT = 'Commotion uses the camera to scan check-in codes in staff mode.';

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
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      backgroundColor: BG,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    blockedPermissions: [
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
    ],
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
    // Session and check-in secret live in the OS keystore. Keeps them out of Android backups.
    'expo-secure-store',
    // Staff mode scans check-in codes. No microphone: the app records nothing.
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
        image: './assets/splash-icon.png',
        imageWidth: 200,
      },
    ],
    // Location only while the app is open, to put the nearest cafés first. Never in the
    // background, and no motion or precise-location prompts.
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Commotion uses your location while the app is open to show the nearest cafés first.',
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        locationFullAccuracyPermission: false,
        motionUsagePermission: false,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    // A profile photo (7.x) and a community's photos (13.2), picked from the photo library. The
    // camera text matches expo-camera's, as both set the same iOS key; no microphone.
    [
      'expo-image-picker',
      {
        photosPermission:
          'Commotion uses your photos when you choose a profile photo or add photos to a community.',
        cameraPermission: CAMERA_TEXT,
        microphonePermission: false,
      },
    ],
    // Notifications shown on the phone itself and the permission question (18.3). No push
    // service yet: without remote notifications iOS gets no push entitlement.
    [
      'expo-notifications',
      {
        // Android shows this in the status bar: white on clear, tinted burgundy in the tray.
        icon: './assets/notification-icon.png',
        color: '#962D4F',
        enableRemoteNotifications: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv,
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
});
