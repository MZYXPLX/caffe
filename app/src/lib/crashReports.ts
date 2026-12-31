// Crash reports to the team, through Sentry (D21). The package is in the app, switched off: until
// Sentry's address is in app.config.ts its code is not even loaded. What a report may say is in
// crashStrip.ts; how to switch it on is in docs/contracts/native.md, "Crash reports".
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { getAppEnv } from './appEnv';
import { cleanBreadcrumb, cleanReport, NEVER_FROM_NATIVE, screenName } from './crashStrip';
import { inExpoGo } from './expoGo';

type Sentry = typeof import('@sentry/react-native');

/** Null while the reports are off. */
let sentry: Sentry | null = null;
let screen: string | null = null;

/** Sentry's address, or null where nothing may be sent. */
function address(): string | null {
  const dsn: unknown = Constants.expoConfig?.extra?.sentryDsn;
  if (typeof dsn !== 'string' || !dsn) return null;
  if (__DEV__ || Platform.OS === 'web' || getAppEnv() === 'dev' || inExpoGo()) return null;
  // The tap-through flows run a staging build without a real server.
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL?.startsWith('https://')) return null;
  return dsn;
}

/** The only parts of Sentry that run: what catches an error, and what makes its stack readable. */
const PARTS = [
  ...['ReactNativeErrorHandlers', 'NativeLinkedErrors', 'Dedupe', 'RewriteFrames', 'DebugMeta'],
  ...['Release', 'SdkInfo', 'EventOrigin', 'ReactNativeInfo', 'DeviceContext'],
];

/** Crashes and errors only. Everything else Sentry can record is named here and off. */
export const reportOptions = (dsn: string): Parameters<Sentry['init']>[0] => ({
  dsn,
  environment: getAppEnv(),
  integrations: (all) => all.filter((part) => PARTS.includes(part.name)),
  beforeSend: (event, hint) => {
    hint.attachments = [];
    return cleanReport(event);
  },
  beforeBreadcrumb: cleanBreadcrumb,
  ignoreErrors: NEVER_FROM_NATIVE,
  maxBreadcrumbs: 20,
  onReady: mark,
  // Who and where: no name, no internet address.
  sendDefaultPii: false,
  // No pictures and no logs.
  attachScreenshot: false,
  attachViewHierarchy: false,
  enableLogs: false,
  // No counting of visits, and no measuring of speed.
  enableAutoSessionTracking: false,
  sendClientReports: false,
  enableAutoPerformanceTracing: false,
  enableAppStartTracking: false,
  enableNativeFramesTracking: false,
  enableStallTracking: false,
  enableAppHangTracking: false,
  enableCaptureFailedRequests: false,
  // No notes by the Android and iPhone parts on taps, requests or the phone.
  enableAutoBreadcrumbTracking: false,
  enableNetworkBreadcrumbs: false,
  enableNetworkEventBreadcrumbs: false,
  enableActivityLifecycleBreadcrumbs: false,
  enableAppLifecycleBreadcrumbs: false,
  enableSystemEventBreadcrumbs: false,
  enableAppComponentBreadcrumbs: false,
  enableUserInteractionBreadcrumbs: false,
  // The app's own promises stay as they are.
  patchGlobalPromise: false,
  enableNativeNagger: false,
});

/** What the Android and iPhone parts put on a native crash, which cleanReport does not see. */
function mark() {
  // Without a user they put in a number they made up for this installation.
  sentry?.setUser({ id: 'not kept' });
  sentry?.setTag('update', Updates.updateId ?? 'built-in');
  if (screen) sentry?.setTag('screen', screen);
}

/** At the start of the app. Whatever goes wrong here, the app starts. */
export function startCrashReports(): void {
  const dsn = address();
  if (!dsn || sentry) return;
  try {
    // Loaded here and not at the top, so that it costs nothing while it is off.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('@sentry/react-native') as Sentry;
    loaded.init(reportOptions(dsn));
    sentry = loaded;
    mark();
  } catch {
    // The app matters more than its reports.
  }
}

/** Which screen is open, as the parts of its file's name (`useSegments`), never its address. */
export function setReportScreen(segments: readonly string[]): void {
  screen = screenName(segments);
  try {
    sentry?.setTag('screen', screen);
    sentry?.addBreadcrumb({ category: 'screen', message: screen });
  } catch {
    // As above.
  }
}

/** An error the app caught itself and carried on from. */
export function reportError(error: unknown): void {
  try {
    sentry?.captureException(error);
  } catch {
    // As above.
  }
}
