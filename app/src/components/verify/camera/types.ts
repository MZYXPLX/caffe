// What the video step needs of a camera, whichever one films: the phone's own, or the simulated one.
import type { Ref } from 'react';

import type { CameraScene, Recording, Turn } from '../../../data/types/verification';
import type { FaceSeen } from '../../../lib/verify/turns';

export type FaceCameraRef = {
  /** Resolves once it is recording. */
  record(limits: { seconds: number; bytes: number }): Promise<void>;
  /** Stops, and gives the finished video. */
  finish(): Promise<Recording>;
  /** Stops and deletes what there is. Safe to call at any time. */
  cancel(): Promise<void>;
};

export type FaceCameraProps = {
  ref: Ref<FaceCameraRef>;
  /** Films only while true: off while the app is not in front. */
  active: boolean;
  /** The faces in the picture now, several times a second. */
  onFaces: (faces: FaceSeen[]) => void;
  /** This phone cannot read faces while it films: the turns go by the timer. */
  onBlind: () => void;
  onReady: () => void;
  /** It stopped by itself: something interrupted it, or there is no camera to use. */
  onStopped: (why: 'interrupted' | 'failed') => void;
  /** Only for the simulated face, which does as it is asked. */
  asked: Turn | null;
  scene: CameraScene;
};
