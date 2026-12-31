// Verification as the world begins: Ayesha, Hira and the communities' invented people were checked
// long ago; nobody else has started.
import { AYESHA, COMMUNITY_PEOPLE, HIRA } from '../../invented';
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

const checked = (saysWoman: boolean): SimVerification => ({
  ...NOT_STARTED,
  state: 'approved',
  verified: true,
  saysWoman,
});
const MEN = ['p:omar', 'p:saad', 'p:kamran', 'p:ali', 'p:danish', 'p:haris'];

export const seedVerification = (): VerificationPart => ({
  people: {
    [AYESHA.id]: checked(true),
    [HIRA.id]: checked(true),
    ...Object.fromEntries(
      Object.keys(COMMUNITY_PEOPLE).map((id) => [id, checked(!MEN.includes(id))]),
    ),
  },
  scene: 'well',
  counts: { seen: 0, started: 0, finished: 0, not_now: 0 },
  seq: 0,
});
