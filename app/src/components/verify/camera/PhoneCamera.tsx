// The phone's own front camera: a mirrored preview, a video without sound, and the faces in the
// picture, as three outputs of one camera. It drives the camera session itself, because the package's
// own <Camera> gives every output one mirror setting: on Android that would mirror the video too, and a
// reviewer would see left as right.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  CommonResolutions,
  NativePreviewView,
  VisionCamera,
  type CameraOutput,
  type CameraPreviewOutput,
  type CameraSession,
  type CameraVideoOutput,
  type ListenerSubscription,
  type Recorder,
} from 'react-native-vision-camera';

import type { Recording } from '../../../data/types/verification';
import {
  deleteRecording,
  newRecordingPath,
  recordingSize,
  recordingUri,
} from '../../../lib/verify/recordings';
import { startTrace, trace, traceFailure } from '../../../lib/verify/trace';
import { createFaceOutput } from './faceOutput';
import type { FaceCameraProps } from './types';

const IOS = Platform.OS === 'ios';

type Camera = { session: CameraSession; preview: CameraPreviewOutput; video: CameraVideoOutput };

/** For the test builds' report: it must never stop the camera. */
const sizeOf = (output: CameraOutput): string => {
  try {
    const size = output.currentResolution;
    return size ? `${size.width}x${size.height}` : 'not said';
  } catch {
    return 'not said';
  }
};

type Running = {
  recorder: Recorder;
  uri: string;
  startedAt: number;
  /** Set once this screen asks for the end: an end nobody asked for is an interruption. */
  asked: boolean;
  file: Promise<string>;
};

export default function PhoneCamera(props: FaceCameraProps) {
  const { active, ref } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const [camera, setCamera] = useState<Camera | null>(null);
  const running = useRef<Running | null>(null);

  useEffect(() => {
    let gone = false;
    let made: CameraSession | null = null;
    startTrace();
    trace('Camera opening');
    const stops: ListenerSubscription[] = [];
    const preview = VisionCamera.createPreviewOutput();
    const video = VisionCamera.createVideoOutput({
      targetResolution: CommonResolutions.VGA_16_9,
      // With sound on, an iPhone would close the app: it has no sentence for the microphone.
      enableAudio: false,
    });
    const configure = (session: CameraSession, faces: CameraOutput | null) =>
      session.configure([
        {
          input: 'front',
          outputs: [
            { output: preview, mirrorMode: 'auto' },
            { output: video, mirrorMode: 'off' },
            ...(faces ? [{ output: faces, mirrorMode: 'off' as const }] : []),
          ],
          constraints: [{ resolutionBias: video }],
        },
      ]);
    const open = async () => {
      const session = await VisionCamera.createCameraSession(false);
      if (gone) return session.dispose();
      made = session;
      stops.push(
        session.addOnErrorListener((error) => {
          traceFailure('The camera reported an error', error);
          latest.current.onStopped('failed');
        }),
        session.addOnInterruptionStartedListener(() => {
          trace('The camera was interrupted');
          latest.current.onStopped('interrupted');
        }),
      );
      try {
        const faces = createFaceOutput(
          (seen) => latest.current.onFaces(seen),
          () => latest.current.onBlind(),
        );
        await configure(session, faces);
        trace(`Camera open: preview ${sizeOf(preview)}, faces ${sizeOf(faces)}`);
      } catch (error) {
        // Some phones cannot film and read faces at once. Film, and ask for the turns on a timer.
        traceFailure('No filming and reading faces at once', error);
        await configure(session, null);
        trace(`Camera open without faces: preview ${sizeOf(preview)}`);
        latest.current.onBlind();
      }
      // Every browser plays H.264, so a reviewer always sees it. Android records it by itself.
      if (IOS) await video.setOutputSettings({ codec: 'h264' }).catch(() => {});
      if (!gone) setCamera({ session, preview, video });
    };
    open().catch((error: unknown) => {
      traceFailure('The camera did not open', error);
      if (!gone) latest.current.onStopped('failed');
    });
    return () => {
      gone = true;
      stops.forEach((stop) => stop.remove());
      const session = made;
      trace('Camera closing');
      session
        ?.stop()
        .then(() => session.configure([]))
        .then(() => trace('Camera closed'))
        .catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!camera) return;
    let gone = false;
    const { session } = camera;
    (active ? session.start() : session.stop()).then(
      () => {
        trace(active ? 'Camera running' : 'Camera paused');
        if (active && !gone) latest.current.onReady();
      },
      (error: unknown) => {
        traceFailure('The camera did not start', error);
        if (active && !gone) latest.current.onStopped('failed');
      },
    );
    return () => {
      gone = true;
    };
  }, [camera, active]);

  useImperativeHandle(ref, () => {
    const cancel = async () => {
      const now = running.current;
      running.current = null;
      if (!now) return;
      now.asked = true;
      await now.recorder.cancelRecording().catch(() => {});
      deleteRecording(now.uri);
    };
    return {
      async record({ seconds, bytes }) {
        await cancel();
        if (!camera) throw new Error('No camera yet');
        const path = newRecordingPath(IOS ? 'mov' : 'mp4');
        trace('Recording asked for');
        const recorder = await camera.video.createRecorder({
          filePath: path,
          maxDuration: seconds,
          maxFileSize: bytes,
        });
        const now: Running = {
          recorder,
          uri: recordingUri(path),
          startedAt: Date.now(),
          asked: false,
          file: Promise.resolve(path),
        };
        running.current = now;
        let started = Promise.resolve();
        now.file = new Promise<string>((resolve, reject) => {
          const ended = () => {
            if (now.asked || running.current !== now) return;
            running.current = null;
            deleteRecording(now.uri);
            latest.current.onStopped('interrupted');
          };
          started = recorder.startRecording(
            (file) => {
              ended();
              resolve(file);
            },
            (error) => {
              traceFailure('The recording broke', error);
              ended();
              reject(error);
            },
          );
        });
        // Whoever waits for the file hears of a failure; without anyone waiting it is not a crash.
        now.file.catch(() => {});
        await started;
        now.startedAt = Date.now();
        trace(`Recording started, video ${sizeOf(camera.video)}`);
      },
      async finish(): Promise<Recording> {
        const now = running.current;
        if (!now) throw new Error('Not recording');
        now.asked = true;
        const seconds = (Date.now() - now.startedAt) / 1000;
        trace('Recording ending');
        await now.recorder.stopRecording();
        const uri = recordingUri(await now.file);
        running.current = null;
        trace(`Recording ended: ${seconds.toFixed(1)} s, ${recordingSize(uri)}`);
        return { uri, seconds, type: IOS ? 'video/quicktime' : 'video/mp4' };
      },
      cancel,
    };
  }, [camera]);

  // Left half-way: nothing stays on the phone.
  useEffect(
    () => () => {
      const now = running.current;
      if (!now) return;
      now.asked = true;
      running.current = null;
      now.recorder
        .cancelRecording()
        .catch(() => {})
        .finally(() => deleteRecording(now.uri));
    },
    [],
  );

  return camera ? (
    <NativePreviewView
      previewOutput={camera.preview}
      resizeMode="cover"
      style={StyleSheet.absoluteFill}
    />
  ) : null;
}
