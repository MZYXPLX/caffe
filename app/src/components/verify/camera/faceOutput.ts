// Reads the head's turn on iPhone, where the camera itself reports it. Android has its own file.
import { isScannedFace, VisionCamera, type CameraOutput } from 'react-native-vision-camera';

import type { FaceSeen } from '../../../lib/verify/turns';

export function createFaceOutput(
  onFaces: (faces: FaceSeen[]) => void,
  _onBlind: () => void,
): CameraOutput {
  const output = VisionCamera.createObjectOutput({ enabledObjectTypes: ['face'] });
  output.setOnObjectsScannedCallback((objects) =>
    onFaces(
      objects.filter(isScannedFace).map((face) => ({
        yaw: face.hasYawAngle ? face.yawAngle : null,
        size: face.boundingBox.width,
      })),
    ),
  );
  return output;
}
