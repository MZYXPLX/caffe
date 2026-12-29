// Start a hangout (21.3), or plan one at a café (flow 5), with the place step in it (21.4), then Hangout posted (21.5).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { PageMessage } from '../../components/communities/parts';
import {
  atCafe,
  HangoutFormView,
  NO_FIELDS,
  type HangoutFields,
} from '../../components/hangouts/FormView';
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
import { hangoutPath, planPath, refusalText, START_PATH } from '../../lib/hangouts';

/** Every café, so that the nearest ones are found wherever their neighbourhood begins. */
const CITY: ListScope = { kind: 'city' };

export default function StartHangoutScreen() {
  const router = useRouter();
  const {
    board,
    posted: postedBoard,
    cafe: cafeId,
  } = useLocalSearchParams<{
    /** From a café's sheet or page: that café is filled in, and closing the form goes back to it. */
    cafe?: string;
    /** Boards: a form filled in, the place step, and one that is posted. */
    board?: 'filled' | 'past' | 'place';
    posted?: string;
  }>();
  // The words of the button that led here.
  const title = cafeId ? 'Plan a hangout' : 'Start a hangout';
  const toTab = useToHangouts();
  const cafes = useRankedCafes(CITY);
  const close = () => (cafeId && router.canGoBack() ? router.back() : toTab());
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
  const finding = cafeId !== undefined && cafes.status === 'loading';
  if (signedOut || mine.status === 'loading' || finding) {
    return (
      <PageMessage
        testID="hangout-form"
        title={title}
        close
        status={signedOut ? 'ready' : 'loading'}
        outline={<HangoutFormOutline />}
        missing=""
        onBack={close}
        onSignIn={() =>
          router.push(cafeId ? signInHref(planPath(cafeId), 'plan') : signInHref(START_PATH))
        }
        signInText={`Sign in to ${cafeId ? 'plan' : 'start'} a hangout.`}
      />
    );
  }
  const at =
    cafes.status === 'ready' ? cafes.data?.cafes.find((cafe) => cafe.id === cafeId) : undefined;
  const check = mine.status === 'ready' ? mine.data : null;
  return (
    <>
      <HangoutFormView
        heading={title}
        start={board ? filled(board) : at ? { ...NO_FIELDS, place: atCafe(at) } : NO_FIELDS}
        placeOpen={board === 'place'}
        cafes={cafes}
        women={check?.verified === true && check.saysWoman === true}
        now={dataNow().getTime()}
        sending={busy}
        refused={refused}
        error={error}
        onClose={close}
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
