// Verification as the world begins: Ayesha was checked long ago; nobody else has started.
import { AYESHA } from '../../invented';
import type { SimVerification, VerificationPart } from '../types';

export const NOT_STARTED: SimVerification = {
  state: 'not_started',
  verified: false,
  saysWoman: null,
  declined: null,
  open: null,
  starts: [],
  sends: [],
  suspended: false,
};

export const seedVerification = (): VerificationPart => ({
  people: { [AYESHA.id]: { ...NOT_STARTED, state: 'approved', verified: true, saysWoman: true } },
  scene: 'well',
  counts: { seen: 0, started: 0, finished: 0, not_now: 0 },
  seq: 0,
});
