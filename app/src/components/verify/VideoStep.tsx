// The live video: the front camera in a frame, one turn after another, each seen by the phone before
// the next. The clock of a try starts on the server when Record is tapped, so its turns are asked for
// then, and an order is never used twice. Everything that can go wrong has words and a button.
import { ArrowLeft, ArrowRight, Lightbulb } from 'lucide-react-native';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import {
  verificationData,
  type CameraScene,
  type Recording,
  type VerificationTry,
} from '../../data';
import { getAppEnv } from '../../lib/appEnv';
import { cameraAllowed } from '../../lib/verify/cameraAllowed';
import { trace } from '../../lib/verify/trace';
import { failedText } from '../../lib/connection';
import { haptics } from '../../lib/haptics';
import {
  follow,
  HINT_WORDS,
  LEFT_SIGN,
  startFollow,
  TIMED_MS,
  TIMED_READER_MS,
  TURN_MS,
  TURN_WORDS,
  watchFace,
  type FaceSeen,
  type Follow,
} from '../../lib/verify/turns';
import { borderWidth, colors, radii, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Icon, Label, Text } from '../ui';
import { SimulatedCamera } from './camera/SimulatedCamera';
import type { FaceCameraRef } from './camera/types';
import { useTightScreen } from '../people/parts';
import { Bar, say, useScreenReader, useVideoHeight, VerifyScreen } from './parts';

// Loaded only when a phone films: the package needs native code that the web and tests do not have.
const PhoneCamera = lazy(() => import('./camera/PhoneCamera'));

const TICK_MS = 100;
/** With no word from the camera for this long, there is no face: an iPhone says nothing then. */
const FACE_GONE_MS = 800;
/** The last turn stays in the video a moment. */
const TAIL_MS = 400;

type Stopped = 'interrupted' | 'missed' | 'failed';
export type VideoPhase =
  | { at: 'asking' }
  | { at: 'refused' }
  | { at: 'ready'; error?: string }
  | { at: 'starting' }
  | { at: 'turning'; attempt: VerificationTry; timed: number | null }
  | { at: 'stopped'; why: Stopped };

const STOPPED: Record<Stopped, { title: string; body: string }> = {
  interrupted: {
    title: 'The recording stopped',
    body: 'A call or another app came in between. The unfinished video is deleted from this phone.',
  },
  missed: {
    title: 'The time ran out',
    body: 'We did not catch that turn. Try again with more light, or use the timer: it tells you when to turn, and our team checks the rest.',
  },
  failed: {
    title: 'The camera does not answer',
    body: 'Close other apps that use the camera, then try again.',
  },
};

export function VideoStep({
  scene,
  note,
  recordAtOnce,
  onBack,
  onRecorded,
  onBlocked,
}: {
  scene: CameraScene;
  /** Why a new video is needed, when the last one no longer counts. */
  note: string | null;
  /** Boards: records as soon as the camera runs. */
  recordAtOnce: boolean;
  onBack: () => void;
  onRecorded: (attempt: VerificationTry, video: Recording) => void;
  /** The server gives no turns now: too many tries, a request that waits, or a suspension. */
  onBlocked: () => void;
}) {
  const height = useVideoHeight();
  const tight = useTightScreen();
  const reader = useScreenReader();
  const camera = useRef<FaceCameraRef>(null);
  const [phase, setPhase] = useState<VideoPhase>({ at: 'asking' });
  const [front, setFront] = useState(AppState.currentState !== 'background');
  const [live, setLive] = useState(false);
  const [{ now, time }, setTick] = useState<{ now: Follow; time: number }>(() => ({
    now: startFollow(0),
    time: 0,
  }));
  const [angle, setAngle] = useState<number | null>(null);
  const seen = useRef<{ faces: FaceSeen[]; at: number }>({ faces: [], at: 0 });
  /** Whether the camera ever said anything about faces. */
  const reads = useRef(false);
  /** The turns go by the timer: the phone cannot read faces, or the person chose it. */
  const [byTimer, setByTimer] = useState(false);
  /** Taking the last frames: the end is on its way, and nothing else may stop it. */
  const ending = useRef(false);
  const phaseNow = useRef(phase);
  useEffect(() => {
    phaseNow.current = phase;
  }, [phase]);
  /** For steps that are read again after a wait: an answer can come before the screen is drawn. */
  const go = useCallback((next: VideoPhase) => {
    phaseNow.current = next;
    setPhase(next);
  }, []);

  const phone = scene === 'phone';
  const platform = phone ? (Platform.OS === 'android' ? 'android' : 'ios') : 'simulated';
  const leftSign = LEFT_SIGN[platform];

  const look = useCallback(
    async (ask: boolean) => {
      const allowed = await cameraAllowed(scene, ask);
      setPhase((was) =>
        was.at === 'asking' || was.at === 'refused' ? { at: allowed ? 'ready' : 'refused' } : was,
      );
    },
    [scene],
  );
  useEffect(() => {
    void Promise.resolve().then(() => look(true));
  }, [look]);

  const stop = useCallback(
    (why: Stopped) => {
      if (ending.current) return;
      void camera.current?.cancel();
      setLive(false);
      go({ at: 'stopped', why });
      say(STOPPED[why].title);
    },
    [go],
  );

  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => {
      setFront(state === 'active');
      const { at } = phaseNow.current;
      if (state === 'active') {
        if (at === 'refused') void look(false);
      } else if (at === 'turning' || at === 'starting') stop('interrupted');
    });
    return () => watch.remove();
  }, [look, stop]);

  // Nothing half-made stays behind.
  useEffect(() => {
    const filming = camera;
    return () => void filming.current?.cancel();
  }, []);

  const attempt = phase.at === 'turning' ? phase.attempt : null;
  const timed = phase.at === 'turning' ? phase.timed : null;
  const watching = phase.at === 'ready' || phase.at === 'starting';

  // The camera's eye on the face, ten times a second.
  useEffect(() => {
    if (!attempt && !watching) return;
    ending.current = false;
    let at = startFollow(Date.now());
    const timer = setInterval(() => {
      const time = Date.now();
      const faces = time - seen.current.at < FACE_GONE_MS ? seen.current.faces : [];
      const before = at;
      if (attempt) at = follow(at, faces, time, { turns: attempt.turns, leftSign, timed });
      else if (!byTimer && seen.current.at) at = watchFace(at, faces, time);
      // On the timer because the phone reads no faces: it has nothing to say about them.
      if (timed !== null && !reads.current) at = { ...at, hint: null };
      if (attempt || at.hint !== before.hint) setTick({ now: at, time });
      if (!attempt || at.state === 'going') {
        if (at.index !== before.index) {
          trace(`Turn ${at.index} of ${attempt?.turns.length ?? 0} done`);
          haptics.light();
        }
        return;
      }
      clearInterval(timer);
      trace(at.state === 'missed' ? 'A turn was missed' : 'Every turn done');
      if (at.state === 'missed') return stop('missed');
      haptics.success();
      ending.current = true;
      setTimeout(() => {
        const filming = camera.current;
        if (!filming) return;
        filming.finish().then(
          (video) => onRecorded(attempt, video),
          () => {
            ending.current = false;
            stop('failed');
          },
        );
      }, TAIL_MS);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [attempt, watching, timed, byTimer, leftSign, stop, onRecorded]);

  const record = async () => {
    go({ at: 'starting' });
    try {
      const given = await verificationData().start();
      if (phaseNow.current.at !== 'starting') return;
      if (!given.ok) return onBlocked();
      const { maxSeconds, maxBytes } = given.value.video;
      const filming = camera.current;
      if (!filming) return stop('failed');
      try {
        await filming.record({ seconds: maxSeconds, bytes: maxBytes });
      } catch {
        return stop('failed');
      }
      if (phaseNow.current.at !== 'starting') return;
      const began = Date.now();
      setTick({ now: startFollow(began), time: began });
      const lasts = reader ? TIMED_READER_MS : TIMED_MS;
      setPhase({ at: 'turning', attempt: given.value, timed: byTimer ? lasts : null });
    } catch {
      setPhase({ at: 'ready', error: failedText('Could not start. Try again.') });
    }
  };
  const first = useRef(recordAtOnce);
  useEffect(() => {
    if (!first.current || phase.at !== 'ready' || !live) return;
    first.current = false;
    void record();
  });
  const startAgain = async () => {
    await camera.current?.cancel();
    setPhase({ at: 'ready' });
  };

  const turn = attempt?.turns[now.index] ?? null;
  const words = turn ? TURN_WORDS[turn] : null;
  const hint = timed !== null && now.hint === 'otherWay' ? null : now.hint;
  const hintWords = hint ? HINT_WORDS[hint](turn ?? 'straight') : null;
  useEffect(() => {
    if (words) say(words);
  }, [words]);
  useEffect(() => {
    if (hintWords && reader) say(hintWords);
  }, [hintWords, reader]);

  if (phase.at === 'refused') {
    return (
      <VerifyScreen
        testID="verify-refused"
        title="The camera is off for Commotion"
        onBack={onBack}
        bottom={
          <>
            <Button
              label="Open phone settings"
              onPress={() => void Linking.openSettings()}
              testID="verify-settings"
            />
            <Button
              variant="secondary"
              label="Try again"
              onPress={() => void look(true)}
              testID="verify-look-again"
            />
          </>
        }
      >
        <Body>
          The video is made live in the app, so it needs the camera. Turn the camera on for
          Commotion in your phone&apos;s settings, then come back here.
        </Body>
      </VerifyScreen>
    );
  }
  if (phase.at === 'stopped') {
    const { title, body } = STOPPED[phase.why];
    return (
      <VerifyScreen
        testID={`verify-stopped-${phase.why}`}
        title={title}
        onBack={onBack}
        bottom={
          <>
            <Button label="Try again" onPress={() => void startAgain()} testID="verify-again" />
            {phase.why === 'missed' ? (
              <Button
                variant="secondary"
                label="Use the timer"
                onPress={() => {
                  setByTimer(true);
                  setPhase({ at: 'ready' });
                }}
                testID="verify-timer"
              />
            ) : null}
          </>
        }
      >
        <Body accessibilityLiveRegion="polite">{body}</Body>
      </VerifyScreen>
    );
  }

  const Camera = phone ? PhoneCamera : SimulatedCamera;
  // What is wrong now. On a low phone with large text it comes before the time, or it stands under the button.
  const told = hintWords ? (
    <View style={styles.hint} testID="verify-hint">
      <Icon icon={Lightbulb} size="small" color="caution" />
      <Text style={styles.flex}>{hintWords}</Text>
    </View>
  ) : null;
  const lasted = turn ? Math.max(0, time - now.since) : 0;
  const limit = timed ?? TURN_MS;
  const secondsLeft = Math.max(0, Math.ceil((limit - lasted) / 1000));
  return (
    <VerifyScreen
      testID="verify-video"
      title={words ?? 'Record your video'}
      onBack={onBack}
      close
      bottom={
        turn || phase.at === 'starting' ? (
          <Button
            variant="secondary"
            label={turn ? 'Start again' : 'Getting ready'}
            disabled={!turn}
            onPress={() => void startAgain()}
            testID="verify-restart"
          />
        ) : (
          <>
            {phase.at === 'ready' && phase.error ? <ErrorLine text={phase.error} /> : null}
            <Button
              label="Record"
              disabled={phase.at !== 'ready' || !live}
              onPress={() => void record()}
              testID="verify-record"
            />
          </>
        )
      }
    >
      <View style={[styles.frame, { height }]} testID="verify-frame">
        {phase.at === 'asking' ? null : (
          <Suspense fallback={null}>
            <Camera
              ref={camera}
              active={front}
              asked={turn}
              scene={scene}
              onReady={() => {
                // From here silence means no face.
                seen.current = { faces: [], at: Date.now() };
                setLive(true);
              }}
              onFaces={(faces) => {
                if (!reads.current) trace('First word about faces');
                reads.current = true;
                seen.current = { faces, at: Date.now() };
                if (phone && getAppEnv() !== 'prod') setAngle(faces[0]?.yaw ?? null);
              }}
              onBlind={() => setByTimer(true)}
              onStopped={stop}
            />
          </Suspense>
        )}
        <View pointerEvents="none" style={styles.edge} />
        {/* On the side the head turns to, as the mirrored picture shows it. */}
        {turn && turn !== 'straight' ? (
          <View
            pointerEvents="none"
            style={[styles.arrow, turn === 'left' ? styles.onLeft : styles.onRight]}
            testID={`verify-arrow-${turn}`}
          >
            <Icon icon={turn === 'left' ? ArrowLeft : ArrowRight} size="tile" />
          </View>
        ) : null}
      </View>
      {tight ? told : null}
      {turn && attempt ? (
        <View style={styles.time}>
          <Bar share={1 - lasted / limit} testID="verify-time" />
          <View style={styles.row}>
            <Label color="textMuted">{`Turn ${now.index + 1} of ${attempt.turns.length}`}</Label>
            <Label color="textMuted" tabular>
              {`${secondsLeft} s left`}
            </Label>
          </View>
        </View>
      ) : null}
      {tight ? null : told}
      {hintWords || turn ? null : (
        <Body>
          {note ? `${note} ` : ''}We ask you to look straight, then to turn your head to each side.
          It takes about 10 seconds and has no sound.
        </Body>
      )}
      {turn || !reader ? null : (
        <Body>
          Each turn is spoken, and the phone taps when it has seen it. You can start again at any
          time.
        </Body>
      )}
      {phone && getAppEnv() !== 'prod' ? (
        <Label color="textMuted" testID="verify-angle">
          {`Test build: ${byTimer ? 'timer only' : angle === null ? 'no angle' : `angle ${Math.round(angle)}`}`}
        </Label>
      ) : null}
    </VerifyScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  frame: {
    width: '100%',
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  edge: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.card,
    borderWidth: borderWidth.strong,
    borderColor: colors.text,
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    width: 56,
    height: 56,
    marginTop: -28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.bg,
  },
  onLeft: { left: space[3] },
  onRight: { right: space[3] },
  time: { gap: space[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[2] },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
