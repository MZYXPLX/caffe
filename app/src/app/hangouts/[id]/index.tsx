// One hangout (21.6, 21.7, 21.9, 21.10), one that is on now (21.35 to 21.38, 21.42), and the sheets that ask
// before leaving it (21.18) and before cancelling it (21.17). A notice and a link open it too, also while
// signed out.
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { ownFace, PersonCircle } from '../../../components/friends/parts';
import { useChatClosed, useHangoutCafe } from '../../../components/hangouts/onNow';
import { NowPageOutline, NowPageView } from '../../../components/hangouts/NowPageView';
import { HangoutView, styles } from '../../../components/hangouts/HangoutView';
import { NoHangout, SureSheet } from '../../../components/hangouts/parts';
import { useHangoutAct, useToHangouts } from '../../../components/hangouts/useHangoutAct';
import { HangoutFooterOutline, HangoutOutline } from '../../../components/outlines/hangouts';
import { PeopleTop } from '../../../components/people/parts';
import { signInHref } from '../../../components/SignInGate';
import {
  dataNow,
  hangoutsData,
  useHangoutPage,
  useHangoutRequests,
  useOwnPage,
  useVerification,
} from '../../../data';
import { useAuthIfAny } from '../../../lib/auth';
import { chatPath } from '../../../lib/chats';
import { openWalkingDirections } from '../../../lib/directions';
import {
  changePath,
  hangoutPath,
  HANGOUTS_PATH,
  NOT_AVAILABLE,
  personPath,
  reportPath,
  requestsPath,
  toldText,
} from '../../../lib/hangouts';
import { openHangoutPath } from '../../../lib/startingHangout';
import { VERIFY } from '../../../lib/verify/gate';

type Sheet = 'leave' | 'cancel' | null;
const nothing = () => {};

export default function HangoutScreen() {
  const router = useRouter();
  const { id, one, ask, now } = useLocalSearchParams<{
    id: string;
    /** Plan a hangout was tapped: this one is still to come. */
    one?: string;
    /** Opened from where it is known to be on now: its page is another one. */
    now?: string;
    /** From the chat: opens with the question whether to leave. */
    ask?: 'leave' | 'cancel';
  }>();
  const loaded = useHangoutPage(id);
  const mine = useVerification();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const toTab = useToHangouts();
  const { act, busy, error, setError, first, sheets } = useHangoutAct();
  const [sheet, setSheet] = useState<Sheet>(ask ?? null);
  const page = loaded.status === 'ready' ? loaded.data : null;
  const onMap = useHangoutCafe(page?.now ? page.place : undefined);
  const chatClosed = useChatClosed(page?.chatId ?? null);
  // Who waits, by name, and only when somebody does.
  const requests = useHangoutRequests(page?.waiting ? id : null);
  const back = () => (router.canGoBack() ? router.back() : router.replace(HANGOUTS_PATH as Href));

  if (!page && now !== undefined && loaded.status === 'loading')
    return <NowPageOutline onBack={back} />;
  if (!page) {
    return (
      <NoHangout
        testID="hangout"
        status={loaded.status}
        outline={<HangoutOutline />}
        foot={<HangoutFooterOutline />}
        gap={styles.page.gap}
        missing={NOT_AVAILABLE}
        onHangouts={toTab}
        top={<PeopleTop onBack={back} />}
        onSignIn={signedOut ? () => router.push(signInHref(hangoutPath(id))) : undefined}
        signInText="Sign in to see this hangout."
      />
    );
  }

  // Your own that is on has a screen of its own, with who asks and who comes (21.28).
  if (page.now && page.mine === 'starter' && page.status === 'on') {
    return <Redirect href={openHangoutPath(page) as Href} />;
  }

  const open = (next: Sheet) => {
    setError(null);
    setSheet(next);
  };
  const leaving = sheet === 'leave' && page.mine === 'going' && page.status !== 'over';
  const cancelling = sheet === 'cancel' && page.mine === 'starter' && page.status === 'coming';
  const outside = {
    onBack: back,
    onReport: () => router.push(reportPath(id) as Href),
    onPerson: (person: string) => router.push(personPath(person, id) as Href),
    onVerify: () => router.push(VERIFY),
    onAsk: () => first(() => void act(() => hangoutsData().ask(id), nothing)),
    onWithdraw: () => void act(() => hangoutsData().withdraw(id), nothing),
    onChat: () => page.chatId && router.push(chatPath(page.chatId) as Href),
    onRoute: () => {
      if (page.place?.kind !== 'cafe') return;
      void openWalkingDirections(page.place.cafe).then(
        (opened) => !opened && setError('Google Maps did not open. Try again.'),
      );
    },
  };
  const check = mine.status === 'ready' ? (mine.data?.state ?? null) : null;
  const asked = requests.status === 'ready' ? requests.data?.waiting : null;
  return (
    <>
      {page.now ? (
        <NowPageView
          loaded={loaded}
          page={page}
          {...onMap}
          now={dataNow()}
          check={check}
          chatClosed={chatClosed}
          busy={busy}
          error={leaving ? null : error}
          {...outside}
          // Said once, and done: it can be asked for again.
          onLeave={() => void act(() => hangoutsData().leave(id), toTab)}
        />
      ) : (
        <HangoutView
          loaded={loaded}
          page={page}
          now={dataNow()}
          check={check}
          waiting={asked ? asked.map((p) => p.name) : null}
          you={<OwnCircle />}
          one={one !== undefined && page.mine === 'starter' && page.status === 'coming'}
          busy={busy}
          error={leaving || cancelling ? null : error}
          {...outside}
          onLeave={() => open('leave')}
          onRequests={() => router.push(requestsPath(id) as Href)}
          onChange={() => router.push(changePath(id) as Href)}
          onCancel={() => open('cancel')}
        />
      )}
      <SureSheet
        visible={leaving}
        testID="leave-hangout"
        title="Leave this hangout?"
        body={`${page.starter?.name ?? 'The starter'} is told you left, and your place opens for someone else. You leave the chat too.`}
        yes="Leave"
        no="Stay"
        busy={busy}
        error={error}
        onYes={() => void act(() => hangoutsData().leave(id), toTab)}
        onNo={() => open(null)}
      />
      <SureSheet
        visible={cancelling}
        testID="cancel-hangout"
        title="Cancel this hangout?"
        body={cancelText(
          page.guests.map((p) => p.name),
          page.going ?? 0,
          page.waiting ?? 0,
        )}
        yes="Cancel hangout"
        no="Keep it"
        busy={busy}
        error={error}
        onYes={() => void act(() => hangoutsData().cancel(id), toTab)}
        onNo={() => open(null)}
      />
      {sheets}
    </>
  );
}

/** The person's own picture or initials. */
function OwnCircle() {
  const own = useOwnPage();
  const page = own.status === 'ready' && own.data?.state === 'open' ? own.data : null;
  return <PersonCircle person={ownFace(page)} />;
}

/** Who hears of it (21.17): the ones going by name, the ones waiting by number. */
function cancelText(names: string[], going: number, waiting: number): string {
  const others = waiting === 1 ? 'the person waiting' : `the ${waiting} people waiting`;
  const told =
    going > 0
      ? `${toldText(names, going)}${waiting > 0 ? `, and so ${waiting === 1 ? 'is' : 'are'} ${others}` : ''}. The chat closes.`
      : waiting > 0
        ? `${others[0]!.toUpperCase()}${others.slice(1)} ${waiting === 1 ? 'is' : 'are'} told.`
        : 'Nobody is going yet, so nobody is told.';
  return `${told} This cannot be undone.`;
}
