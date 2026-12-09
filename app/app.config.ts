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
  dev: 'Caffe dev',
  staging: 'Caffe staging',
  prod: 'Caffe',
};

// Placeholder identifier until the store accounts exist (M0b). Open item in the M0a pull request.
const APP_ID = 'com.caffe.dev';

// Same value as `bg` in src/theme/colors.ts. Native config cannot import the theme module.
const BG = '#090C10';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: NAMES[appEnv],
  slug: 'caffe',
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
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: ['expo-router'],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv,
  },
});
