// Start a hangout (21.3), with the place step in it (21.4), then Hangout posted (21.5).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { PageMessage } from '../../components/communities/parts';
import { HangoutFormView, NO_FIELDS, type HangoutFields } from '../../components/hangouts/FormView';
import { PostedView } from '../../components/hangouts/PostedView';
import { useHangoutAct, useToHangouts } from '../../components/hangouts/useHangoutAct';
import { HangoutFormOutline } from '../../components/outlines/hangouts';
import { signInHref } from '../../components/SignInGate';
import {
  dataNow,
  hangoutsData,
  useHangoutPage,
  useRankedCafes,
  useVerification,
  type HangoutPage,
  type HangoutRefusal,
  type ListScope,
} from '../../data';
import { useAuthIfAny } from '../../lib/auth';
import { hangoutPath, refusalText, START_PATH } from '../../lib/hangouts';

/** Every partner café, so that the nearest ones are found wherever their neighbourhood begins. */
const CITY: ListScope = { kind: 'city' };

export default function StartHangoutScreen() {
  const router = useRouter();
  const { board, posted: postedBoard } = useLocalSearchParams<{
    /** Boards: a form filled in, the place step, and one that is posted. */
    board?: 'filled' | 'past' | 'place';
    posted?: string;
  }>();
  const toTab = useToHangouts();
  const cafes = useRankedCafes(CITY);
  const mine = useVerification();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { act, busy, error, sheets } = useHangoutAct('Could not post. Try again.');
  const [refused, setRefused] = useState<{ reason: HangoutRefusal; text: string } | null>(null);
  const [sent, setPosted] = useState<HangoutPage | null>(null);
  const example = useHangoutPage(postedBoard);
  const posted = sent ?? (example.status === 'ready' ? example.data : null);

  if (posted) {
    return (
      <PostedView
        hangout={posted}
        now={dataNow()}
        onSee={() => router.replace(hangoutPath(posted.id) as Href)}
        onDone={toTab}
      />
    );
  }
  if (signedOut || mine.status === 'loading') {
    return (
      <PageMessage
        testID="hangout-form"
        title="Start a hangout"
        close
        status={signedOut ? 'ready' : 'loading'}
        outline={<HangoutFormOutline />}
        missing=""
        onBack={toTab}
        onSignIn={() => router.push(signInHref(START_PATH))}
        signInText="Sign in to start a hangout."
      />
    );
  }
  const check = mine.status === 'ready' ? mine.data : null;
  return (
    <>
      <HangoutFormView
        start={board ? filled(board) : NO_FIELDS}
        placeOpen={board === 'place'}
        cafes={cafes}
        women={check?.verified === true && check.saysWoman === true}
        now={dataNow().getTime()}
        sending={busy}
        refused={refused}
        error={error}
        onClose={toTab}
        onSend={(draft) => {
          setRefused(null);
          void act(
            () => hangoutsData().start({ ...draft, place: draft.place! }),
            setPosted,
            ({ reason, until, hangoutId }) => {
              if (hangoutId) router.replace(`${hangoutPath(hangoutId)}?one=1` as Href);
              else setRefused({ reason, text: refusalText(reason, until, dataNow()) });
              return true;
            },
          );
        }}
      />
      {sheets}
    </>
  );
}

/** What the boards draw: a form that is filled in, at a time that has passed or not. */
function filled(board: 'filled' | 'past' | 'place'): HangoutFields {
  const now = dataNow();
  const past = board === 'past';
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (past ? 0 : 2));
  return {
    ...NO_FIELDS,
    title: 'Coffee on Sunday',
    day: day.getTime(),
    time: (past ? 9 : 16) * 60,
    place: { draft: null, name: 'Grove Coffee', area: 'Gulberg III' },
  };
}
