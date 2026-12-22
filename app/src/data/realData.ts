// "Real data" on the preview page (A1): a dev or staging build reads the test server instead of
// the simulated world, and signs in there too. Remembered across restarts. A production build
// always reads the server and never looks at this.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'caffe.preview.realData';

let cached: boolean | null = null;

function readStored(): string | null {
  try {
    if (Platform.OS === 'web') {
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    }
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

/** Whether this dev or staging build reads the test server. Read once, then kept. */
export function realDataOn(): boolean {
  if (cached === null) cached = readStored() === 'on';
  return cached;
}

/** Remembers the choice. The app reloads after it, so sign-in and every screen start afresh. */
export function setRealData(on: boolean): void {
  const value = on ? 'on' : 'off';
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, value);
    } else {
      SecureStore.setItem(KEY, value);
    }
  } finally {
    cached = on;
  }
}

/** Tests: forget the kept answer, so the next read asks the store again. */
export function forgetRealDataForTests(): void {
  cached = null;
}
