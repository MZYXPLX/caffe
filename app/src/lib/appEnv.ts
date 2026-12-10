import Constants from 'expo-constants';

export type AppEnv = 'dev' | 'staging' | 'prod';

// Set by app.config.ts from APP_ENV at build time. Anything unexpected is treated as prod,
// so a misconfigured build never shows developer-only text to customers.
export function getAppEnv(): AppEnv {
  const value: unknown = Constants.expoConfig?.extra?.appEnv;
  return value === 'dev' || value === 'staging' ? value : 'prod';
}
