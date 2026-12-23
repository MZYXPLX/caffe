// Dev and staging, on /preview: what the simulated camera does, and the reviewer's part. On real data,
// the test server's own way to put the signed-in person in a state.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { CameraScene, VerificationState } from '../../data';
import type { SimVerification } from '../../data/sim/types';
import { setLiveVerificationForTest } from '../../data/live/verification';
import {
  answerVerification,
  currentWorld,
  setCameraScene,
  setMyVerification,
  watchWorld,
  worldAllowed,
} from '../../data/sim';
import { readAgain } from '../../data/useData';
import { getAppEnv } from '../../lib/appEnv';
import { space } from '../../theme';
import { Body, FilterChip, Text } from '../ui';

const SCENES: { label: string; scene: CameraScene }[] = [
  { label: 'Goes well', scene: 'well' },
  { label: 'No face', scene: 'noFace' },
  { label: 'Two faces', scene: 'twoFaces' },
  { label: 'Never turns', scene: 'still' },
  { label: 'Camera off', scene: 'refused' },
  { label: 'Camera broken', scene: 'broken' },
  { label: 'A call comes', scene: 'call' },
  { label: 'Sending breaks', scene: 'sendFails' },
  { label: "The phone's own", scene: 'phone' },
];

const STATES: { label: string; state: VerificationState }[] = [
  { label: 'Not started', state: 'not_started' },
  { label: 'Waiting', state: 'waiting' },
  { label: 'Verified', state: 'approved' },
  { label: 'Declined', state: 'declined' },
];

/** The kinds of person an event is shown to, or not. */
const KINDS: { label: string; change: Partial<SimVerification> }[] = [
  { label: 'Not verified', change: { state: 'not_started', verified: false } },
  { label: 'Waiting for the team', change: { state: 'waiting', verified: false, saysWoman: true } },
  { label: 'A verified woman', change: { state: 'approved', verified: true, saysWoman: true } },
  { label: 'A verified man', change: { state: 'approved', verified: true, saysWoman: false } },
];

const row = { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] } as const;

/** Nothing in a production build, which has no simulated world. */
export function VerificationControls() {
  return getAppEnv() !== 'prod' && worldAllowed() ? <Controls /> : null;
}

function Controls() {
  const [part, setPart] = useState(() => currentWorld()?.verification ?? null);
  const me = part?.people[currentWorld()?.auth.session?.userId ?? ''];
  const [line, setLine] = useState<string | null>(null);
  useEffect(
    () => watchWorld(['verification'], () => setPart(currentWorld()?.verification ?? null)),
    [],
  );
  if (!part) return null;
  const { seen, started, finished, not_now: notNow } = part.counts;
  const answer = (approve: boolean) =>
    void answerVerification(approve).then((done) =>
      setLine(done ? 'Answered.' : 'Nothing waits for an answer.'),
    );
  return (
    <View style={{ gap: space[2] }}>
      <Text weight="semibold">Verify it&apos;s you</Text>
      <Body small color="textMuted">
        The camera in the simulated world is a drawn face. The phone&apos;s own films you, and the
        video stays on this phone.
      </Body>
      <View style={row}>
        {SCENES.map(({ label, scene }) => (
          <FilterChip
            key={scene}
            label={label}
            selected={part.scene === scene}
            onPress={() => void setCameraScene(scene)}
          />
        ))}
      </View>
      <Body small color="textMuted">
        How you stand: what events show follows at once.
      </Body>
      <View style={row}>
        {KINDS.map(({ label, change }) => (
          <FilterChip
            key={label}
            label={label}
            selected={
              me !== undefined &&
              me.state === change.state &&
              (change.state !== 'approved' || me.saysWoman === change.saysWoman)
            }
            onPress={() => void setMyVerification(change)}
          />
        ))}
      </View>
      <Body small color="textMuted">
        The reviewer answers the video that waits.
      </Body>
      <View style={row}>
        <FilterChip label="Approve the video" selected={false} onPress={() => answer(true)} />
        <FilterChip label="Decline the video" selected={false} onPress={() => answer(false)} />
      </View>
      <Body small>
        {line ?? `Seen ${seen}, started ${started}, finished ${finished}, not now ${notNow}.`}
      </Body>
    </View>
  );
}

/** Real data: the test server puts the signed-in person in a state. */
export function LiveVerificationControls() {
  const [line, setLine] = useState<string | null>(null);
  const put = (state: VerificationState) =>
    void setLiveVerificationForTest(state).then(
      (done) => {
        setLine(done ? 'Done.' : 'The server did not take it. Sign in first.');
        readAgain();
      },
      () => setLine('No answer from the server.'),
    );
  return (
    <View style={{ gap: space[2] }}>
      <Body small color="textMuted">
        Your check, on the test server:
      </Body>
      <View style={row}>
        {STATES.map(({ label, state }) => (
          <FilterChip key={state} label={label} selected={false} onPress={() => put(state)} />
        ))}
      </View>
      {line ? <Body small>{line}</Body> : null}
    </View>
  );
}
