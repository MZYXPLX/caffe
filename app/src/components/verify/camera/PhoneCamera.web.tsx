// The web preview has only the simulated camera.
import { useEffect } from 'react';

import type { FaceCameraProps } from './types';

export default function PhoneCamera({ onStopped }: FaceCameraProps) {
  useEffect(() => onStopped('failed'), [onStopped]);
  return null;
}
