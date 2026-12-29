// Look at it once, then send it: progress in words and a bar, and a retry that goes on from what did
// not arrive.
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { verificationData, type MyVerification } from '../../data';
import { failedText } from '../../lib/connection';
import { sendParcel, type Arrived, type Parcel } from '../../lib/verify/send';
import { traceFailure } from '../../lib/verify/trace';
import { Body, Button, Label } from '../ui';
import { ErrorLine } from '../ErrorLine';
import { Bar, say, VerifyScreen } from './parts';
import { playsVideo, VideoPlayer } from './VideoPlayer';

export function LookStep({
  parcel,
  onAgain,
  onSend,
}: {
  parcel: Parcel;
  /** Deletes this video, and back to the camera. */
  onAgain: () => void;
  onSend: () => void;
}) {
  const { height } = useWindowDimensions();
  return (
    <VerifyScreen
      testID="verify-look"
      title={playsVideo() ? 'Look at your video' : 'Your video is ready'}
      onBack={onAgain}
      bottom={
        <>
          <Button label="Send" onPress={onSend} testID="verify-send" />
          <Button
            variant="secondary"
            label="Take again"
            onPress={onAgain}
            testID="verify-take-again"
          />
        </>
      }
    >
      <VideoPlayer video={parcel.video} height={Math.max(200, Math.round(height * 0.42))} />
      <Body>
        {playsVideo()
          ? 'Is your face clear in every turn? You see the video this once: it leaves your phone when it is sent.'
          : 'This is one picture from it. If your face was not clear in every turn, take it again. It leaves your phone when it is sent.'}
      </Body>
    </VerifyScreen>
  );
}

export function SendStep({
  parcel,
  onSent,
  onRefused,
  onStop,
}: {
  parcel: Parcel;
  onSent: (mine: MyVerification) => void;
  /** The server takes this video no more. */
  onRefused: (reason: string) => void;
  onStop: () => void;
}) {
  const [share, setShare] = useState(0);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const arrived = useRef<Arrived>({ picture: false, video: false });
  const latest = useRef({ onSent, onRefused });
  useEffect(() => {
    latest.current = { onSent, onRefused };
  });

  useEffect(() => {
    let active = true;
    say('Sending your video');
    sendParcel(verificationData(), parcel, arrived.current, (now) => active && setShare(now)).then(
      (done) => {
        if (!active) return;
        if (done.ok) return latest.current.onSent(done.value);
        // A file is missing after all: sending again brings it.
        if (done.reason === 'no_picture' || done.reason === 'no_video') return setFailed(true);
        latest.current.onRefused(done.reason);
      },
      (error: unknown) => {
        traceFailure('Not sent', error);
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [parcel, round]);

  if (failed) {
    return (
      <VerifyScreen
        testID="verify-not-sent"
        title="Your video was not sent"
        bottom={
          <>
            <Button
              label="Send again"
              onPress={() => {
                setFailed(false);
                setRound((n) => n + 1);
              }}
              testID="verify-send-again"
            />
            <Button
              variant="secondary"
              label="Stop and delete the video"
              onPress={onStop}
              testID="verify-stop"
            />
          </>
        }
      >
        <ErrorLine text={failedText('The connection broke. Nothing is lost: send it again.')} />
      </VerifyScreen>
    );
  }
  const percent = `${Math.round(share * 100)}%`;
  return (
    <VerifyScreen testID="verify-sending" title="Sending your video">
      <Bar share={share} />
      <Label color="textMuted" tabular accessibilityLabel={`${percent} sent`}>
        {percent}
      </Label>
      <Body>Keep Commotion open until it is sent.</Body>
    </VerifyScreen>
  );
}
