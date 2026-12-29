// Dev and staging only: the steps of the last verification video, in a small file on this phone. The
// camera and the player are native code, so when one of them closes the app no error reaches
// lib/crashLog.ts. A file that is still here at the next opening says how far that video came. It holds
// no picture, no name and no id, and is written at every step, because the app may close straight after.
import * as Updates from 'expo-updates';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { getAppEnv } from '../appEnv';

/** Null while no camera has been opened since the last end. */
let steps: string[] | null = null;
let startedAt = 0;
/** Something went wrong that the app lived through: worth a report too. */
let failed = false;

const ERROR_MAX = 200;
const kept = () => new File(Paths.document, 'verification-steps.txt');

function save(): void {
  try {
    kept().writeSync((steps ?? []).join('\n'));
  } catch {
    // Without it the video still works.
  }
}

/** Which phone this is and which code it runs, for whoever reads the report. */
function phoneWords(): string[] {
  const { Brand = '', Model = '' } = Platform.constants as { Brand?: string; Model?: string };
  const { Release = Platform.Version } = Platform.constants as { Release?: string };
  return [
    `Phone: ${[Brand, Model].filter(Boolean).join(' ') || 'not said'}, ${Platform.OS} ${Release}`,
    `Update: ${Updates.updateId ?? 'built-in code'}`,
    `Started: ${new Date(startedAt).toISOString()}`,
  ];
}

/** The camera opens: what was kept of the video before it goes. */
export function startTrace(): void {
  if (getAppEnv() === 'prod') return;
  startedAt = Date.now();
  failed = false;
  steps = phoneWords();
  save();
}

/** One step reached, in plain words and never with an address in them. */
export function trace(step: string): void {
  if (!steps) return;
  steps.push(`${((Date.now() - startedAt) / 1000).toFixed(1)} s  ${step}`);
  save();
}

export function traceFailure(step: string, error?: unknown): void {
  if (!steps) return;
  failed = true;
  const why = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  trace(why ? `${step}: ${why.replace(/\S*\/\S*/g, '[address]').slice(0, ERROR_MAX)}` : step);
}

/** The screen closes, or the video is sent. Only a failure stays for the next opening. */
export function endTrace(sent = false): void {
  if (!steps) return;
  if (failed && !sent) trace('Left the screen');
  else forgetTrace();
  steps = null;
}

/** What was kept of a video that never ended, as text for the team. Null when there is nothing. */
export function lastTrace(): string | null {
  if (getAppEnv() === 'prod' || steps) return null;
  try {
    const file = kept();
    return file.exists ? file.textSync() || null : null;
  } catch {
    return null;
  }
}

export function forgetTrace(): void {
  try {
    const file = kept();
    if (file.exists) file.delete();
  } catch {
    // The next video writes over it.
  }
}
