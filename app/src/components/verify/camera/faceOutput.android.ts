// Reads the head's turn on Android, with the model inside the app. This package is not in the iPhone
// app, so it is imported in this file only (docs/contracts/native.md).
import type { CameraOutput } from 'react-native-vision-camera';
import { createFaceDetectorOutput } from 'react-native-vision-camera-face-detector';

import type { FaceSeen } from '../../../lib/verify/turns';

/** One frame may fail. This many in a row, and the phone cannot do it. */
const FAILURES = 10;

// Not the package's hook: that makes a new output on every render, which starts the camera again.
export function createFaceOutput(
  onFaces: (faces: FaceSeen[]) => void,
  onBlind: () => void,
): CameraOutput {
  let failures = 0;
  return createFaceDetectorOutput({
    performanceMode: 'fast',
    cameraFacing: 'front',
    outputResolution: 'preview',
    onFacesDetected: (faces) => {
      failures = 0;
      onFaces(faces.map(({ yawAngle, bounds }) => ({ yaw: yawAngle, size: bounds.width })));
    },
    onError: () => {
      failures += 1;
      if (failures === FAILURES) onBlind();
    },
  });
}
