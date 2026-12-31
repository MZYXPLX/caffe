// What the three cameras that read a code share (the counter's, a friend's code, tickets at the door):
// whether the phone lets the app use the camera, and whether it started.
import { useCameraPermissions } from 'expo-camera';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** `ask`: the phone can still be asked. `refused`: for good, so the way on is its settings. */
export type CameraState = 'starting' | 'running' | 'failed' | 'ask' | 'refused';

/** `drawn`: boards open as if the phone had not been asked yet, or had refused for good. */
export function useCodeCamera(drawn: false | 'ask' | 'refused' = false) {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [off, setOff] = useState(drawn);
  const [failed, setFailed] = useState(false);

  // Back from the phone's settings: the permission may have changed there.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  let state: CameraState;
  if (off) state = off;
  else if (permission === null) state = 'starting';
  else if (permission.granted) state = failed ? 'failed' : 'running';
  else state = permission.canAskAgain ? 'ask' : 'refused';

  return {
    state,
    allow: () => {
      setOff(false);
      void requestPermission();
    },
    fail: () => setFailed(true),
    retry: () => setFailed(false),
  };
}
