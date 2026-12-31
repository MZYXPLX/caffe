// How the person's verification stands. No key: it never shows from the copy a phone kept.
import { useCallback } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';
import type { MyVerification, VerificationSource } from './types/verification';
import { useData, type Loaded } from './useData';

export const verificationData = (): VerificationSource => dataSource().verification;

const TOPICS: Topic[] = ['account', 'verification'];

export function useVerification(): Loaded<MyVerification | null> {
  const load = useCallback(() => verificationData().mine(), []);
  return useData(load, TOPICS);
}
