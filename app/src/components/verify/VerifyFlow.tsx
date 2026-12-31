// "Verify it's you", from the offer to the answer: one screen with its steps inside, so the video has
// one owner. Whatever way the person leaves, the video on this phone is deleted.
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler } from 'react-native';

import {
  useVerification,
  verificationData,
  type CameraScene,
  type MyVerification,
  type ReadyPhoto,
  type Recording,
  type VerificationTry,
} from '../../data';
import { inExpoGo } from '../../lib/expoGo';
import { haptics } from '../../lib/haptics';
import { afterVerify } from '../../lib/verify/gate';
import { deleteRecording } from '../../lib/verify/recordings';
import type { Parcel } from '../../lib/verify/send';
import { endTrace, forgetTrace, lastTrace, trace } from '../../lib/verify/trace';
import { VerifyOutline } from '../outlines/verify';
import { PeopleScreen, PeopleTop } from '../people/parts';
import { ReadFailed } from '../states';
import { useSwipeStep } from '../SwipeBack';
import { Body } from '../ui';
import { say, VerifyScreen } from './parts';
import { PictureStep } from './PictureStep';
import { ChangeScreen, OfferScreen, StandingScreen, WomanStep } from './screens';
import { LookStep, SendStep } from './SendStep';
import { VideoReport } from './VideoReport';
import { VideoStep } from './VideoStep';

export type Step = 'picture' | 'woman' | 'video' | 'look' | 'send';
const NO_PICTURE: ReadyPhoto = { uri: null, bytes: null };
const SAMPLE_VIDEO: Recording = {
  uri: 'simulated',
  seconds: 9,
  type: 'video/mp4',
  simulated: true,
};

export function VerifyFlow({
  why,
  board,
}: {
  /** `picture`: a verified person wants a new profile picture. `hangout`: they wanted to start one now. */
  why?: string;
  /** Boards: the step to open at, and whether it goes on by itself: a picture chosen, a recording. */
  board?: { step: Step; go: boolean };
}) {
  const router = useRouter();
  const loaded = useVerification();
  const [step, setStep] = useState<Step | null>(null);
  const [changing, setChanging] = useState(why === 'picture');
  const [scene, setScene] = useState<CameraScene | null>(null);
  const [picture, setPicture] = useState<ReadyPhoto>(NO_PICTURE);
  const [woman, setWoman] = useState<boolean | null>(null);
  const [taken, setTaken] = useState<{ attempt: VerificationTry; video: Recording } | null>(null);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** Boards: only the first recording starts by itself; "Take again" waits for the button. */
  const [byItself, setByItself] = useState(board?.go ?? false);
  /** What the server said to the video just sent, until the next read has it too. */
  const [answer, setAnswer] = useState<{ mine: MyVerification; over: unknown } | null>(null);
  /** Test builds: how far the last video came, when it never ended. */
  const [report, setReport] = useState(lastTrace);
  const read = loaded.status === 'ready' && loaded.asOf === undefined ? loaded.data : null;
  const mine = answer && answer.over === read ? answer.mine : read;

  useEffect(() => {
    let active = true;
    const open = async () => {
      const found = await verificationData().camera();
      // A board further on starts a real try, so Send works from there.
      const at = board?.step;
      const given = at === 'look' || at === 'send' ? await verificationData().start() : null;
      if (!active) return;
      setScene(found);
      if (given?.ok) {
        const sample = { attempt: given.value, video: SAMPLE_VIDEO };
        setTaken(sample);
        setParcel({ ...sample, picture: NO_PICTURE, woman: true });
      }
      if (at) setStep(at);
    };
    open().catch(() => active && setScene('phone'));
    return () => {
      active = false;
    };
  }, [board?.step]);

  // The answer may have come while the app was away.
  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => {
      trace(`The app is ${state}`);
      if (state === 'active') verificationData().refresh();
    });
    return () => watch.remove();
  }, []);

  const held = useRef<string | null>(null);
  const drop = useCallback(() => {
    if (held.current) deleteRecording(held.current);
    held.current = null;
    setTaken(null);
    setParcel(null);
  }, []);
  const verified = useRef(false);
  useEffect(() => {
    verified.current = mine?.verified ?? false;
  }, [mine]);
  // However this screen closes: the video goes, and what the person was doing goes on or is dropped.
  useEffect(
    () => () => {
      if (held.current) deleteRecording(held.current);
      endTrace();
      afterVerify(verified.current);
    },
    [],
  );

  const leave = useCallback(() => {
    drop();
    if (router.canGoBack()) router.back();
    else router.replace('/explore' as Href);
  }, [drop, router]);
  const toVideo = useCallback(
    (words: string | null = null) => {
      drop();
      setNote(words);
      setStep('video');
    },
    [drop],
  );
  const toStanding = useCallback(() => {
    drop();
    setChanging(false);
    setStep(null);
    verificationData().refresh();
  }, [drop]);

  // Each opening counts once, however often its first screen comes back.
  const counted = useRef(new Set<string>());
  const count = useCallback((what: 'seen' | 'not_now') => {
    if (counted.current.has(what)) return;
    counted.current.add(what);
    verificationData()
      .count(what)
      .catch(() => {});
  }, []);
  const onSeen = useCallback(() => count('seen'), [count]);

  /** One step back; false where the phone's own back does its usual thing. */
  const back = useCallback((): boolean => {
    if (step === null) return false;
    if (step === 'picture') setStep(null);
    else if (step === 'woman') setStep('picture');
    else if (step === 'video') setStep('woman');
    else if (step === 'look') toVideo();
    return true;
  }, [step, toVideo]);
  useEffect(() => {
    const watch = BackHandler.addEventListener('hardwareBackPress', back);
    return () => watch.remove();
  }, [back]);
  // A swipe from the edge must not throw away a video half-way, or while it is sent.
  useSwipeStep(step === null ? null : step === 'picture' || step === 'woman' ? back : 'none');

  const recorded = useCallback(
    (attempt: VerificationTry, video: Recording) => {
      held.current = video.simulated ? null : video.uri;
      setTaken({ attempt, video });
      setParcel({ attempt, video, picture, woman: woman ?? false });
      setByItself(false);
      setStep('look');
    },
    [picture, woman],
  );

  const content = () => {
    if (report && step === null) {
      return (
        <VideoReport
          text={report}
          onDone={() => {
            forgetTrace();
            setReport(null);
          }}
        />
      );
    }
    if (step !== null && scene) {
      if (step === 'picture') {
        return (
          <PictureStep
            scene={scene}
            sample={board?.go}
            onBack={back}
            onPicture={(next) => {
              setPicture(next);
              setStep('woman');
            }}
          />
        );
      }
      if (step === 'woman') {
        return (
          <WomanStep
            start={woman ?? mine?.saysWoman ?? null}
            onBack={back}
            onAnswer={(next) => {
              setWoman(next);
              toVideo();
            }}
          />
        );
      }
      if (step === 'video') {
        // The camera that watches for the turns is not in Expo Go, and opening it would stop the app.
        if (scene === 'phone' && inExpoGo()) {
          return (
            <VerifyScreen testID="verify-expo-go" title="Record your video" onBack={back} close>
              <Body>
                The video needs the real app. It cannot be recorded in Expo Go, so nothing is sent
                from here.
              </Body>
            </VerifyScreen>
          );
        }
        return (
          <VideoStep
            scene={scene}
            note={note}
            recordAtOnce={byItself}
            onBack={back}
            onRecorded={recorded}
            onBlocked={toStanding}
          />
        );
      }
      if (step === 'look' && taken && parcel) {
        return (
          <LookStep parcel={parcel} onAgain={() => toVideo()} onSend={() => setStep('send')} />
        );
      }
      if (step === 'send' && parcel) {
        return (
          <SendStep
            parcel={parcel}
            onSent={(sent) => {
              drop();
              endTrace(true);
              haptics.success();
              say('Your video is sent');
              setAnswer({ mine: sent, over: read });
              setChanging(false);
              setStep(null);
            }}
            onRefused={(reason) =>
              reason === 'expired' || reason === 'closed' || reason === 'seconds'
                ? toVideo(
                    'The video took too long to arrive, so it no longer counts. Record it again.',
                  )
                : toStanding()
            }
            onStop={leave}
          />
        );
      }
    }
    if (loaded.status === 'error' || (loaded.status === 'ready' && loaded.asOf !== undefined)) {
      return (
        <PeopleScreen testID="verify-failed" top={<PeopleTop close onBack={leave} />}>
          <ReadFailed code={false} onRetry={() => verificationData().refresh()} />
        </PeopleScreen>
      );
    }
    if (!mine || !scene) {
      return (
        <PeopleScreen testID="verify-loading" top={<PeopleTop close onBack={leave} />}>
          <VerifyOutline />
        </PeopleScreen>
      );
    }
    const start = () => setStep('picture');
    if (mine.canStart && mine.state === 'not_started') {
      return (
        <OfferScreen
          first={why === 'hangout'}
          onSeen={onSeen}
          onStart={start}
          onNotNow={() => {
            count('not_now');
            leave();
          }}
        />
      );
    }
    if (mine.canStart && changing) return <ChangeScreen onStart={start} onLeave={leave} />;
    return (
      <StandingScreen
        mine={mine}
        onAgain={start}
        onChange={() => setChanging(true)}
        onLeave={leave}
      />
    );
  };
  return content();
}
