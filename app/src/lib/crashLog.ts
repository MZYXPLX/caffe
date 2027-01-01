// Dev and staging only: the last JavaScript error that closed the app, kept on the phone so the
// next launch can show it (there is no crash reporting until M13). A native crash leaves nothing
// here, which says something too.
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';

import { getAppEnv } from './appEnv';
import { dateNow } from './serverClock';

export type CrashRecord = {
  message: string;
  /** The top of the stack, trimmed to fit. */
  stack: string;
  /** ISO time. */
  at: string;
  /** The screen it happened on, for example "/explore". */
  route: string;
  /** The update that was running, or "built-in code". */
  update: string;
  /** Fatal: the app closed. Not fatal: a screen error the app caught. */
  fatal: boolean;
};

const KEY = 'caffe.lastCrash';
const STACK_MAX = 1400;
const MESSAGE_MAX = 300;

let route = '/';
/** Kept current by the root layout, so a crash knows where it happened. */
export function setCrashRoute(path: string) {
  route = path;
}

const enabled = () => getAppEnv() !== 'prod';

/** Saves an error at once: the app may close straight after. */
export function recordCrash(error: unknown, fatal: boolean) {
  if (!enabled()) return;
  const caught = error instanceof Error ? error : new Error(String(error));
  const record: CrashRecord = {
    message: `${caught.name}: ${caught.message}`.slice(0, MESSAGE_MAX),
    stack: (caught.stack ?? '').split('\n').slice(0, 24).join('\n').slice(0, STACK_MAX),
    at: dateNow().toISOString(),
    route,
    update: Updates.updateId ?? 'built-in code',
    fatal,
  };
  try {
    SecureStore.setItem(KEY, JSON.stringify(record));
  } catch {
    // Nothing more can be done while the app is closing.
  }
}

export function lastCrash(): CrashRecord | null {
  if (!enabled()) return null;
  try {
    const saved = SecureStore.getItem(KEY);
    return saved ? (JSON.parse(saved) as CrashRecord) : null;
  } catch {
    return null;
  }
}

export function forgetCrash() {
  try {
    SecureStore.deleteItemAsync(KEY).catch(() => {});
  } catch {
    // Already gone.
  }
}

/** The record as plain text, to send to the team. */
export function crashText(record: CrashRecord): string {
  return [
    record.fatal ? 'The app closed with an error.' : 'A screen hit an error.',
    record.message,
    `Time: ${record.at}`,
    `Screen: ${record.route}`,
    `Update: ${record.update}`,
    '',
    record.stack,
  ].join('\n');
}

type ErrorHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsShape = {
  getGlobalHandler: () => ErrorHandler;
  setGlobalHandler: (handler: ErrorHandler) => void;
};

/** Marks the handler below, so a second install (a fast refresh) does not wrap it twice. */
const OURS = '__caffeCrashCatcher';

/** Saves a fatal JavaScript error, then lets React Native's own handler run as before. */
export function installCrashCatcher() {
  if (!enabled()) return;
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsShape }).ErrorUtils;
  if (!errorUtils) return;
  const previous = errorUtils.getGlobalHandler();
  if ((previous as { [OURS]?: true })[OURS]) return;
  const handler: ErrorHandler & { [OURS]?: true } = (error, isFatal) => {
    if (isFatal) recordCrash(error, true);
    previous(error, isFatal);
  };
  handler[OURS] = true;
  errorUtils.setGlobalHandler(handler);
}
