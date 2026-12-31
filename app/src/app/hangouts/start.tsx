// Plan a hangout (21.3), with the place step in it (21.4), then Hangout planned (21.5). Every button that leads
// here checks first whether the person may; whoever comes another way (a link, signing in) is checked here,
// before the form shows.
import { MessagesSquare } from 'lucide-react-native';
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PageMessage } from '../../components/communities/parts';
import { ErrorLine } from '../../components/ErrorLine';
import {
  atCafe,
  HangoutFormView,
  NO_FIELDS,
  type HangoutFields,
} from '../../components/hangouts/FormView';
import { PostedView } from '../../components/hangouts/PostedView';
import { useHangoutAct, useToHangouts } from '../../components/hangouts/useHangoutAct';
import { HangoutFormOutline } from '../../components/outlines/hangouts';
import { MessageScreen, Middle, PeopleTop } from '../../components/people/parts';
import { signInHref } from '../../components/SignInGate';
import { Button } from '../../components/ui';
import {
  dataNow,
  hangoutsData,
  useHangoutPage,
  useHangoutsTab,
  useRankedCafes,
  useVerification,
  type HangoutPage,
  type HangoutRefusal,
  type ListScope,
} from '../../data';
import { getAppEnv } from '../../lib/appEnv';
import { useAuthIfAny } from '../../lib/auth';
import { useOnline } from '../../lib/connection';
import { hangoutPath, planPath, refusalText, START_PATH } from '../../lib/hangouts';
import { lahore, lahoreMidnight } from '../../lib/lahore';
import { space } from '../../theme';

/** Every café, with a punch card or without, so that the nearest ones are found wherever they are. */
const CITY: ListScope = { kind: 'city' };

export default function PlanHangoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    /** From a café's sheet or page: that café is filled in. */
    cafe?: string;
    /** Boards: a form filled in, the place step, and one that is posted. */
    board?: 'filled' | 'past' | 'place' | 'long';
    posted?: string;
  }>();
  const cafeId = params.cafe;
  const board = getAppEnv() === 'prod' ? undefined : params.board;
  const postedBoard = getAppEnv() === 'prod' ? undefined : params.posted;
  const toTab = useToHangouts();
  /** Where they came from: the café, the list behind the line, or the tab. */
  const close = () => (router.canGoBack() ? router.back() : toTab());
  const online = useOnline();
  const cafes = useRankedCafes(CITY);
  const mine = useVerification();
  const theirs = useHangoutsTab();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { act, busy, error, sheets } = useHangoutAct('Could not post. Try again.');
  const before = useHangoutAct();
  const [refused, setRefused] = useState<{ reason: HangoutRefusal; text: string } | null>(null);
  const [sent, setPosted] = useState<HangoutPage | null>(null);
  const example = useHangoutPage(postedBoard);
  const posted = sent ?? (example.status === 'ready' ? example.data : null);

  const check = mine.status === 'ready' ? mine.data : null;
  const tab = theirs.status === 'ready' ? theirs.data : null;
  // Their own, as it is now: a copy may be of one that is over. Without internet nobody can say.
  const asking =
    online && (theirs.status === 'loading' || (theirs.status === 'ready' && theirs.updating));
  const finding = cafeId !== undefined && cafes.status === 'loading';
  const waiting =
    mine.status === 'loading' || asking || finding || (postedBoard !== undefined && !posted);
  const stopped = tab?.access === 'suspended';
  const unchecked = check !== null && !check.verified;
  // Once the form is open nothing takes it away: what is typed would go with it.
  const [opened, setOpened] = useState(false);
  if (!opened && !signedOut && !waiting && !tab?.own && !stopped && !unchecked) setOpened(true);

  // The shared check, once: our team's, which opens by itself for whoever still needs it, then the terms.
  // The button that led here did it as a rule, and then it asks nothing.
  const [checked, setChecked] = useState(false);
  const run = useRef(before.first);
  useEffect(() => {
    run.current = before.first;
  });
  const mayCheck = !signedOut && !waiting && !tab?.own && !stopped && !posted;
  useEffect(() => {
    if (checked || !mayCheck) return;
    const soon = setTimeout(() => {
      setChecked(true);
      run.current(() => {});
    });
    return () => clearTimeout(soon);
  }, [checked, mayCheck]);

  if (posted) {
    return <PostedView hangout={posted} now={dataNow()} onClose={close} onDone={toTab} />;
  }
  if (!opened && !signedOut && !waiting) {
    if (tab?.own) return <Redirect href={`${hangoutPath(tab.own)}?one=1` as Href} />;
    // Back from the check without it: the page says what comes first.
    if (stopped || (unchecked && checked && !before.busy)) {
      return (
        <>
          <MessageScreen
            testID="plan-first"
            top={<PeopleTop onBack={close} />}
            bottom={
              stopped ? undefined : (
                <View style={styles.foot}>
                  {before.error ? (
                    <ErrorLine text={before.error} testID="plan-first-error" />
                  ) : null}
                  <Button
                    label="Verify to plan a hangout"
                    disabled={before.busy}
                    onPress={() => before.first(() => {})}
                    testID="plan-first-verify"
                  />
                </View>
              )
            }
          >
            <Middle
              icon={MessagesSquare}
              title={
                stopped
                  ? refusalText('suspended', undefined, dataNow())
                  : 'Verification comes before a first hangout'
              }
            >
              {stopped ? undefined : 'Verify once, with a picture and a short video.'}
            </Middle>
          </MessageScreen>
          {before.sheets}
        </>
      );
    }
  }
  if (!opened) {
    return (
      <PageMessage
        testID="hangout-form"
        status={signedOut ? 'ready' : 'loading'}
        outline={<HangoutFormOutline />}
        missing=""
        onBack={close}
        onSignIn={() =>
          router.push(cafeId ? signInHref(planPath(cafeId), 'plan') : signInHref(START_PATH))
        }
        signInText="Sign in to plan a hangout."
      />
    );
  }
  const at =
    cafes.status === 'ready' ? cafes.data?.cafes.find((cafe) => cafe.id === cafeId) : undefined;
  return (
    <>
      <HangoutFormView
        from={at?.name}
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
      {before.sheets}
    </>
  );
}

/** What the boards draw: a form that is filled in, at a time that has passed or not. */
function filled(board: 'filled' | 'past' | 'place' | 'long'): HangoutFields {
  const past = board === 'past';
  // Coffee on Sunday, on a Sunday.
  const now = dataNow();
  const day = lahoreMidnight(now, past ? 0 : 7 - lahore(now).day);
  return {
    ...NO_FIELDS,
    title:
      board === 'long'
        ? 'Bring the book you never finished and tell us why it was so'
        : 'Coffee on Sunday',
    day,
    time: (past ? 9 : 16) * 60,
    place: atCafe({ id: 'grove-coffee', name: 'Grove Coffee', area: 'Gulberg III' }),
  };
}

const styles = StyleSheet.create({ foot: { gap: space[2] } });
