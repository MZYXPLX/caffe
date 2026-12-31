// The verification part: how each person stands with the check of a picture and a live video, and
// what the simulated camera does. Someone who is not here never started.
import type { CameraScene, Turn, VerificationState } from '../../types/verification';

export type SimVerification = {
  state: VerificationState;
  verified: boolean;
  saysWoman: boolean | null;
  declined: { text: string; note: string } | null;
  /** The turns waiting for a video, until this time. */
  open: { id: string; turns: Turn[]; until: number } | null;
  /** When they started and sent, for the limits. */
  starts: number[];
  sends: number[];
  suspended: boolean;
};

export type VerificationPart = {
  people: Record<string, SimVerification>;
  scene: CameraScene;
  /** How often each step was seen, as the server counts it. */
  counts: Record<'seen' | 'started' | 'finished' | 'not_now', number>;
  seq: number;
};
